// Domain model (spec §3). Mirrors supabase/migrations/0001_init.sql.
// Dates of the itinerary are local calendar dates ("YYYY-MM-DD"), never instants.
// Prices are integers in minor units (agorot / cents) with an ISO currency code.

import type { Locale } from "@/lib/i18n/config";

/** Text in all three languages. Published content always has all three. */
export type Localized = Record<Locale, string>;

export type Currency = "ILS" | "USD" | "EUR";
export type WalkingLevel = "easy" | "moderate" | "challenging";

/** Trip-level lifecycle. "planning" = published without dates/prices yet. */
export type TripStatus = "planning" | "active";

/**
 * Departure registration state, independent of the seat count (spec §5).
 * - open: public registration open.
 * - full: closed to the public (set manually, or automatically when available hits 0).
 *   Stays closed even if seats are freed later, until an admin reopens manually,
 *   so the waiting list gets priority.
 */
export type RegistrationState = "open" | "full";

export interface Day {
  id: string; // stable id — overrides reference it
  order: number;
  destination: Localized;
  highlight: Localized; // the "main experience" shown in the accordion title
  body: Localized;
}

export interface Stay {
  id: string; // stable id — overrides reference it
  order: number;
  hotelId: string;
  town: Localized;
  nights: number;
}

export interface Hotel {
  id: string;
  name: string;
  imageUrl?: string | null;
  evelinaNote?: Localized | null; // optional personal sentence
  rating?: HotelRating | null; // filled by the rating provider; may be missing
}

export interface HotelRating {
  source: "google" | "tripadvisor" | "booking";
  score: number;
  scale: number; // keep the provider's original scale (e.g. 5 or 10)
  reviewsUrl?: string | null;
}

export interface Trip {
  id: string;
  slug: string;
  status: TripStatus;
  title: Localized;
  summary: Localized;
  description: Localized;
  heroImageUrl: string;
  destinationIds: string[];
  seasonEstimate?: Localized | null; // e.g. "Spring 2027" when no exact date yet
  guideLanguage: Localized;
  groupSize: Localized; // free wording: "Up to 16 travelers"
  walkingLevel: WalkingLevel;
  walkingNote: Localized;
  included: Localized[];
  extras: Localized[];
  flightsIncluded: boolean | null;
  paymentTerms: Localized;
  days: Day[];
  stays: Stay[];
}

export interface DayOverride {
  dayId: string;
  destination?: Localized;
  highlight?: Localized;
  body?: Localized;
  hidden?: boolean; // explicit hide is represented separately from "inherit"
}

export interface StayOverride {
  stayId: string;
  hotelId?: string;
  town?: Localized;
  nights?: number;
  hidden?: boolean;
}

export type FlightDirection = "outbound" | "return";

export interface FlightSegment {
  id: string;
  direction: FlightDirection;
  order: number;
  airline?: string | null;
  flightNumber?: string | null;
  fromAirport: string; // IATA
  toAirport: string;
  /** Local wall-clock time at the departure airport, "YYYY-MM-DDTHH:mm". Null = not set yet. */
  departLocal?: string | null;
  departTz: string; // IANA zone of the departure airport
  arriveLocal?: string | null;
  arriveTz: string;
}

export interface Departure {
  id: string;
  tripId: string;
  published: boolean;
  startDate: string; // local date
  endDate: string; // local date
  registrationState: RegistrationState;
  currency: Currency;
  priceSingle: number | null; // minor units
  priceCouple: number | null; // total for two travelers, whole trip, minor units
  showPriceSingle: boolean;
  showPriceCouple: boolean;
  /** Seats that can be allocated now (after active holds). NULL = unknown, not zero. */
  available: number | null;
  showAvailable: boolean;
  note?: Localized | null;
  dayOverrides: DayOverride[];
  stayOverrides: StayOverride[];
  flights: FlightSegment[];
  baggage: Partial<Record<FlightDirection, Localized>>;
}

// ───────── catalog structure (spec "קטגוריות וניווט", "חיפוש טיולים") ─────────

export interface Category {
  id: string;
  slug: string;
  parentId: string | null;
  name: Localized;
  order: number;
  visible: boolean;
}

/** A trip in a category, with that category's own manual order and pin. */
export interface TripCategoryLink {
  tripId: string;
  categoryId: string;
  order: number;
  pinned: boolean;
}

export type DestinationKind = "country" | "region" | "city";

export interface Destination {
  id: string;
  parentId: string | null;
  kind: DestinationKind;
  name: Localized;
  /** Other spellings in any language used for matching ("פריז", "Париж", "Paris"). */
  aliases: string[];
  keywords: string[];
  lat: number | null;
  lng: number | null;
}

export interface SearchSettings {
  /** Alternatives: max distance from the requested destination, km. null = no nearby alternatives. */
  maxDistanceKm: number | null;
  /** Alternatives: max shift from the vacation window, weeks. null = no date alternatives. */
  maxWeekShift: number | null;
}

/** Value of 1 unit of each currency in ILS. Used for sorting only, never shown. A missing rate sorts last. */
export type FxToIls = Partial<Record<Currency, number>>;
