import { describe, expect, it } from "vitest";
import { matchDestinations, normalizeName, parseQuery, searchTrips, windowShift, type SearchableTrip } from "./search";
import type { Departure, Destination } from "./types";

const TODAY = "2026-12-07";
const L = (en: string, ru: string, he: string) => ({ en, ru, he });
const dest = (id: string, name: ReturnType<typeof L>, p: Partial<Destination> = {}): Destination => ({
  id,
  parentId: null,
  kind: "city",
  name,
  aliases: [],
  keywords: [],
  lat: null,
  lng: null,
  ...p,
});
const destinations = [
  dest("fr", L("France", "Франция", "צרפת"), { kind: "country" }),
  dest("paris", L("Paris", "Париж", "פריז"), { parentId: "fr", lat: 48.857, lng: 2.352, aliases: ["פאריז"] }),
  dest("colmar", L("Colmar", "Кольмар", "קולמר"), { parentId: "fr", lat: 48.079, lng: 7.358 }),
  dest("basel", L("Basel", "Базель", "באזל"), { lat: 47.56, lng: 7.588 }), // ~60 km from Colmar
  dest("kyoto", L("Kyoto", "Киото", "קיוטו"), { lat: 35.01, lng: 135.77 }),
];

const dep = (id: string, tripId: string, startDate: string, endDate: string, p: Partial<Departure> = {}): Departure => ({
  id,
  tripId,
  published: true,
  startDate,
  endDate,
  registrationState: "open",
  currency: "ILS",
  priceSingle: 100000,
  priceCouple: null,
  showPriceSingle: true,
  showPriceCouple: false,
  available: 10,
  showAvailable: false,
  dayOverrides: [],
  stayOverrides: [],
  flights: [],
  baggage: {},
  ...p,
});
const trip = (tripId: string, destinationIds: string[], departures: Departure[]): SearchableTrip => ({
  tripId,
  title: L(tripId, tripId, tripId),
  destinationIds,
  departures,
});

const trips = [
  trip("colmar-trip", ["colmar"], [
    dep("c-dec", "colmar-trip", "2026-12-20", "2026-12-24", { available: 2 }),
    dep("c-jan", "colmar-trip", "2027-01-20", "2027-01-24"),
    dep("c-full", "colmar-trip", "2027-01-05", "2027-01-09", { registrationState: "full", available: 0 }),
  ]),
  trip("basel-trip", ["basel"], [dep("b-jan", "basel-trip", "2027-01-04", "2027-01-08")]),
  trip("kyoto-trip", ["kyoto"], [dep("k-apr", "kyoto-trip", "2027-04-01", "2027-04-10", { available: null })]),
];
const settings = { maxDistanceKm: 100, maxWeekShift: 3 };
const run = (raw: Record<string, string>, s = settings) => {
  const p = parseQuery(raw);
  if ("error" in p) throw new Error(p.error);
  return searchTrips(trips, destinations, s, p.query, TODAY);
};

describe("destination names", () => {
  it("normalizes case, accents, ё and geresh", () => {
    expect(normalizeName("Ёлка")).toBe("елка");
    expect(normalizeName("ארה״ב")).toBe("ארהב");
    expect(normalizeName("Zürich")).toBe("zurich");
  });
  it("recognizes any language regardless of UI language (SRCH-01)", () => {
    for (const q of ["Париж", "פריז", "paris", "פאריז", "Пари"]) expect(matchDestinations(q, destinations)[0]?.id).toBe("paris");
  });
});

describe("query validation", () => {
  it("rejects an inverted range", () => {
    expect(parseQuery({ from: "2027-01-10", to: "2027-01-01" })).toMatchObject({ error: "invertedRange" });
  });
  it("rejects a non-positive party", () => {
    expect(parseQuery({ party: "0" })).toMatchObject({ error: "invalidParty" });
  });
  it("window shift counts days outside, both edges inclusive", () => {
    const d = dep("x", "t", "2027-01-10", "2027-01-15");
    expect(windowShift(d, "2027-01-10", "2027-01-15")).toBe(0);
    expect(windowShift(d, "2027-01-12", "2027-01-20")).toBe(-2);
    expect(windowShift(d, "2027-01-01", "2027-01-13")).toBe(2);
  });
});

describe("search", () => {
  it("no fields: all upcoming bookable, full ones separately (SRCH-03)", () => {
    const r = run({});
    expect(r.available.map((h) => h.tripId).sort()).toEqual(["basel-trip", "colmar-trip", "kyoto-trip"]);
    expect(r.available.find((h) => h.tripId === "colmar-trip")).toMatchObject({ departure: { id: "c-dec" }, moreDepartureIds: ["c-jan"] });
    expect(r.full.map((f) => f.departure.id)).toEqual(["c-full"]);
  });

  it("one field filters partially (SRCH-03)", () => {
    expect(run({ destination: "France" }).available.map((h) => h.tripId)).toEqual(["colmar-trip"]);
    expect(run({ from: "2027-03-01" }).available.map((h) => h.tripId)).toEqual(["kyoto-trip"]);
  });

  it("full match needs both dates inside the window and seats for the whole party (SRCH-01)", () => {
    const r = run({ destination: "Кольмар", from: "2026-12-19", to: "2027-01-31", party: "3" });
    expect(r.available).toHaveLength(1);
    expect(r.available[0]).toMatchObject({ reason: "match", departure: { id: "c-jan" }, moreDepartureIds: [] });
  });

  it("unknown seat count never counts as enough for a party", () => {
    expect(run({ destination: "Kyoto", party: "2" }).available).toHaveLength(0);
    expect(run({ destination: "Kyoto" }).available).toHaveLength(1);
  });

  it("no full match: same destination on other dates before a nearby destination (SRCH-02)", () => {
    const r = run({ destination: "Colmar", from: "2027-01-03", to: "2027-01-10" });
    expect(r.available.map((h) => [h.tripId, h.reason])).toEqual([
      ["colmar-trip", "alternate_dates"],
      ["basel-trip", "nearby_destination"],
    ]);
    expect(r.available[0]).toMatchObject({ departure: { id: "c-dec" }, shiftDays: -14 });
    expect(r.available[1].distanceKm).toBeGreaterThan(40);
    expect(r.full.map((f) => f.departure.id)).toEqual(["c-full"]); // full departure in the window → waiting list
  });

  it("admin thresholds are respected (SRCH-02)", () => {
    const r = run({ destination: "Colmar", from: "2027-01-03", to: "2027-01-10" }, { maxDistanceKm: 20, maxWeekShift: 1 });
    expect(r.available).toHaveLength(0);
    expect(r.full).toHaveLength(1);
  });

  it("destination without trips: nothing found, form gets the query (SRCH-03)", () => {
    const r = run({ destination: "Лиссабон" });
    expect(r.available).toHaveLength(0);
    expect(r.full).toHaveLength(0);
    expect(r.destinationRecognized).toBe(false);
  });
});
