// Reading trip content from Postgres: the published release (public site) or the
// working draft (admin preview). Server-side only.

import "server-only";
import { db } from "@/lib/db";
import type {
  Category,
  Currency,
  Departure,
  Destination,
  DestinationKind,
  FlightSegment,
  FxToIls,
  Hotel,
  Localized,
  RegistrationState,
  SearchSettings,
  TripCategoryLink,
  TripStatus,
} from "@/lib/domain/types";
import { buildTrip, emptyTripDoc, type TripDoc } from "./tripDoc";
import { textsForBuild, type StoredSegment } from "./translation";
import type { TargetLocale } from "./tripDoc";

export interface TripRow {
  id: string;
  slug: string;
  status: TripStatus;
}

export interface ReleaseRow {
  id: string;
  state: string;
  version: number;
  source: TripDoc;
}

export interface DepartureRow {
  id: string;
  trip_id: string;
  published: boolean;
  start_date: string | null;
  end_date: string | null;
  registration_state: RegistrationState;
  currency: Currency;
  price_single: number | null;
  price_couple: number | null;
  show_price_single: boolean;
  show_price_couple: boolean;
  available: number | null;
  show_available: boolean;
  version: number;
}

interface FlightRow {
  id: string;
  departure_id: string;
  direction: "outbound" | "return";
  sort_order: number;
  airline: string | null;
  flight_number: string | null;
  from_airport: string;
  to_airport: string;
  depart_local: string | null;
  depart_tz: string;
  arrive_local: string | null;
  arrive_tz: string;
}

/** A release document merged over defaults, so older documents gain new fields safely. */
export const normalizeDoc = (source: Partial<TripDoc> | null | undefined): TripDoc => ({
  ...emptyTripDoc(),
  ...(source ?? {}),
});

export async function loadSegments(releaseId: string): Promise<StoredSegment[]> {
  const rows = await db()<
    { segment_key: string; locale: TargetLocale; source_hash: string; text: string; manually_edited: boolean; approved: boolean }[]
  >`
    select segment_key, locale, source_hash, text, manually_edited, approved
    from translation_segment where release_id = ${releaseId} and locale in ('he', 'en')`;
  return rows.map((r) => ({
    key: r.segment_key,
    locale: r.locale,
    sourceHash: r.source_hash,
    text: r.text,
    manuallyEdited: r.manually_edited,
    approved: r.approved,
  }));
}

export async function loadHotels(): Promise<Hotel[]> {
  const rows = await db()<
    {
      id: string;
      name: string;
      evelina_note: Localized | null;
      rating_provider: "google" | "tripadvisor" | "booking" | null;
      rating_score: string | null;
      rating_scale: string | null;
      rating_reviews_url: string | null;
    }[]
  >`select id, name, evelina_note, rating_provider, rating_score, rating_scale, rating_reviews_url from hotel order by name`;
  return rows.map((h) => ({
    id: h.id,
    name: h.name,
    imageUrl: null,
    evelinaNote: h.evelina_note,
    rating:
      h.rating_provider && h.rating_score !== null && h.rating_scale !== null
        ? { source: h.rating_provider, score: Number(h.rating_score), scale: Number(h.rating_scale), reviewsUrl: h.rating_reviews_url }
        : null,
  }));
}

async function loadDepartureRows(tripIds: string[]) {
  if (tripIds.length === 0) return { deps: [] as DepartureRow[], flights: [] as FlightRow[] };
  const sql = db();
  const deps = await sql<DepartureRow[]>`
    select id, trip_id, published, start_date, end_date, registration_state, currency, price_single, price_couple,
           show_price_single, show_price_couple, available, show_available, version
    from departure where trip_id in ${sql(tripIds)} order by start_date nulls last`;
  const depIds = deps.map((d) => d.id);
  const flights = depIds.length
    ? await sql<FlightRow[]>`select * from flight_segment where departure_id in ${sql(depIds)} order by sort_order`
    : [];
  return { deps, flights };
}

/** Merge operational departure data (table) with its textual content (release document). */
function toDomainDepartures(
  rows: DepartureRow[],
  flights: FlightRow[],
  content: ReturnType<typeof buildTrip>["departureContent"],
  { includeUnpublished }: { includeUnpublished: boolean },
): Departure[] {
  return rows
    .filter((d) => (includeUnpublished || d.published) && d.start_date && d.end_date)
    .map((d) => {
      const c = content[d.id];
      return {
        id: d.id,
        tripId: d.trip_id,
        published: d.published,
        startDate: d.start_date!,
        endDate: d.end_date!,
        registrationState: d.registration_state,
        currency: d.currency,
        priceSingle: d.price_single,
        priceCouple: d.price_couple,
        showPriceSingle: d.show_price_single,
        showPriceCouple: d.show_price_couple,
        available: d.available,
        showAvailable: d.show_available,
        note: c?.note ?? null,
        dayOverrides: c?.dayOverrides ?? [],
        stayOverrides: c?.stayOverrides ?? [],
        baggage: c?.baggage ?? {},
        flights: flights
          .filter((f) => f.departure_id === d.id)
          .map(
            (f): FlightSegment => ({
              id: f.id,
              direction: f.direction,
              order: f.sort_order,
              airline: f.airline,
              flightNumber: f.flight_number,
              fromAirport: f.from_airport,
              toAirport: f.to_airport,
              departLocal: f.depart_local,
              departTz: f.depart_tz,
              arriveLocal: f.arrive_local,
              arriveTz: f.arrive_tz,
            }),
          ),
      };
    });
}

/** All trips with a published release, ready for the public site. */
export async function loadPublishedCatalog() {
  const sql = db();
  const rows = await sql<(TripRow & { release_id: string; source: TripDoc })[]>`
    select t.id, t.slug, t.status, r.id as release_id, r.source
    from trip t
    join content_entity e on e.kind = 'trip' and e.ref_id = t.id
    join release r on r.id = e.published_release_id
    order by t.created_at`;
  const { deps, flights } = await loadDepartureRows(rows.map((r) => r.id));
  const hotels = await loadHotels();
  const destOf = await loadTripDestinations(rows.map((r) => r.id));
  return Promise.all(
    rows.map(async (row) => {
      const doc = normalizeDoc(row.source);
      const texts = textsForBuild(doc, await loadSegments(row.release_id), { includeDrafts: false });
      const { trip, departureContent } = buildTrip({ ...row, destinationIds: destOf.get(row.id) ?? [] }, doc, texts);
      const departures = toDomainDepartures(
        deps.filter((d) => d.trip_id === row.id),
        flights,
        departureContent,
        { includeUnpublished: false },
      );
      return { trip, departures, hotels };
    }),
  );
}

/** The trip as the admins are editing it (draft if one exists), including unpublished departures. */
export async function loadTripForPreview(tripId: string) {
  const sql = db();
  const [row] = await sql<TripRow[]>`select id, slug, status from trip where id = ${tripId}`;
  if (!row) return null;
  const release = await currentWorkingRelease(tripId);
  const doc = normalizeDoc(release?.source);
  const texts = release ? textsForBuild(doc, await loadSegments(release.id), { includeDrafts: true }) : {};
  const destOf = await loadTripDestinations([tripId]);
  const { trip, departureContent } = buildTrip({ ...row, destinationIds: destOf.get(tripId) ?? [] }, doc, texts);
  const { deps, flights } = await loadDepartureRows([tripId]);
  const departures = toDomainDepartures(deps, flights, departureContent, { includeUnpublished: true });
  return { trip, departures, hotels: await loadHotels() };
}

/** Draft release if one exists, otherwise the published one. */
export async function currentWorkingRelease(tripId: string): Promise<ReleaseRow | null> {
  const [r] = await db()<ReleaseRow[]>`
    select r.id, r.state, r.version, r.source
    from content_entity e
    join release r on r.entity_id = e.id
    where e.kind = 'trip' and e.ref_id = ${tripId} and (r.state = 'draft' or r.id = e.published_release_id)
    order by (r.state = 'draft') desc, r.created_at desc
    limit 1`;
  return r ? { ...r, source: normalizeDoc(r.source) } : null;
}

async function loadTripDestinations(tripIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!tripIds.length) return out;
  const rows = await db()<{ trip_id: string; destination_id: string }[]>`
    select trip_id, destination_id from trip_destination where trip_id in ${db()(tripIds)}`;
  for (const r of rows) out.set(r.trip_id, [...(out.get(r.trip_id) ?? []), r.destination_id]);
  return out;
}

/** Categories, trip links, destinations, search thresholds, latest exchange rates and search suggestions. */
export async function loadSiteStructure() {
  const sql = db();
  const [cats, links, dests, settings, fx, items] = await Promise.all([
    sql<{ id: string; slug: string; parent_id: string | null; name: Localized; sort_order: number; visible: boolean }[]>`
      select id, slug, parent_id, name, sort_order, visible from category order by sort_order, slug`,
    sql<{ trip_id: string; category_id: string; sort_order: number; pinned: boolean }[]>`
      select trip_id, category_id, sort_order, pinned from trip_category`,
    sql<{ id: string; parent_id: string | null; kind: DestinationKind; name: Localized; aliases: string[]; keywords: string[]; lat: number | null; lng: number | null }[]>`
      select id, parent_id, kind, name, aliases, keywords, lat, lng from destination`,
    sql<{ search_max_distance_km: number | null; search_max_week_shift: number | null }[]>`
      select search_max_distance_km, search_max_week_shift from site_settings limit 1`,
    sql<{ currency: Currency; to_ils: string }[]>`
      select distinct on (currency) currency, to_ils from exchange_rate order by currency, rate_date desc`,
    sql<{ area: string; ref_id: string }[]>`
      select area, ref_id from display_item where area in ('search_destinations', 'search_trips') and visible order by sort_order`,
  ]);
  const categories: Category[] = cats.map((c) => ({ id: c.id, slug: c.slug, parentId: c.parent_id, name: c.name, order: c.sort_order, visible: c.visible }));
  const tripCategories: TripCategoryLink[] = links.map((l) => ({ tripId: l.trip_id, categoryId: l.category_id, order: l.sort_order, pinned: l.pinned }));
  const destinations: Destination[] = dests.map((d) => ({ id: d.id, parentId: d.parent_id, kind: d.kind, name: d.name, aliases: d.aliases, keywords: d.keywords, lat: d.lat, lng: d.lng }));
  const fxToIls: FxToIls = { ILS: 1, ...Object.fromEntries(fx.map((r) => [r.currency, Number(r.to_ils)])) };
  return {
    categories,
    tripCategories,
    destinations,
    searchSettings: { maxDistanceKm: settings[0]?.search_max_distance_km ?? null, maxWeekShift: settings[0]?.search_max_week_shift ?? null } satisfies SearchSettings,
    fxToIls,
    searchSuggestions: {
      destinationIds: items.filter((i) => i.area === "search_destinations").map((i) => i.ref_id),
      tripIds: items.filter((i) => i.area === "search_trips").map((i) => i.ref_id),
    },
  };
}
