// Public data access. Pages call only these functions.
// With DATABASE_URL: published content from Postgres/Supabase. Without it: synthetic TEST data.

import "server-only";
import { cache } from "react";
import type { Departure, Hotel, Trip } from "@/lib/domain/types";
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
