import { describe, expect, it } from "vitest";
import { departures, hotels, trips } from "@/lib/data/sample";
import { canFitParty, cardDeparture, publicAvailability, resolveTrip, visiblePrices } from "./resolve";
import type { Departure } from "./types";

const alsace = trips.find((t) => t.id === "trip-alsace")!;
const japan = trips.find((t) => t.id === "trip-japan")!;
const depFull = departures.find((d) => d.id === "dep-alsace-1")!;
const depOpen = departures.find((d) => d.id === "dep-alsace-2")!;
const depTuscany = departures.find((d) => d.id === "dep-tuscany-1")!;
const TODAY = "2026-12-06";

describe("catalog card departure", () => {
  it("shows the nearest OPEN departure even when an earlier one is full", () => {
    const r = cardDeparture([depFull, depOpen], TODAY);
    expect(r.departure?.id).toBe("dep-alsace-2");
    expect(r.allFull).toBe(false);
    expect(r.moreCount).toBe(1);
  });

  it("flags all-full when no departure is open", () => {
    const r = cardDeparture([depFull], TODAY);
    expect(r.allFull).toBe(true);
    expect(r.departure?.id).toBe("dep-alsace-1");
  });

  it("drops departures that have ended", () => {
    const r = cardDeparture([depFull, depOpen], "2026-12-19");
    expect(r.departure?.id).toBe("dep-alsace-2");
    expect(r.moreCount).toBe(0);
  });
});

describe("availability", () => {
  it("0 seats means full even if state was left open", () => {
    expect(publicAvailability({ ...depOpen, available: 0 }).state).toBe("full");
  });

  it("freed seats on a full departure stay closed and hidden until reopened (INV-03)", () => {
    const a = publicAvailability({ ...depFull, available: 2 });
    expect(a).toEqual({ state: "full" });
  });

  it("hides the seat count when the display toggle is off", () => {
    expect(publicAvailability(depTuscany)).toEqual({ state: "open", seatsShown: null });
    expect(publicAvailability(depOpen)).toEqual({ state: "open", seatsShown: 5 });
  });

  it("decides party fit on the server even when the count is hidden", () => {
    expect(canFitParty(depTuscany, 8)).toBe(true);
    expect(canFitParty(depTuscany, 9)).toBe(false);
  });

  it("an unknown count (NULL) never promises seats", () => {
    const unknown: Departure = { ...depOpen, available: null };
    expect(canFitParty(unknown, 1)).toBe(false);
    expect(publicAvailability(unknown).state).toBe("open");
  });
});

describe("prices", () => {
  it("never exposes a hidden price", () => {
    expect(visiblePrices(depTuscany)).toEqual([{ kind: "couple", amount: 450000, currency: "USD" }]);
  });
});

describe("resolveTrip", () => {
  it("applies day and stay overrides only to their departure (TRIP-01)", () => {
    const withOverride = resolveTrip(alsace, depOpen, hotels, "en");
    const base = resolveTrip(alsace, depFull, hotels, "en");
    expect(withOverride.days[2].highlight).toBe("Christmas Eve dinner");
    expect(base.days[2].highlight).toBe("Christmas markets");
    expect(withOverride.stays[1].hotelName).toBe("Hôtel Régent Petite France");
    expect(base.stays[1].hotelName).toBe("Hôtel Cour du Corbeau");
    expect(withOverride.departure?.note).toContain("different hotel");
    expect(base.departure?.note).toBeNull();
  });

  it("numbers hotel nights in itinerary order", () => {
    const r = resolveTrip(alsace, depOpen, hotels, "he");
    expect(r.stays.map((s) => [s.firstNight, s.lastNight])).toEqual([
      [1, 3],
      [4, 4],
    ]);
  });

  it("computes nights from the local dates", () => {
    expect(resolveTrip(alsace, depOpen, hotels, "ru").departure?.nights).toBe(4);
  });

  it("computes layovers across time zones and flags next-day arrival (TRIP-03)", () => {
    const r = resolveTrip(alsace, depOpen, hotels, "en");
    const out = r.flights.find((l) => l.direction === "outbound")!;
    const ret = r.flights.find((l) => l.direction === "return")!;
    expect(out.segments[0].layoverMinutesAfter).toBe(105); // 08:45 → 10:30, both Europe/Berlin
    expect(out.baggage).toBe("Personal item and 23 kg suitcase");
    expect(ret.baggage).toBe("Personal item only");
    expect(ret.segments[0].arrivalDayOffset).toBe(1);
    expect(out.timesPending).toBe(false);
  });

  it("rejects a departure that belongs to another trip", () => {
    expect(() => resolveTrip(alsace, depTuscany, hotels, "en")).toThrow();
  });

  it("returns planning state for a trip in planning", () => {
    const r = resolveTrip(japan, null, hotels, "he");
    expect(r.departure).toBeNull();
    expect(r.seasonEstimate).toBe("סתיו 2027");
  });
});
