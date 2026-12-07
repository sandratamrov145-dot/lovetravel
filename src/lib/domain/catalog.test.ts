import { describe, expect, it } from "vitest";
import { categoryOrder, sortCards } from "./catalog";
import type { Departure, FxToIls } from "./types";

const TODAY = "2026-12-07";
const fx: FxToIls = { ILS: 1, USD: 3.7, EUR: 4 };
const dep = (id: string, p: Partial<Departure>): Departure => ({
  id,
  tripId: id,
  published: true,
  startDate: "2027-01-10",
  endDate: "2027-01-15",
  registrationState: "open",
  currency: "ILS",
  priceSingle: null,
  priceCouple: null,
  showPriceSingle: true,
  showPriceCouple: true,
  available: 10,
  showAvailable: false,
  dayOverrides: [],
  stayOverrides: [],
  flights: [],
  baggage: {},
  ...p,
});
const card = (id: string, p: Partial<Departure>) => ({ tripId: id, departures: [dep(id, p)] });

// CAT-01: couple price across currencies, a pinned trip and a trip without a couple price.
const cards = [
  card("pinned-usd", { currency: "USD", priceCouple: 450000 }), // 16,650 ILS
  card("eur", { currency: "EUR", priceCouple: 349000 }), // 13,960 ILS
  card("no-couple", { currency: "ILS", priceSingle: 790000 }),
  card("hidden-couple", { currency: "ILS", priceCouple: 100000, showPriceCouple: false }),
  card("ils", { currency: "ILS", priceCouple: 1500000, startDate: "2027-02-01", endDate: "2027-02-11" }),
];
const links = [
  { tripId: "eur", categoryId: "c", order: 1, pinned: false },
  { tripId: "ils", categoryId: "c", order: 2, pinned: false },
  { tripId: "no-couple", categoryId: "c", order: 3, pinned: false },
  { tripId: "hidden-couple", categoryId: "c", order: 4, pinned: false },
  { tripId: "pinned-usd", categoryId: "c", order: 9, pinned: true },
  { tripId: "eur", categoryId: "other", order: 1, pinned: true },
];
const ids = (xs: { tripId: string }[]) => xs.map((x) => x.tripId);

describe("category order", () => {
  it("default: pinned first, then manual order of that category", () => {
    expect(ids(categoryOrder(cards, links, "c"))).toEqual(["pinned-usd", "eur", "ils", "no-couple", "hidden-couple"]);
  });
  it("only trips of the category, with that category's pins", () => {
    expect(ids(categoryOrder(cards, links, "other"))).toEqual(["eur"]);
  });
});

describe("visitor sort (CAT-01)", () => {
  const base = categoryOrder(cards, links, "c");
  it("couple price ascending in ILS value; missing or hidden prices last", () => {
    expect(ids(sortCards(base, "price-asc", "couple", fx, TODAY))).toEqual(["eur", "ils", "pinned-usd", "no-couple", "hidden-couple"]);
  });
  it("descending keeps missing prices last and overrides the pin", () => {
    expect(ids(sortCards(base, "price-desc", "couple", fx, TODAY))).toEqual(["pinned-usd", "ils", "eur", "no-couple", "hidden-couple"]);
  });
  it("fx changes the order (sorting only)", () => {
    expect(ids(sortCards(base, "price-asc", "couple", { ...fx, EUR: 5 }, TODAY)).slice(0, 2)).toEqual(["ils", "pinned-usd"]);
  });
  it("nights of the departure shown on the card", () => {
    expect(ids(sortCards(base, "nights-desc", "single", fx, TODAY))[0]).toBe("ils");
  });
  it("default returns the pinned/manual order", () => {
    expect(sortCards(base, "default", "couple", fx, TODAY)).toBe(base);
  });
});
