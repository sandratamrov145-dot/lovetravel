// Trip search (spec "חיפוש טיולים", §4). Pure functions: the page passes the published
// catalog, destinations and admin thresholds. Seat checks happen here, on the server;
// results carry departures that the page resolves with resolveTrip(), so hidden counts
// and hidden prices never reach the browser.

import { canFitParty, publicAvailability, upcomingDepartures } from "./resolve";
import { daysBetween, todayInZone } from "./time";
import type { Departure, Destination, Localized, SearchSettings } from "./types";

export interface SearchQuery {
  destination?: string;
  from?: string; // YYYY-MM-DD, inclusive
  to?: string; // YYYY-MM-DD, inclusive
  partySize?: number;
}

export type SearchError = "invertedRange" | "invalidDate" | "invalidParty";

export type MatchReason = "match" | "alternate_dates" | "nearby_destination";

export interface SearchHit {
  tripId: string;
  departure: Departure;
  reason: MatchReason;
  /** alternate_dates: days the departure lies outside the window (negative = earlier). */
  shiftDays?: number;
  /** nearby_destination: distance from the requested destination and the trip destination it was measured to. */
  distanceKm?: number;
  nearDestinationId?: string;
  /** Other departures of the same trip that match in the same way. */
  moreDepartureIds: string[];
}

export interface FullHit {
  tripId: string;
  departure: Departure;
}

export interface SearchResult {
  available: SearchHit[];
  /** Full departures matching destination and dates: shown below, with the waiting list. */
  full: FullHit[];
  /** The query named a destination we know (or matched a trip title). */
  destinationRecognized: boolean;
  /** Requested destinations, for the "nearby" explanation. */
  matchedDestinationIds: string[];
}

export interface SearchableTrip {
  tripId: string;
  title: Localized;
  destinationIds: string[];
  departures: Departure[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Validate raw form values. Empty fields do not restrict the search. */
export function parseQuery(raw: Record<string, string | string[] | undefined>): { query: SearchQuery } | { error: SearchError; query: SearchQuery } {
  const one = (k: string) => {
    const v = raw[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const query: SearchQuery = { destination: one("destination")?.slice(0, 100) };
  const from = one("from");
  const to = one("to");
  const party = one("party");
  if (from) query.from = from;
  if (to) query.to = to;
  if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) return { error: "invalidDate", query };
  if (from && to && to < from) return { error: "invertedRange", query };
  if (party) {
    const n = Number(party);
    if (!Number.isInteger(n) || n < 1 || n > 50) return { error: "invalidParty", query };
    query.partySize = n;
  }
  return { query };
}

export const isEmptyQuery = (q: SearchQuery) => !q.destination && !q.from && !q.to && !q.partySize;

/** Case, accents, ё/е, Hebrew geresh and punctuation do not matter when matching names. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-֑ͯ-ׇ]/g, "") // Latin accents, Hebrew points
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[׳״'"`’‘.,()]/g, "")
    .replace(/[-–—_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const namesOf = (d: Destination) => [d.name.en, d.name.ru, d.name.he, ...d.aliases].map(normalizeName).filter(Boolean);

/**
 * Destinations the text names, in any of the three languages, independent of the UI language.
 * A started word (3+ letters) also matches, so "Пари" finds Paris.
 */
export function matchDestinations(text: string, destinations: Destination[]): Destination[] {
  const q = normalizeName(text);
  if (!q) return [];
  const exact = destinations.filter((d) => namesOf(d).includes(q) || d.keywords.map(normalizeName).includes(q));
  if (exact.length || q.length < 3) return exact;
  return destinations.filter((d) => namesOf(d).some((n) => n.startsWith(q)));
}

/** The destinations plus everything below them (France → Colmar, Strasbourg). */
export function withDescendants(ids: string[], destinations: Destination[]): Set<string> {
  const out = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of destinations) {
      if (d.parentId && out.has(d.parentId) && !out.has(d.id)) {
        out.add(d.id);
        grew = true;
      }
    }
  }
  return out;
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Days a departure lies outside the window: 0 inside, negative when earlier, positive when later. */
export function windowShift(dep: Departure, from?: string, to?: string): number {
  const early = from && dep.startDate < from ? daysBetween(dep.startDate, from) : 0;
  const late = to && dep.endDate > to ? daysBetween(to, dep.endDate) : 0;
  return late >= early ? late : -early;
}

export function searchTrips(
  trips: SearchableTrip[],
  destinations: Destination[],
  settings: SearchSettings,
  query: SearchQuery,
  today = todayInZone(),
): SearchResult {
  const byId = new Map(destinations.map((d) => [d.id, d]));
  const named = query.destination ? matchDestinations(query.destination, destinations) : [];
  const wanted = withDescendants(
    named.map((d) => d.id),
    destinations,
  );
  const q = query.destination ? normalizeName(query.destination) : "";
  const titleMatch = (t: SearchableTrip) =>
    q.length >= 3 && Object.values(t.title).some((title) => normalizeName(title).includes(q));

  // Coordinates of what was asked for: the named places, or their sub-places when the named one has none.
  const origins = [...wanted]
    .map((id) => byId.get(id))
    .filter((d): d is Destination & { lat: number; lng: number } => d?.lat != null && d?.lng != null);

  const party = query.partySize ?? 1;
  const bookable = (d: Departure) =>
    query.partySize ? canFitParty(d, party) : publicAvailability(d).state === "open";

  const exact: SearchHit[] = [];
  const altDates: SearchHit[] = [];
  const nearby: SearchHit[] = [];
  const full: FullHit[] = [];
  let recognized = !query.destination || named.length > 0;

  for (const trip of trips) {
    let destExact = !query.destination || trip.destinationIds.some((id) => wanted.has(id));
    if (!destExact && titleMatch(trip)) {
      destExact = true;
      recognized = true;
    }
    let near: { km: number; id: string } | null = null;
    if (!destExact && settings.maxDistanceKm !== null && origins.length) {
      for (const id of trip.destinationIds) {
        const d = byId.get(id);
        if (d?.lat == null || d?.lng == null) continue;
        for (const o of origins) {
          const km = distanceKm(o, { lat: d.lat, lng: d.lng });
          if (km <= settings.maxDistanceKm && (!near || km < near.km)) near = { km: Math.round(km), id };
        }
      }
    }
    if (!destExact && !near) continue;

    const deps = upcomingDepartures(trip.departures, today).filter((d) => d.startDate >= today);
    for (const dep of deps) {
      const shift = windowShift(dep, query.from, query.to);
      const isFull = publicAvailability(dep).state === "full";
      if (isFull) {
        if (destExact && shift === 0) full.push({ tripId: trip.tripId, departure: dep });
        continue;
      }
      if (!bookable(dep)) continue;
      const base = { tripId: trip.tripId, departure: dep, moreDepartureIds: [] as string[] };
      if (destExact && shift === 0) exact.push({ ...base, reason: "match" });
      else if (destExact && settings.maxWeekShift !== null && Math.ceil(Math.abs(shift) / 7) <= settings.maxWeekShift)
        altDates.push({ ...base, reason: "alternate_dates", shiftDays: shift });
      else if (near && shift === 0)
        nearby.push({ ...base, reason: "nearby_destination", distanceKm: near.km, nearDestinationId: near.id });
    }
  }

  const byStart = (a: SearchHit, b: SearchHit) => a.departure.startDate.localeCompare(b.departure.startDate);
  // One card per trip: its best departure, plus how many more match the same way.
  const group = (hits: SearchHit[], deviation: (h: SearchHit) => number, skip = new Set<string>()) => {
    const sorted = [...hits].sort((a, b) => deviation(a) - deviation(b) || byStart(a, b));
    const out = new Map<string, SearchHit>();
    for (const h of sorted) {
      if (skip.has(h.tripId)) continue;
      const first = out.get(h.tripId);
      if (first) first.moreDepartureIds.push(h.departure.id);
      else out.set(h.tripId, { ...h, moreDepartureIds: [] });
    }
    return [...out.values()];
  };

  let available: SearchHit[];
  if (exact.length) {
    available = group(exact, () => 0);
  } else {
    // No full match: the requested destination on other dates comes before a nearby destination.
    const dated = group(altDates, (h) => Math.abs(h.shiftDays ?? 0));
    const near = group(nearby, (h) => h.distanceKm ?? 0, new Set(dated.map((h) => h.tripId)));
    available = [...dated, ...near];
  }

  return {
    available,
    full: full.sort((a, b) => a.departure.startDate.localeCompare(b.departure.startDate)),
    destinationRecognized: recognized,
    matchedDestinationIds: named.map((d) => d.id),
  };
}
