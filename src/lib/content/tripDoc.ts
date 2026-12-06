// The trip content document stored in release.source.
// Evelina writes it in Russian; Hebrew and English come from translation segments.
// It also holds the structure (days, stays, per-departure overrides) so structural edits
// stay in the draft until the release is approved and published (spec "שפות ותהליך הפרסום").

import { createHash } from "node:crypto";
import type {
  DayOverride,
  FlightDirection,
  Localized,
  StayOverride,
  Trip,
  TripStatus,
  WalkingLevel,
} from "@/lib/domain/types";

export interface TextItem {
  id: string;
  text: string;
}

export interface DocDay {
  id: string;
  destination: string;
  highlight: string;
  body: string;
}

export interface DocStay {
  id: string;
  hotelId: string;
  town: string;
  nights: number;
}

export interface DocDayOverride {
  dayId: string;
  destination?: string;
  highlight?: string;
  body?: string;
  hidden?: boolean;
}

export interface DocStayOverride {
  stayId: string;
  hotelId?: string;
  town?: string;
  nights?: number;
  hidden?: boolean;
}

export interface DocDeparture {
  note?: string;
  baggage?: Partial<Record<FlightDirection, string>>;
  dayOverrides?: DocDayOverride[];
  stayOverrides?: DocStayOverride[];
}

export interface TripDoc {
  title: string;
  summary: string;
  description: string;
  seasonEstimate: string;
  guideLanguage: string;
  groupSize: string;
  walkingNote: string;
  paymentTerms: string;
  included: TextItem[];
  extras: TextItem[];
  heroImageUrl: string;
  walkingLevel: WalkingLevel;
  flightsIncluded: boolean | null;
  days: DocDay[];
  stays: DocStay[];
  departures: Record<string, DocDeparture>;
}

export const emptyTripDoc = (): TripDoc => ({
  title: "",
  summary: "",
  description: "",
  seasonEstimate: "",
  guideLanguage: "",
  groupSize: "",
  walkingNote: "",
  paymentTerms: "",
  included: [],
  extras: [],
  heroImageUrl: "",
  walkingLevel: "moderate",
  flightsIncluded: null,
  days: [],
  stays: [],
  departures: {},
});

export const TARGET_LOCALES = ["he", "en"] as const;
export type TargetLocale = (typeof TARGET_LOCALES)[number];

export const hashText = (text: string): string => createHash("sha256").update(text.trim()).digest("hex").slice(0, 16);

/** Every translatable piece of the document, keyed by a stable path. Order = reading order. */
export function extractSegments(doc: TripDoc): { key: string; ru: string }[] {
  const out: { key: string; ru: string }[] = [];
  const add = (key: string, ru: string | undefined) => {
    if (ru !== undefined) out.push({ key, ru });
  };
  add("title", doc.title);
  add("summary", doc.summary);
  add("description", doc.description);
  add("seasonEstimate", doc.seasonEstimate);
  add("guideLanguage", doc.guideLanguage);
  add("groupSize", doc.groupSize);
  add("walkingNote", doc.walkingNote);
  add("paymentTerms", doc.paymentTerms);
  doc.included.forEach((i) => add(`included.${i.id}`, i.text));
  doc.extras.forEach((i) => add(`extras.${i.id}`, i.text));
  doc.days.forEach((d) => {
    add(`day.${d.id}.destination`, d.destination);
    add(`day.${d.id}.highlight`, d.highlight);
    add(`day.${d.id}.body`, d.body);
  });
  doc.stays.forEach((s) => add(`stay.${s.id}.town`, s.town));
  for (const [depId, dep] of Object.entries(doc.departures)) {
    add(`dep.${depId}.note`, dep.note);
    add(`dep.${depId}.baggage.outbound`, dep.baggage?.outbound);
    add(`dep.${depId}.baggage.return`, dep.baggage?.return);
    dep.dayOverrides?.forEach((o) => {
      add(`dep.${depId}.day.${o.dayId}.destination`, o.destination);
      add(`dep.${depId}.day.${o.dayId}.highlight`, o.highlight);
      add(`dep.${depId}.day.${o.dayId}.body`, o.body);
    });
    dep.stayOverrides?.forEach((o) => add(`dep.${depId}.stay.${o.stayId}.town`, o.town));
  }
  // Empty source text needs no translation.
  return out.filter((s) => s.ru.trim() !== "");
}

/** Translated text per locale and key. Missing keys fall back to the Russian source. */
export type SegmentTexts = Partial<Record<TargetLocale, Record<string, string>>>;

/** Assemble the domain Trip (all three languages) from a document and its translations. */
export function buildTrip(
  meta: { id: string; slug: string; status: TripStatus; destinationIds?: string[] },
  doc: TripDoc,
  texts: SegmentTexts,
): { trip: Trip; departureContent: Record<string, DepartureContent> } {
  const L = (key: string, ru: string): Localized => ({
    ru,
    he: ru.trim() === "" ? "" : (texts.he?.[key] ?? ru),
    en: ru.trim() === "" ? "" : (texts.en?.[key] ?? ru),
  });
  const optL = (key: string, ru: string | undefined): Localized | undefined => (ru === undefined ? undefined : L(key, ru));

  const trip: Trip = {
    id: meta.id,
    slug: meta.slug,
    status: meta.status,
    title: L("title", doc.title),
    summary: L("summary", doc.summary),
    description: L("description", doc.description),
    heroImageUrl: doc.heroImageUrl,
    destinationIds: meta.destinationIds ?? [],
    seasonEstimate: doc.seasonEstimate.trim() ? L("seasonEstimate", doc.seasonEstimate) : null,
    guideLanguage: L("guideLanguage", doc.guideLanguage),
    groupSize: L("groupSize", doc.groupSize),
    walkingLevel: doc.walkingLevel,
    walkingNote: L("walkingNote", doc.walkingNote),
    included: doc.included.map((i) => L(`included.${i.id}`, i.text)),
    extras: doc.extras.map((i) => L(`extras.${i.id}`, i.text)),
    flightsIncluded: doc.flightsIncluded,
    paymentTerms: L("paymentTerms", doc.paymentTerms),
    days: doc.days.map((d, i) => ({
      id: d.id,
      order: i + 1,
      destination: L(`day.${d.id}.destination`, d.destination),
      highlight: L(`day.${d.id}.highlight`, d.highlight),
      body: L(`day.${d.id}.body`, d.body),
    })),
    stays: doc.stays.map((s, i) => ({
      id: s.id,
      order: i + 1,
      hotelId: s.hotelId,
      town: L(`stay.${s.id}.town`, s.town),
      nights: s.nights,
    })),
  };

  const departureContent: Record<string, DepartureContent> = {};
  for (const [depId, dep] of Object.entries(doc.departures)) {
    const p = `dep.${depId}`;
    departureContent[depId] = {
      note: dep.note?.trim() ? L(`${p}.note`, dep.note) : null,
      baggage: Object.fromEntries(
        (["outbound", "return"] as const)
          .filter((dir) => dep.baggage?.[dir]?.trim())
          .map((dir) => [dir, L(`${p}.baggage.${dir}`, dep.baggage![dir]!)]),
      ),
      dayOverrides: (dep.dayOverrides ?? []).map(
        (o): DayOverride => ({
          dayId: o.dayId,
          destination: optL(`${p}.day.${o.dayId}.destination`, o.destination),
          highlight: optL(`${p}.day.${o.dayId}.highlight`, o.highlight),
          body: optL(`${p}.day.${o.dayId}.body`, o.body),
          hidden: o.hidden,
        }),
      ),
      stayOverrides: (dep.stayOverrides ?? []).map(
        (o): StayOverride => ({
          stayId: o.stayId,
          hotelId: o.hotelId,
          town: optL(`${p}.stay.${o.stayId}.town`, o.town),
          nights: o.nights,
          hidden: o.hidden,
        }),
      ),
    };
  }
  return { trip, departureContent };
}

/** The textual part of a departure that comes from the content document. */
export interface DepartureContent {
  note: Localized | null;
  baggage: Partial<Record<FlightDirection, Localized>>;
  dayOverrides: DayOverride[];
  stayOverrides: StayOverride[];
}
