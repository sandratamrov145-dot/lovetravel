// Card order on catalog and category pages (spec "סדר הכרטיסים בכל קטגוריה", §4.5).

import { cardDeparture, visiblePrices } from "./resolve";
import { daysBetween, todayInZone } from "./time";
import type { Departure, FxToIls, TripCategoryLink } from "./types";

export type SortKey = "default" | "price-asc" | "price-desc" | "nights-asc" | "nights-desc";
export type PriceKind = "single" | "couple";
export const SORT_KEYS: SortKey[] = ["default", "price-asc", "price-desc", "nights-asc", "nights-desc"];

export interface SortableCard {
  tripId: string;
  departures: Departure[];
}

/** Category default: pinned first, then the admins' manual order (both per category). */
export function categoryOrder<T extends SortableCard>(cards: T[], links: TripCategoryLink[], categoryId: string): T[] {
  const byTrip = new Map(links.filter((l) => l.categoryId === categoryId).map((l) => [l.tripId, l]));
  return cards
    .filter((c) => byTrip.has(c.tripId))
    .sort((a, b) => {
      const la = byTrip.get(a.tripId)!;
      const lb = byTrip.get(b.tripId)!;
      return Number(lb.pinned) - Number(la.pinned) || la.order - lb.order;
    });
}

/**
 * The visitor's explicit sort, applied to every card including pinned ones.
 * Price: the chosen price kind of the departure shown on the card, compared in ILS
 * (daily rate, for ordering only). Cards without a visible price of that kind go last
 * in both directions. Nights: the nights of the departure shown on the card.
 * Ties keep the incoming (default) order.
 */
export function sortCards<T extends SortableCard>(
  cards: T[],
  sort: SortKey,
  priceKind: PriceKind,
  fx: FxToIls,
  today = todayInZone(),
): T[] {
  if (sort === "default") return cards;
  const value = (c: T): number | null => {
    const dep = cardDeparture(c.departures, today).departure;
    if (!dep) return null;
    if (sort.startsWith("nights")) return daysBetween(dep.startDate, dep.endDate);
    const price = visiblePrices(dep).find((p) => p.kind === priceKind);
    const rate = price?.currency === "ILS" ? 1 : price && fx[price.currency];
    return price && rate ? price.amount * rate : null;
  };
  const desc = sort.endsWith("desc");
  return cards
    .map((c, i) => ({ c, i, v: value(c) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
      return (desc ? b.v - a.v : a.v - b.v) || a.i - b.i;
    })
    .map((x) => x.c);
}

export const parseSort = (v: string | string[] | undefined): SortKey =>
  SORT_KEYS.includes(v as SortKey) ? (v as SortKey) : "default";
export const parsePriceKind = (v: string | string[] | undefined): PriceKind => (v === "couple" ? "couple" : "single");
