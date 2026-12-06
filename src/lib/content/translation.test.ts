import { describe, expect, it } from "vitest";
import { buildTrip, emptyTripDoc, extractSegments, hashText, type TripDoc } from "./tripDoc";
import { planTranslation, publishProblems, reviewRows, textsForBuild, type StoredSegment } from "./translation";

const doc = (): TripDoc => ({
  ...emptyTripDoc(),
  title: "Эльзас",
  summary: "Кольмар и Страсбург",
  days: [
    { id: "d1", destination: "Кольмар", highlight: "Прилёт", body: "Прогулка" },
    { id: "d2", destination: "Страсбург", highlight: "Собор", body: "Старый город" },
  ],
  departures: { dep1: { note: "Другой отель", dayOverrides: [{ dayId: "d2", highlight: "Ужин" }] } },
});

/** Approved translations of every segment of a document. */
const approvedFor = (d: TripDoc): StoredSegment[] =>
  extractSegments(d).flatMap((s) =>
    (["he", "en"] as const).map((locale) => ({
      key: s.key,
      locale,
      sourceHash: hashText(s.ru),
      text: `${locale}:${s.ru}`,
      manuallyEdited: false,
      approved: true,
    })),
  );

describe("segments", () => {
  it("covers texts, days and departure overrides, skipping empty fields", () => {
    const keys = extractSegments(doc()).map((s) => s.key);
    expect(keys).toContain("day.d2.highlight");
    expect(keys).toContain("dep.dep1.note");
    expect(keys).toContain("dep.dep1.day.d2.highlight");
    expect(keys).not.toContain("description"); // empty
  });
});

describe("PUB-01: only changed segments are re-translated", () => {
  it("re-translates one changed day and keeps manual edits elsewhere", () => {
    const published = doc();
    const stored = approvedFor(published);
    // A manual edit on another segment
    const manual = stored.find((s) => s.key === "summary" && s.locale === "he")!;
    manual.text = "עריכה ידנית";
    manual.manuallyEdited = true;

    const draft = doc();
    draft.days[0].body = "Вечерняя прогулка"; // one day changed in Russian

    const plan = planTranslation(draft, stored);
    expect(plan.he.map((p) => p.key)).toEqual(["day.d1.body"]);
    expect(plan.en.map((p) => p.key)).toEqual(["day.d1.body"]);

    const rows = reviewRows(draft, stored, "he", published);
    expect(rows.find((r) => r.key === "day.d1.body")).toMatchObject({ status: "stale", changedSincePublish: true });
    expect(rows.find((r) => r.key === "summary")).toMatchObject({ text: "עריכה ידנית", manuallyEdited: true, changedSincePublish: false });
  });

  it("blocks publishing while any segment in any language is stale or unapproved", () => {
    const draft = doc();
    const stored = approvedFor(draft);
    expect(publishProblems(draft, stored)).toEqual([]);

    draft.title = "Эльзас зимой";
    const problems = publishProblems(draft, stored);
    expect(problems).toEqual([
      { locale: "he", key: "title", status: "stale" },
      { locale: "en", key: "title", status: "stale" },
    ]);
  });

  it("public build uses approved text only; preview may show drafts", () => {
    const d = doc();
    const stored = approvedFor(d);
    const he = stored.find((s) => s.key === "title" && s.locale === "he")!;
    he.approved = false;
    he.text = "טיוטה";
    expect(textsForBuild(d, stored, { includeDrafts: false }).he.title).toBeUndefined();
    expect(textsForBuild(d, stored, { includeDrafts: true }).he.title).toBe("טיוטה");
  });
});

describe("buildTrip", () => {
  it("assembles three languages and departure overrides", () => {
    const d = doc();
    const { trip, departureContent } = buildTrip(
      { id: "t1", slug: "alsace", status: "active" },
      d,
      textsForBuild(d, approvedFor(d), { includeDrafts: false }),
    );
    expect(trip.title).toEqual({ ru: "Эльзас", he: "he:Эльзас", en: "en:Эльзас" });
    expect(trip.days[1].order).toBe(2);
    expect(departureContent.dep1.dayOverrides[0].highlight).toEqual({ ru: "Ужин", he: "he:Ужин", en: "en:Ужин" });
    expect(departureContent.dep1.dayOverrides[0].body).toBeUndefined(); // inherit
    expect(trip.description).toEqual({ ru: "", he: "", en: "" });
  });
});
