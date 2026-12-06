// Pure translation-workflow logic (no I/O) so it can be unit-tested.
// Rules (spec "שפות ותהליך הפרסום", dev spec §7 / PUB-01):
// - Only segments whose Russian source changed (hash mismatch) or that are missing are re-translated.
// - Every other segment keeps its current text, including manual edits.
// - A release can be published only when every segment in he and en is present,
//   made from the current source, and approved.

import { extractSegments, hashText, TARGET_LOCALES, type TargetLocale, type TripDoc } from "./tripDoc";

export interface StoredSegment {
  key: string;
  locale: TargetLocale;
  sourceHash: string;
  text: string;
  manuallyEdited: boolean;
  approved: boolean;
}

export type SegmentStatus = "missing" | "stale" | "draft" | "approved";

export interface ReviewRow {
  key: string;
  ru: string;
  text: string;
  status: SegmentStatus;
  manuallyEdited: boolean;
  /** Russian source differs from the last published release (or the key is new). */
  changedSincePublish: boolean;
}

const index = (stored: StoredSegment[]) => new Map(stored.map((s) => [`${s.locale}|${s.key}`, s]));

export function segmentStatus(ruHash: string, seg: StoredSegment | undefined): SegmentStatus {
  if (!seg) return "missing";
  if (seg.sourceHash !== ruHash) return "stale";
  return seg.approved ? "approved" : "draft";
}

/** Which segments must be sent to the translator, per target locale. */
export function planTranslation(doc: TripDoc, stored: StoredSegment[]) {
  const idx = index(stored);
  const plan: Record<TargetLocale, { key: string; ru: string; hash: string }[]> = { he: [], en: [] };
  for (const seg of extractSegments(doc)) {
    const hash = hashText(seg.ru);
    for (const locale of TARGET_LOCALES) {
      const status = segmentStatus(hash, idx.get(`${locale}|${seg.key}`));
      if (status === "missing" || status === "stale") plan[locale].push({ ...seg, hash });
    }
  }
  return plan;
}

/** Rows for the side-by-side review screen of one target locale. */
export function reviewRows(
  doc: TripDoc,
  stored: StoredSegment[],
  locale: TargetLocale,
  publishedDoc: TripDoc | null,
): ReviewRow[] {
  const idx = index(stored);
  const publishedHashes = new Map(
    (publishedDoc ? extractSegments(publishedDoc) : []).map((s) => [s.key, hashText(s.ru)]),
  );
  return extractSegments(doc).map((seg) => {
    const hash = hashText(seg.ru);
    const stored = idx.get(`${locale}|${seg.key}`);
    return {
      key: seg.key,
      ru: seg.ru,
      text: stored?.text ?? "",
      status: segmentStatus(hash, stored),
      manuallyEdited: stored?.manuallyEdited ?? false,
      changedSincePublish: publishedHashes.get(seg.key) !== hash,
    };
  });
}

export interface PublishProblem {
  locale: TargetLocale;
  key: string;
  status: Exclude<SegmentStatus, "approved">;
}

/** Empty list = the release may be published in all three languages together. */
export function publishProblems(doc: TripDoc, stored: StoredSegment[]): PublishProblem[] {
  const problems: PublishProblem[] = [];
  for (const locale of TARGET_LOCALES) {
    for (const row of reviewRows(doc, stored, locale, null)) {
      if (row.status !== "approved") problems.push({ locale, key: row.key, status: row.status });
    }
  }
  return problems;
}

/** Segment texts in the shape buildTrip() expects; only segments made from the current source count. */
export function textsForBuild(doc: TripDoc, stored: StoredSegment[], { includeDrafts }: { includeDrafts: boolean }) {
  const idx = index(stored);
  const out: Record<TargetLocale, Record<string, string>> = { he: {}, en: {} };
  for (const seg of extractSegments(doc)) {
    const hash = hashText(seg.ru);
    for (const locale of TARGET_LOCALES) {
      const s = idx.get(`${locale}|${seg.key}`);
      if (!s) continue;
      // Public: only approved text made from the current source. Preview: any text we have.
      const usable = includeDrafts ? s.text.trim() !== "" : s.sourceHash === hash && s.approved;
      if (usable) out[locale][seg.key] = s.text;
    }
  }
  return out;
}
