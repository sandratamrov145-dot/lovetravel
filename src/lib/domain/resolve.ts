// The single "departure resolver" required by spec §4: published itinerary content
// + the departure's overrides + locale + current price/availability.
// Consumers: catalog card, trip page, search, PDF, share link and contact message.
// It never exposes a hidden price or a hidden seat count.

import type { Locale } from "@/lib/i18n/config";
import { daysBetween, todayInZone, zonedLocalToInstant } from "./time";
import type {
  Currency,
  Departure,
  FlightDirection,
  FlightSegment,
  Hotel,
  HotelRating,
  Localized,
  Trip,
  WalkingLevel,
} from "./types";

export type PublicAvailability =
  | { state: "open"; seatsShown: number | null }
  | { state: "full" }
  | { state: "planning" };

export interface VisiblePrice {
  kind: "single" | "couple";
  amount: number; // minor units
  currency: Currency;
}

export interface ResolvedDay {
  id: string;
  number: number;
  destination: string;
  highlight: string;
  body: string;
}

export interface ResolvedStay {
  id: string;
  hotelId: string;
  hotelName: string;
  imageUrl: string | null;
  evelinaNote: string | null;
  town: string;
  nights: number;
  firstNight: number;
  lastNight: number;
  rating: HotelRating | null;
}

export interface ResolvedSegment {
  id: string;
  airline: string | null;
  flightNumber: string | null;
  fromAirport: string;
  toAirport: string;
  departLocal: string | null;
  arriveLocal: string | null;
  /** Calendar days between local departure and local arrival (e.g. 1 = lands next day). */
  arrivalDayOffset: number;
  /** Minutes waiting at the connection before the next segment, if both times are known. */
  layoverMinutesAfter: number | null;
}

export interface ResolvedLeg {
  direction: FlightDirection;
  segments: ResolvedSegment[];
  baggage: string | null;
  timesPending: boolean; // true when any departure/arrival time is still missing
}

export interface ResolvedDeparture {
  id: string;
  startDate: string;
  endDate: string;
  nights: number;
  availability: PublicAvailability;
  prices: VisiblePrice[];
  note: string | null;
}

export interface ResolvedTrip {
  tripId: string;
  slug: string;
  locale: Locale;
  title: string;
  summary: string;
  description: string;
  heroImageUrl: string;
  seasonEstimate: string | null;
  guideLanguage: string;
  groupSize: string;
  walkingLevel: WalkingLevel;
  walkingNote: string;
  included: string[];
  extras: string[];
  flightsIncluded: boolean | null;
  paymentTerms: string;
  departure: ResolvedDeparture | null;
  days: ResolvedDay[];
  stays: ResolvedStay[];
  flights: ResolvedLeg[];
}

const pick = (text: Localized, locale: Locale): string => text[locale] || text.en || "";

/** Public availability of one departure. Server-side only data stays inside. */
export const publicAvailability = (dep: Departure): PublicAvailability => {
  if (dep.registrationState === "full" || dep.available === 0) return { state: "full" };
  return {
    state: "open",
    seatsShown: dep.showAvailable && dep.available !== null ? dep.available : null,
  };
};

/**
 * Server-side decision whether a party fits (spec §4: "ההכרעה אם יש די מקומות נעשית בשרת").
 * An unknown count (NULL) cannot promise seats.
 */
export const canFitParty = (dep: Departure, partySize: number): boolean =>
  publicAvailability(dep).state === "open" && dep.available !== null && dep.available >= partySize;

export const visiblePrices = (dep: Departure): VisiblePrice[] => {
  const out: VisiblePrice[] = [];
  if (dep.showPriceSingle && dep.priceSingle !== null)
    out.push({ kind: "single", amount: dep.priceSingle, currency: dep.currency });
  if (dep.showPriceCouple && dep.priceCouple !== null)
    out.push({ kind: "couple", amount: dep.priceCouple, currency: dep.currency });
  return out;
};

/** Published departures that have not ended yet, ordered by start date. */
export const upcomingDepartures = (departures: Departure[], today = todayInZone()): Departure[] =>
  departures
    .filter((d) => d.published && d.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

/**
 * Departure shown on a catalog card: the nearest OPEN one, even if an earlier one is full.
 * If none is open, the nearest upcoming (full) one, and the card says "all dates full".
 */
export const cardDeparture = (
  departures: Departure[],
  today = todayInZone(),
): { departure: Departure | null; allFull: boolean; moreCount: number } => {
  const upcoming = upcomingDepartures(departures, today);
  if (upcoming.length === 0) return { departure: null, allFull: false, moreCount: 0 };
  const open = upcoming.find((d) => publicAvailability(d).state === "open");
  return {
    departure: open ?? upcoming[0],
    allFull: !open,
    moreCount: upcoming.length - 1,
  };
};

const resolveDays = (trip: Trip, dep: Departure | null, locale: Locale): ResolvedDay[] => {
  const overrides = new Map((dep?.dayOverrides ?? []).map((o) => [o.dayId, o]));
  return [...trip.days]
    .sort((a, b) => a.order - b.order)
    .filter((d) => !overrides.get(d.id)?.hidden)
    .map((d, i) => {
      const o = overrides.get(d.id);
      return {
        id: d.id,
        number: i + 1,
        destination: pick(o?.destination ?? d.destination, locale),
        highlight: pick(o?.highlight ?? d.highlight, locale),
        body: pick(o?.body ?? d.body, locale),
      };
    });
};

const resolveStays = (
  trip: Trip,
  dep: Departure | null,
  hotels: Map<string, Hotel>,
  locale: Locale,
): ResolvedStay[] => {
  const overrides = new Map((dep?.stayOverrides ?? []).map((o) => [o.stayId, o]));
  let night = 1;
  return [...trip.stays]
    .sort((a, b) => a.order - b.order)
    .filter((s) => !overrides.get(s.id)?.hidden)
    .map((s) => {
      const o = overrides.get(s.id);
      const hotelId = o?.hotelId ?? s.hotelId;
      const hotel = hotels.get(hotelId);
      const nights = o?.nights ?? s.nights;
      const firstNight = night;
      night += nights;
      return {
        id: s.id,
        hotelId,
        hotelName: hotel?.name ?? "",
        imageUrl: hotel?.imageUrl ?? null,
        evelinaNote: hotel?.evelinaNote ? pick(hotel.evelinaNote, locale) : null,
        town: pick(o?.town ?? s.town, locale),
        nights,
        firstNight,
        lastNight: firstNight + nights - 1,
        rating: hotel?.rating ?? null,
      };
    });
};

const resolveLeg = (
  direction: FlightDirection,
  segments: FlightSegment[],
  baggage: Localized | undefined,
  locale: Locale,
): ResolvedLeg | null => {
  const sorted = segments.filter((s) => s.direction === direction).sort((a, b) => a.order - b.order);
  const baggageText = baggage ? pick(baggage, locale).trim() || null : null;
  if (sorted.length === 0 && !baggageText) return null;
  const resolved = sorted.map((s, i): ResolvedSegment => {
    const next = sorted[i + 1];
    let layover: number | null = null;
    if (next && s.arriveLocal && next.departLocal) {
      const arrive = zonedLocalToInstant(s.arriveLocal, s.arriveTz);
      const leave = zonedLocalToInstant(next.departLocal, next.departTz);
      layover = Math.round((leave - arrive) / 60_000);
    }
    const offset =
      s.departLocal && s.arriveLocal ? daysBetween(s.departLocal.slice(0, 10), s.arriveLocal.slice(0, 10)) : 0;
    return {
      id: s.id,
      airline: s.airline ?? null,
      flightNumber: s.flightNumber ?? null,
      fromAirport: s.fromAirport,
      toAirport: s.toAirport,
      departLocal: s.departLocal ?? null,
      arriveLocal: s.arriveLocal ?? null,
      arrivalDayOffset: offset,
      layoverMinutesAfter: layover,
    };
  });
  return {
    direction,
    segments: resolved,
    baggage: baggageText,
    timesPending: resolved.length === 0 || resolved.some((s) => !s.departLocal || !s.arriveLocal),
  };
};

/**
 * Resolve a trip for one departure (or for none — e.g. a trip in planning).
 * Throws if the departure belongs to another trip (spec §6: reject a foreign departure).
 */
export const resolveTrip = (
  trip: Trip,
  departure: Departure | null,
  hotels: Hotel[],
  locale: Locale,
): ResolvedTrip => {
  if (departure && departure.tripId !== trip.id) {
    throw new Error(`Departure ${departure.id} does not belong to trip ${trip.id}`);
  }
  const hotelMap = new Map(hotels.map((h) => [h.id, h]));
  const dep = departure;

  return {
    tripId: trip.id,
    slug: trip.slug,
    locale,
    title: pick(trip.title, locale),
    summary: pick(trip.summary, locale),
    description: pick(trip.description, locale),
    heroImageUrl: trip.heroImageUrl,
    seasonEstimate: trip.seasonEstimate ? pick(trip.seasonEstimate, locale) : null,
    guideLanguage: pick(trip.guideLanguage, locale),
    groupSize: pick(trip.groupSize, locale),
    walkingLevel: trip.walkingLevel,
    walkingNote: pick(trip.walkingNote, locale),
    included: trip.included.map((t) => pick(t, locale)),
    extras: trip.extras.map((t) => pick(t, locale)),
    flightsIncluded: trip.flightsIncluded,
    paymentTerms: pick(trip.paymentTerms, locale),
    departure: dep
      ? {
          id: dep.id,
          startDate: dep.startDate,
          endDate: dep.endDate,
          nights: daysBetween(dep.startDate, dep.endDate),
          availability: trip.status === "planning" ? { state: "planning" } : publicAvailability(dep),
          prices: visiblePrices(dep),
          note: dep.note ? pick(dep.note, locale).trim() || null : null,
        }
      : null,
    days: resolveDays(trip, dep, locale),
    stays: resolveStays(trip, dep, hotelMap, locale),
    flights: dep
      ? (["outbound", "return"] as const)
          .map((dir) => resolveLeg(dir, dep.flights, dep.baggage[dir], locale))
          .filter((l): l is ResolvedLeg => l !== null)
      : [],
  };
};
