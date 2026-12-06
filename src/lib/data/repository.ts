// Data access. Pages call only these async functions, so swapping the in-memory
// test data for Supabase later does not touch any page or component.
// TODO(step 2): read from Supabase (published release only).

import type { Departure, Hotel, Trip } from "@/lib/domain/types";
import * as sample from "./sample";

export async function listTrips(): Promise<Trip[]> {
  return sample.trips;
}

export async function getTripBySlug(slug: string): Promise<Trip | null> {
  return sample.trips.find((t) => t.slug === slug) ?? null;
}

export async function listDepartures(tripId: string): Promise<Departure[]> {
  return sample.departures.filter((d) => d.tripId === tripId);
}

export async function listHotels(ids: string[]): Promise<Hotel[]> {
  const wanted = new Set(ids);
  return sample.hotels.filter((h) => wanted.has(h.id));
}

/** All hotels a trip may need, including ones used only in departure overrides. */
export async function hotelsForTrip(trip: Trip, departures: Departure[]): Promise<Hotel[]> {
  const ids = [
    ...trip.stays.map((s) => s.hotelId),
    ...departures.flatMap((d) => d.stayOverrides.map((o) => o.hotelId).filter((x): x is string => !!x)),
  ];
  return listHotels(ids);
}
