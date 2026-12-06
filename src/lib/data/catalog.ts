import { hotelsForTrip, listDepartures, listTrips } from "./repository";

/** Everything a catalog grid needs, loaded once per request. */
export async function loadCatalog() {
  const trips = await listTrips();
  return Promise.all(
    trips.map(async (trip) => {
      const departures = await listDepartures(trip.id);
      const hotels = await hotelsForTrip(trip, departures);
      return { trip, departures, hotels };
    }),
  );
}
