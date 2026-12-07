// Public data access. Pages call only these functions.
// With DATABASE_URL: published content from Postgres/Supabase. Without it: synthetic TEST data.

import "server-only";
import { cache } from "react";
import type { Category, Departure, Destination, FxToIls, Hotel, SearchSettings, Trip, TripCategoryLink } from "@/lib/domain/types";
import { hasDatabase } from "@/lib/db";
import * as sample from "./sample";

export interface CatalogEntry {
  trip: Trip;
  departures: Departure[];
  hotels: Hotel[];
}

/** One load per request, shared by every component that needs the catalog. */
export const loadCatalog = cache(async (): Promise<CatalogEntry[]> => {
  if (hasDatabase()) {
    const { loadPublishedCatalog } = await import("@/lib/content/store");
    return loadPublishedCatalog();
  }
  return sample.trips.map((trip) => {
    const departures = sample.departures.filter((d) => d.tripId === trip.id);
    return { trip, departures, hotels: sample.hotels };
  });
});

export async function getTripEntryBySlug(slug: string): Promise<CatalogEntry | null> {
  return (await loadCatalog()).find((e) => e.trip.slug === slug) ?? null;
}

export interface SiteStructure {
  categories: Category[];
  tripCategories: TripCategoryLink[];
  destinations: Destination[];
  searchSettings: SearchSettings;
  fxToIls: FxToIls;
  searchSuggestions: { destinationIds: string[]; tripIds: string[] };
}

/** Categories, destinations, search thresholds, exchange rates and suggestions; one load per request. */
export const loadSiteStructure = cache(async (): Promise<SiteStructure> => {
  if (hasDatabase()) {
    const { loadSiteStructure: fromDb } = await import("@/lib/content/store");
    return fromDb();
  }
  return {
    categories: sample.categories,
    tripCategories: sample.tripCategories,
    destinations: sample.destinations,
    searchSettings: sample.searchSettings,
    fxToIls: sample.fxToIls,
    searchSuggestions: sample.searchSuggestions,
  };
});

/** Visible categories in menu order. A hidden parent hides its children too. */
export function visibleCategories(all: Category[]): Category[] {
  const byId = new Map(all.map((c) => [c.id, c]));
  const shown = (c: Category): boolean => c.visible && (!c.parentId || (byId.has(c.parentId) && shown(byId.get(c.parentId)!)));
  return all.filter(shown).sort((a, b) => a.order - b.order);
}
