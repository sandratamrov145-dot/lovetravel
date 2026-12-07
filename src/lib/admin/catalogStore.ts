// Admin operations on the catalog structure: categories, trip ↔ category links (order, pin),
// destinations, trip destinations, search thresholds, exchange rates and search suggestions.
// These are shared, non-translated settings and take effect immediately.
// Every function assumes the caller already checked requireAdmin().

import "server-only";
import { db } from "@/lib/db";
import type { Currency, DestinationKind, Localized } from "@/lib/domain/types";
import { SLUG_RE, ValidationError } from "./store";

// ───────── categories ─────────

export async function createCategory(input: { slug: string; name: Localized; parentId: string | null }) {
  if (!SLUG_RE.test(input.slug)) throw new ValidationError("slug");
  await db().begin(async (tx) => {
    const [taken] = await tx`select 1 from category where slug = ${input.slug}`;
    if (taken) throw new ValidationError("slugTaken");
    const [{ next }] = await tx<{ next: number }[]>`
      select coalesce(max(sort_order), 0) + 1 as next from category where parent_id is not distinct from ${input.parentId}`;
    await tx`insert into category (slug, name, parent_id, sort_order) values (${input.slug}, ${tx.json(input.name)}, ${input.parentId}, ${next})`;
  });
}

export async function updateCategory(id: string, input: { name: Localized; visible: boolean; parentId: string | null }) {
  if (input.parentId === id) throw new ValidationError("parent");
  // A category cannot move under one of its own sub-categories.
  if (input.parentId) {
    const [loop] = await db()`
      with recursive up as (select id, parent_id from category where id = ${input.parentId}
        union all select c.id, c.parent_id from category c join up on c.id = up.parent_id)
      select 1 from up where id = ${id}`;
    if (loop) throw new ValidationError("parent");
  }
  await db()`update category set name = ${db().json(input.name)}, visible = ${input.visible}, parent_id = ${input.parentId} where id = ${id}`;
}

/** Swap with the neighbour among siblings (same parent). */
export async function moveCategory(id: string, delta: -1 | 1) {
  await db().begin(async (tx) => {
    const [cur] = await tx<{ parent_id: string | null }[]>`select parent_id from category where id = ${id}`;
    if (!cur) return;
    const sibs = await tx<{ id: string }[]>`
      select id from category where parent_id is not distinct from ${cur.parent_id} order by sort_order, slug for update`;
    const i = sibs.findIndex((s) => s.id === id);
    const j = i + delta;
    if (j < 0 || j >= sibs.length) return;
    [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
    for (const [k, s] of sibs.entries()) await tx`update category set sort_order = ${k + 1} where id = ${s.id}`;
  });
}

export async function deleteCategory(id: string) {
  const [child] = await db()`select 1 from category where parent_id = ${id}`;
  if (child) throw new ValidationError("hasChildren");
  await db()`delete from category where id = ${id}`;
}

export async function listCategoryTrips(categoryId: string) {
  return db()<{ trip_id: string; slug: string; title: string | null; pinned: boolean; sort_order: number }[]>`
    select tc.trip_id, t.slug, coalesce(d.source->>'title', p.source->>'title') as title, tc.pinned, tc.sort_order
    from trip_category tc
    join trip t on t.id = tc.trip_id
    left join content_entity e on e.kind = 'trip' and e.ref_id = t.id
    left join release p on p.id = e.published_release_id
    left join release d on d.entity_id = e.id and d.state = 'draft'
    where tc.category_id = ${categoryId}
    order by tc.pinned desc, tc.sort_order, t.slug`;
}

export async function addTripToCategory(categoryId: string, tripId: string) {
  await db()`
    insert into trip_category (trip_id, category_id, sort_order)
    values (${tripId}, ${categoryId}, (select coalesce(max(sort_order), 0) + 1 from trip_category where category_id = ${categoryId}))
    on conflict do nothing`;
}

export async function removeTripFromCategory(categoryId: string, tripId: string) {
  await db()`delete from trip_category where category_id = ${categoryId} and trip_id = ${tripId}`;
}

export async function setTripPinned(categoryId: string, tripId: string, pinned: boolean) {
  await db()`update trip_category set pinned = ${pinned} where category_id = ${categoryId} and trip_id = ${tripId}`;
}

/** Manual order within the category, in the order shown (pinned first). */
export async function moveTripInCategory(categoryId: string, tripId: string, delta: -1 | 1) {
  await db().begin(async (tx) => {
    const rows = await tx<{ trip_id: string; pinned: boolean }[]>`
      select trip_id, pinned from trip_category where category_id = ${categoryId}
      order by pinned desc, sort_order, trip_id for update`;
    const i = rows.findIndex((r) => r.trip_id === tripId);
    const j = i + delta;
    // Pinned trips always come first, so moving only happens within the same group.
    if (i < 0 || j < 0 || j >= rows.length || rows[i].pinned !== rows[j].pinned) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    for (const [k, r] of rows.entries()) await tx`update trip_category set sort_order = ${k + 1} where category_id = ${categoryId} and trip_id = ${r.trip_id}`;
  });
}

/** Categories and destinations of one trip, replaced as a whole from the trip's tab. */
export async function setTripCatalog(tripId: string, categoryIds: string[], destinationIds: string[]) {
  await db().begin(async (tx) => {
    await tx`delete from trip_category where trip_id = ${tripId} and not (category_id = any(${categoryIds}::uuid[]))`;
    for (const c of categoryIds) {
      await tx`
        insert into trip_category (trip_id, category_id, sort_order)
        values (${tripId}, ${c}, (select coalesce(max(sort_order), 0) + 1 from trip_category where category_id = ${c}))
        on conflict do nothing`;
    }
    await tx`delete from trip_destination where trip_id = ${tripId}`;
    for (const d of destinationIds) await tx`insert into trip_destination (trip_id, destination_id) values (${tripId}, ${d})`;
  });
}

export async function getTripCatalog(tripId: string) {
  const [cats, dests] = await Promise.all([
    db()<{ category_id: string }[]>`select category_id from trip_category where trip_id = ${tripId}`,
    db()<{ destination_id: string }[]>`select destination_id from trip_destination where trip_id = ${tripId}`,
  ]);
  return { categoryIds: cats.map((c) => c.category_id), destinationIds: dests.map((d) => d.destination_id) };
}

// ───────── destinations ─────────

export interface DestinationInput {
  name: Localized;
  kind: DestinationKind;
  parentId: string | null;
  aliases: string[];
  keywords: string[];
  lat: number | null;
  lng: number | null;
}

export async function saveDestination(id: string | null, d: DestinationInput) {
  if (id && d.parentId === id) throw new ValidationError("parent");
  if ((d.lat === null) !== (d.lng === null)) throw new ValidationError("coords");
  if (id) {
    await db()`update destination set name = ${db().json(d.name)}, kind = ${d.kind}, parent_id = ${d.parentId},
      aliases = ${d.aliases}, keywords = ${d.keywords}, lat = ${d.lat}, lng = ${d.lng} where id = ${id}`;
  } else {
    await db()`insert into destination (name, kind, parent_id, aliases, keywords, lat, lng)
      values (${db().json(d.name)}, ${d.kind}, ${d.parentId}, ${d.aliases}, ${d.keywords}, ${d.lat}, ${d.lng})`;
  }
}

export async function deleteDestination(id: string) {
  const [used] = await db()`
    select 1 from trip_destination where destination_id = ${id}
    union all select 1 from destination where parent_id = ${id}
    union all select 1 from article_destination where destination_id = ${id} limit 1`;
  if (used) throw new ValidationError("inUse");
  await db().begin(async (tx) => {
    await tx`delete from display_item where ref_id = ${id} and area = 'search_destinations'`;
    await tx`delete from destination where id = ${id}`;
  });
}

// ───────── search settings, exchange rates, suggestions ─────────

export async function getSearchAdminSettings() {
  const sql = db();
  const [settings] = await sql<{ search_max_distance_km: number | null; search_max_week_shift: number | null }[]>`
    select search_max_distance_km, search_max_week_shift from site_settings limit 1`;
  const rates = await sql<{ currency: Currency; to_ils: string; rate_date: string }[]>`
    select distinct on (currency) currency, to_ils, rate_date from exchange_rate order by currency, rate_date desc`;
  const items = await sql<{ id: string; area: string; ref_id: string }[]>`
    select id, area, ref_id from display_item where area in ('search_destinations', 'search_trips') order by sort_order`;
  return {
    maxDistanceKm: settings?.search_max_distance_km ?? null,
    maxWeekShift: settings?.search_max_week_shift ?? null,
    rates,
    suggestions: {
      destinations: items.filter((i) => i.area === "search_destinations"),
      trips: items.filter((i) => i.area === "search_trips"),
    },
  };
}

export async function saveSearchThresholds(maxDistanceKm: number | null, maxWeekShift: number | null) {
  await db()`
    insert into site_settings (id, search_max_distance_km, search_max_week_shift) values (true, ${maxDistanceKm}, ${maxWeekShift})
    on conflict (id) do update set search_max_distance_km = excluded.search_max_distance_km,
      search_max_week_shift = excluded.search_max_week_shift, updated_at = now()`;
}

/** Today's rate (business time zone); history is kept, the latest date is used for sorting. */
export async function saveExchangeRate(currency: Exclude<Currency, "ILS">, toIls: number) {
  await db()`
    insert into exchange_rate (rate_date, currency, to_ils)
    values ((now() at time zone 'Asia/Jerusalem')::date, ${currency}, ${toIls})
    on conflict (rate_date, currency) do update set to_ils = excluded.to_ils`;
}

export type SuggestionArea = "search_destinations" | "search_trips";

export async function addSuggestion(area: SuggestionArea, refId: string) {
  await db().begin(async (tx) => {
    const [exists] = await tx`select 1 from display_item where area = ${area} and ref_id = ${refId}`;
    if (exists) return;
    await tx`insert into display_item (area, item_type, ref_id, sort_order)
             values (${area}, ${area === "search_trips" ? "trip" : "destination"}, ${refId},
                     (select coalesce(max(sort_order), 0) + 1 from display_item where area = ${area}))`;
  });
}

export async function removeSuggestion(id: string) {
  await db()`delete from display_item where id = ${id} and area in ('search_destinations', 'search_trips')`;
}

export async function moveSuggestion(id: string, delta: -1 | 1) {
  await db().begin(async (tx) => {
    const [cur] = await tx<{ area: string }[]>`select area from display_item where id = ${id}`;
    if (!cur) return;
    const rows = await tx<{ id: string }[]>`select id from display_item where area = ${cur.area} order by sort_order, id for update`;
    const i = rows.findIndex((r) => r.id === id);
    const j = i + delta;
    if (j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    for (const [k, r] of rows.entries()) await tx`update display_item set sort_order = ${k + 1} where id = ${r.id}`;
  });
}
