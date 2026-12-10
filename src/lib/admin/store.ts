// Admin-side data operations. Every function assumes the caller already checked requireAdmin().

import "server-only";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { db } from "@/lib/db";
import { currentWorkingRelease, loadSegments, normalizeDoc, type DepartureRow, type ReleaseRow, type TripRow } from "@/lib/content/store";
import { extractSegments, hashText, TARGET_LOCALES, type DocDeparture, type TargetLocale, type TripDoc } from "@/lib/content/tripDoc";
import { planTranslation, publishProblems } from "@/lib/content/translation";
import { getTranslator, translateInBatches, type GlossaryTerm } from "@/lib/content/translator";
import type { Currency, FlightDirection, TripStatus } from "@/lib/domain/types";
import { alertIfWaiting } from "@/lib/inventory/store";

type Tx = postgres.TransactionSql;
type Json = postgres.JSONValue;
const asJson = (doc: TripDoc) => JSON.parse(JSON.stringify(doc)) as Json;

export class ConflictError extends Error {}
export class ValidationError extends Error {}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ───────── trips ─────────

export async function listAdminTrips() {
  return db()<
    (TripRow & { title: string | null; has_draft: boolean; has_published: boolean; departures: number })[]
  >`
    select t.id, t.slug, t.status,
      coalesce(d.source->>'title', p.source->>'title') as title,
      d.id is not null as has_draft,
      e.published_release_id is not null as has_published,
      (select count(*)::int from departure x where x.trip_id = t.id) as departures
    from trip t
    left join content_entity e on e.kind = 'trip' and e.ref_id = t.id
    left join release p on p.id = e.published_release_id
    left join release d on d.entity_id = e.id and d.state = 'draft'
    order by t.created_at desc`;
}

export async function createTrip(slug: string, titleRu: string, adminId: string): Promise<string> {
  if (!SLUG_RE.test(slug)) throw new ValidationError("slug");
  return db().begin(async (tx) => {
    const [exists] = await tx`select 1 from trip where slug = ${slug}`;
    if (exists) throw new ValidationError("slugTaken");
    const [trip] = await tx<{ id: string }[]>`insert into trip (slug, status) values (${slug}, 'planning') returning id`;
    const [entity] = await tx<{ id: string }[]>`insert into content_entity (kind, ref_id) values ('trip', ${trip.id}) returning id`;
    const doc = { ...normalizeDoc({}), title: titleRu };
    await tx`insert into release (entity_id, state, source, created_by) values (${entity.id}, 'draft', ${tx.json(asJson(doc))}, ${adminId})`;
    return trip.id;
  });
}

export async function getTripForEdit(tripId: string) {
  const [trip] = await db()<(TripRow & { published_release_id: string | null })[]>`
    select t.id, t.slug, t.status, e.published_release_id
    from trip t left join content_entity e on e.kind = 'trip' and e.ref_id = t.id
    where t.id = ${tripId}`;
  if (!trip) return null;
  const working = await currentWorkingRelease(tripId);
  return { trip, working };
}

/**
 * The draft release of a trip, creating it from the published release when needed.
 * Copying keeps every approved translation, so only changed segments need new work.
 */
async function ensureDraft(tx: Tx, tripId: string, adminId: string): Promise<ReleaseRow> {
  const [entity] = await tx<{ id: string; published_release_id: string | null }[]>`
    select id, published_release_id from content_entity where kind = 'trip' and ref_id = ${tripId} for update`;
  if (!entity) throw new ValidationError("trip");
  const [draft] = await tx<ReleaseRow[]>`
    select id, state, version, source from release where entity_id = ${entity.id} and state = 'draft' for update`;
  if (draft) return { ...draft, source: normalizeDoc(draft.source) };

  const [pub] = entity.published_release_id
    ? await tx<ReleaseRow[]>`select id, state, version, source from release where id = ${entity.published_release_id}`
    : [];
  const [created] = await tx<ReleaseRow[]>`
    insert into release (entity_id, state, version, source, created_by)
    values (${entity.id}, 'draft', ${(pub?.version ?? 0) + 1}, ${tx.json(asJson(normalizeDoc(pub?.source)))}, ${adminId})
    returning id, state, version, source`;
  if (pub) {
    await tx`
      insert into translation_segment (release_id, segment_key, locale, source_hash, text, machine_text, manually_edited, approved)
      select ${created.id}, segment_key, locale, source_hash, text, machine_text, manually_edited, approved
      from translation_segment where release_id = ${pub.id}`;
  }
  return { ...created, source: normalizeDoc(created.source) };
}

async function writeDraftSource(tx: Tx, draft: ReleaseRow, doc: TripDoc) {
  await tx`update release set source = ${tx.json(asJson(doc))}, version = version + 1 where id = ${draft.id}`;
}

/** Save the trip's shared content (everything except per-departure overrides). */
export async function saveTripContent(
  tripId: string,
  input: { slug: string; status: TripStatus; doc: Omit<TripDoc, "departures"> },
  adminId: string,
) {
  if (!SLUG_RE.test(input.slug)) throw new ValidationError("slug");
  await db().begin(async (tx) => {
    const [clash] = await tx`select 1 from trip where slug = ${input.slug} and id <> ${tripId}`;
    if (clash) throw new ValidationError("slugTaken");
    // The URL must keep working for shared links, so slug changes are only allowed before the first publish.
    const [cur] = await tx<{ slug: string; published: boolean }[]>`
      select t.slug, e.published_release_id is not null as published
      from trip t join content_entity e on e.kind = 'trip' and e.ref_id = t.id where t.id = ${tripId}`;
    if (cur.published && cur.slug !== input.slug) throw new ValidationError("slugLocked");
    await tx`update trip set slug = ${input.slug}, status = ${input.status}, walking_level = ${input.doc.walkingLevel},
             flights_included = ${input.doc.flightsIncluded}, updated_at = now() where id = ${tripId}`;
    const draft = await ensureDraft(tx, tripId, adminId);
    await writeDraftSource(tx, draft, { ...input.doc, departures: draft.source.departures });
  });
}

/** Save the textual/structural overrides of one departure into the draft. */
export async function saveDepartureContent(tripId: string, depId: string, content: DocDeparture, adminId: string) {
  await db().begin(async (tx) => {
    const draft = await ensureDraft(tx, tripId, adminId);
    const departures = { ...draft.source.departures, [depId]: content };
    await writeDraftSource(tx, draft, { ...draft.source, departures });
  });
}

// ───────── departures (operational data: live immediately) ─────────

export async function listDepartures(tripId: string) {
  return db()<DepartureRow[]>`
    select id, trip_id, published, start_date, end_date, registration_state, currency, price_single, price_couple,
           show_price_single, show_price_couple, available, show_available, version
    from departure where trip_id = ${tripId} order by start_date nulls first, created_at`;
}

export async function getDeparture(tripId: string, depId: string) {
  const sql = db();
  const [dep] = await sql<DepartureRow[]>`
    select id, trip_id, published, start_date, end_date, registration_state, currency, price_single, price_couple,
           show_price_single, show_price_couple, available, show_available, version
    from departure where id = ${depId} and trip_id = ${tripId}`;
  if (!dep) return null;
  const flights = await sql<FlightInput[]>`
    select direction, airline, flight_number as "flightNumber", from_airport as "fromAirport", to_airport as "toAirport",
           depart_local as "departLocal", depart_tz as "departTz", arrive_local as "arriveLocal", arrive_tz as "arriveTz"
    from flight_segment where departure_id = ${depId} order by direction, sort_order`;
  return { dep, flights };
}

export async function createDeparture(tripId: string): Promise<string> {
  const [row] = await db()<{ id: string }[]>`insert into departure (trip_id, published) values (${tripId}, false) returning id`;
  return row.id;
}

export interface FlightInput {
  direction: FlightDirection;
  airline: string | null;
  flightNumber: string | null;
  fromAirport: string;
  toAirport: string;
  departLocal: string | null;
  departTz: string;
  arriveLocal: string | null;
  arriveTz: string;
}

export interface DepartureInput {
  expectedVersion: number;
  published: boolean;
  startDate: string | null;
  endDate: string | null;
  currency: Currency;
  priceSingle: number | null;
  priceCouple: number | null;
  showPriceSingle: boolean;
  showPriceCouple: boolean;
  available: number | null;
  showAvailable: boolean;
  flights: FlightInput[];
}

export async function saveDeparture(tripId: string, depId: string, input: DepartureInput, adminId: string) {
  if (input.startDate && input.endDate && input.endDate < input.startDate) throw new ValidationError("invalidDates");
  if (input.published && (!input.startDate || !input.endDate)) throw new ValidationError("needDates");
  await db().begin(async (tx) => {
    const [cur] = await tx<
      { id: string; trip_id: string; version: number; available: number | null; registration_state: "open" | "full"; start_date: string | null; end_date: string | null }[]
    >`
      select id, trip_id, version, available, registration_state, start_date, end_date
      from departure where id = ${depId} and trip_id = ${tripId} for update`;
    if (!cur) throw new ValidationError("departure");
    if (cur.version !== input.expectedVersion) throw new ConflictError();
    await tx`
      update departure set published = ${input.published}, start_date = ${input.startDate}, end_date = ${input.endDate},
        currency = ${input.currency}, price_single = ${input.priceSingle}, price_couple = ${input.priceCouple},
        show_price_single = ${input.showPriceSingle}, show_price_couple = ${input.showPriceCouple},
        available = ${input.available}, show_available = ${input.showAvailable}, version = version + 1
      where id = ${depId}`;
    // A manual seat correction is logged; it never creates a registration (spec "תיקון יתרה ידני").
    // Freed seats on a full departure stay closed and alert the admins when someone waits for it.
    if (input.available !== cur.available && input.available !== null) {
      const delta = input.available - (cur.available ?? 0);
      const [change] = await tx<{ id: string }[]>`
        insert into inventory_change (departure_id, request_id, action, delta, admin_id)
        values (${depId}, ${randomUUID()}, 'adjust', ${delta}, ${adminId}) returning id`;
      await alertIfWaiting(tx, cur, delta, change.id);
    }
    await tx`delete from flight_segment where departure_id = ${depId}`;
    const order: Record<FlightDirection, number> = { outbound: 0, return: 0 };
    for (const f of input.flights) {
      order[f.direction] += 1;
      await tx`
        insert into flight_segment (departure_id, direction, sort_order, airline, flight_number, from_airport, to_airport,
          depart_local, depart_tz, arrive_local, arrive_tz)
        values (${depId}, ${f.direction}, ${order[f.direction]}, ${f.airline}, ${f.flightNumber}, ${f.fromAirport}, ${f.toAirport},
          ${f.departLocal}, ${f.departTz}, ${f.arriveLocal}, ${f.arriveTz})`;
    }
  });
}

/** Mark full, or reopen to the public after the waiting list was handled. */
export async function setRegistrationState(tripId: string, depId: string, state: "open" | "full", adminId: string) {
  await db().begin(async (tx) => {
    const [cur] = await tx<{ available: number | null }[]>`
      select available from departure where id = ${depId} and trip_id = ${tripId} for update`;
    if (!cur) throw new ValidationError("departure");
    // Reopening with 0 seats would be undone by the auto-full rule anyway.
    if (state === "open" && cur.available === 0) throw new ValidationError("reopenZero");
    await tx`update departure set registration_state = ${state}, version = version + 1 where id = ${depId}`;
    await tx`insert into inventory_change (departure_id, request_id, action, delta, admin_id)
             values (${depId}, ${randomUUID()}, ${state === "open" ? "reopen" : "close"}, 0, ${adminId})`;
  });
}

/**
 * "Duplicate departure" (spec "עבודה בממשק הניהול", ADMIN-01): a new draft departure on the same trip.
 * Copied: hotels (stay overrides), prices, currency, price flags, baggage, flight routes.
 * Left empty: departure/return dates, flight dates and times, seat count.
 * Leads and waiting-list entries stay with the original.
 */
export async function duplicateDeparture(tripId: string, depId: string, adminId: string): Promise<string> {
  return db().begin(async (tx) => {
    const [src] = await tx<DepartureRow[]>`select * from departure where id = ${depId} and trip_id = ${tripId}`;
    if (!src) throw new ValidationError("departure");
    const [copy] = await tx<{ id: string }[]>`
      insert into departure (trip_id, published, currency, price_single, price_couple, show_price_single, show_price_couple, show_available)
      values (${tripId}, false, ${src.currency}, ${src.price_single}, ${src.price_couple}, ${src.show_price_single},
              ${src.show_price_couple}, ${src.show_available})
      returning id`;
    await tx`
      insert into flight_segment (departure_id, direction, sort_order, airline, flight_number, from_airport, to_airport, depart_tz, arrive_tz)
      select ${copy.id}, direction, sort_order, airline, flight_number, from_airport, to_airport, depart_tz, arrive_tz
      from flight_segment where departure_id = ${depId}`;

    const draft = await ensureDraft(tx, tripId, adminId);
    const original = draft.source.departures[depId] ?? {};
    const content: DocDeparture = { baggage: original.baggage, stayOverrides: original.stayOverrides };
    await writeDraftSource(tx, draft, { ...draft.source, departures: { ...draft.source.departures, [copy.id]: content } });

    // Reuse existing translations of the copied texts so they need no new translation work.
    await tx`
      insert into translation_segment (release_id, segment_key, locale, source_hash, text, machine_text, manually_edited, approved)
      select release_id, replace(segment_key, ${`dep.${depId}.`}, ${`dep.${copy.id}.`}), locale, source_hash, text, machine_text,
             manually_edited, approved
      from translation_segment
      where release_id = ${draft.id}
        and (segment_key like ${`dep.${depId}.baggage.%`} or segment_key like ${`dep.${depId}.stay.%`})
      on conflict do nothing`;
    return copy.id;
  });
}

// ───────── translation & publishing ─────────

export async function loadGlossary(): Promise<(GlossaryTerm & { id: string; note: string | null })[]> {
  return db()<(GlossaryTerm & { id: string; note: string | null })[]>`select id, en, ru, he, note from glossary_term order by ru`;
}

/** Translate only missing/changed segments of the draft. Results made from an outdated source are discarded. */
export async function translateDraft(tripId: string, adminId: string) {
  const sql = db();
  const draft = await sql.begin((tx) => ensureDraft(tx, tripId, adminId));
  const plan = planTranslation(draft.source, await loadSegments(draft.id));
  const configured = getTranslator();
  if (!configured) return { translated: 0, failed: 0, provider: null };
  const { translator, provider, batchSize } = configured;
  const glossary = await loadGlossary();
  let translated = 0;
  const failed: string[] = [];

  for (const locale of TARGET_LOCALES) {
    if (plan[locale].length === 0) continue;
    const { result, failed: f } = await translateInBatches(translator, plan[locale], locale, glossary, batchSize);
    failed.push(...f);
    await sql.begin(async (tx) => {
      const [fresh] = await tx<{ source: TripDoc }[]>`select source from release where id = ${draft.id} for update`;
      const currentHashes = new Map(extractSegments(normalizeDoc(fresh.source)).map((s) => [s.key, hashText(s.ru)]));
      for (const item of plan[locale]) {
        const text = result[item.key];
        if (text === undefined || currentHashes.get(item.key) !== item.hash) continue; // source changed meanwhile
        await tx`
          insert into translation_segment (release_id, segment_key, locale, source_hash, text, machine_text, manually_edited, approved)
          values (${draft.id}, ${item.key}, ${locale}, ${item.hash}, ${text}, ${text}, false, false)
          on conflict (release_id, segment_key, locale) do update
            set source_hash = excluded.source_hash, text = excluded.text, machine_text = excluded.machine_text,
                manually_edited = false, approved = false`;
        translated += 1;
      }
    });
  }
  return { translated, failed: failed.length, provider };
}

/** A manual edit counts as a translation of the current source; it must still be approved. */
export async function saveSegmentText(tripId: string, locale: TargetLocale, key: string, text: string, adminId: string) {
  await db().begin(async (tx) => {
    const draft = await ensureDraft(tx, tripId, adminId);
    const seg = extractSegments(draft.source).find((s) => s.key === key);
    if (!seg) throw new ValidationError("segment");
    await tx`
      insert into translation_segment (release_id, segment_key, locale, source_hash, text, manually_edited, approved)
      values (${draft.id}, ${key}, ${locale}, ${hashText(seg.ru)}, ${text}, true, false)
      on conflict (release_id, segment_key, locale) do update
        set source_hash = excluded.source_hash, text = excluded.text, manually_edited = true, approved = false`;
  });
}

/** Approve every up-to-date, non-empty segment of one language in the draft. */
export async function approveLocale(tripId: string, locale: TargetLocale, adminId: string) {
  await db().begin(async (tx) => {
    const draft = await ensureDraft(tx, tripId, adminId);
    for (const seg of extractSegments(draft.source)) {
      await tx`update translation_segment set approved = true
               where release_id = ${draft.id} and locale = ${locale} and segment_key = ${seg.key}
                 and source_hash = ${hashText(seg.ru)} and btrim(text) <> ''`;
    }
  });
}

/**
 * Publish the draft in all three languages at once (one pointer switch).
 * Fails without changing anything if the draft changed since the admin reviewed it,
 * or if any language is incomplete. The previous version keeps serving until then.
 */
export async function publishDraft(tripId: string, expectedVersion: number) {
  return db().begin(async (tx) => {
    const [entity] = await tx<{ id: string; published_release_id: string | null }[]>`
      select id, published_release_id from content_entity where kind = 'trip' and ref_id = ${tripId} for update`;
    const [draft] = await tx<ReleaseRow[]>`
      select id, state, version, source from release where entity_id = ${entity.id} and state = 'draft' for update`;
    if (!draft) throw new ValidationError("noDraft");
    if (draft.version !== expectedVersion) throw new ConflictError();
    const doc = normalizeDoc(draft.source);
    if (!doc.title.trim() || !doc.summary.trim() || !doc.heroImageUrl.trim()) throw new ValidationError("required");
    const segRows = await tx<{ segment_key: string; locale: TargetLocale; source_hash: string; text: string; manually_edited: boolean; approved: boolean }[]>`
      select segment_key, locale, source_hash, text, manually_edited, approved from translation_segment where release_id = ${draft.id}`;
    const problems = publishProblems(
      doc,
      segRows.map((r) => ({ key: r.segment_key, locale: r.locale, sourceHash: r.source_hash, text: r.text, manuallyEdited: r.manually_edited, approved: r.approved })),
    );
    if (problems.length) return { ok: false as const, problems };
    if (entity.published_release_id) {
      await tx`update release set state = 'superseded' where id = ${entity.published_release_id}`;
    }
    await tx`update release set state = 'published', published_at = now() where id = ${draft.id}`;
    await tx`update content_entity set published_release_id = ${draft.id} where id = ${entity.id}`;
    return { ok: true as const };
  });
}

// ───────── glossary & hotels ─────────

export async function addGlossaryTerm(t: GlossaryTerm) {
  await db()`insert into glossary_term (ru, he, en) values (${t.ru}, ${t.he}, ${t.en})`;
}

export async function deleteGlossaryTerm(id: string) {
  // The brand entry is protected.
  await db()`delete from glossary_term where id = ${id} and en <> 'Love Travel'`;
}

export async function listHotelOptions() {
  return db()<{ id: string; name: string }[]>`select id, name from hotel order by name`;
}

export async function createHotel(name: string) {
  await db()`insert into hotel (name) values (${name})`;
}

export async function setAdminLocale(adminId: string, locale: "he" | "ru") {
  await db()`update admin set ui_locale = ${locale} where id = ${adminId}`;
}

export async function listAdmins() {
  return db()<{ id: string; display_name: string }[]>`select id, display_name from admin order by display_name`;
}

// ───────── review ─────────

/** Everything the translation screen needs: the working release, its segments and the published source for comparison. */
export async function getTranslationReview(tripId: string) {
  const working = await currentWorkingRelease(tripId);
  if (!working) return null;
  const [pub] = await db()<{ source: TripDoc }[]>`
    select r.source from content_entity e join release r on r.id = e.published_release_id
    where e.kind = 'trip' and e.ref_id = ${tripId}`;
  return {
    working,
    isDraft: working.state === "draft",
    segments: await loadSegments(working.id),
    publishedDoc: pub ? normalizeDoc(pub.source) : null,
  };
}
