// Admin data for leads, waiting lists and registrations (spec "עמוד כל הפניות", "טיפול בממתינים").
// Both admins see and edit everything. Seat-changing commands live in src/lib/inventory/store.ts.

import "server-only";
import { db } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { adminTripTitle } from "@/lib/inventory/store";
import { enqueue } from "@/lib/mail/outbox";
import { renderMail, type NewDeparturePayload } from "@/lib/mail/templates";
import { siteUrl } from "@/lib/site";
import { ValidationError } from "./store";

export const LEAD_KINDS = ["contact", "waitlist", "notify_open", "notify_match", "next_departure", "manual"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];
export const LEAD_STATUSES = ["new", "in_progress", "done"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_SOURCES = ["site_form", "whatsapp", "facebook", "phone", "email", "other"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export interface LeadFilters {
  q?: string;
  tripId?: string;
  departureId?: string;
  kind?: LeadKind;
  status?: LeadStatus;
  assignee?: string; // admin id, or "none"
}

export interface LeadRow {
  id: string;
  kind: LeadKind;
  source: LeadSource;
  locale: Locale;
  full_name: string;
  phone: string;
  email: string | null;
  status: LeadStatus;
  assignee_id: string | null;
  assignee_name: string | null;
  trip_id: string | null;
  trip_title: string | null;
  departure_id: string | null;
  start_date: string | null;
  end_date: string | null;
  party_size: number | null;
  created_at: Date;
  waits_this: boolean;
  waits_next: boolean;
}

const tripTitleSql = (alias: string) => db().unsafe(`(
  select coalesce(p.source->>'title', d.source->>'title', t.slug) from trip t
  left join content_entity e on e.kind = 'trip' and e.ref_id = t.id
  left join release p on p.id = e.published_release_id
  left join release d on d.entity_id = e.id and d.state = 'draft'
  where t.id = ${alias}.trip_id)`);

/** One shared list of every lead from every source, newest first, with search and filters. */
export async function listLeads(f: LeadFilters): Promise<LeadRow[]> {
  const sql = db();
  const q = f.q?.trim();
  const digits = q?.replace(/\D/g, "") ?? "";
  return sql<LeadRow[]>`
    select l.id, l.kind, l.source, l.locale, l.full_name, l.phone, l.email, l.status, l.assignee_id,
           a.display_name as assignee_name, l.trip_id, ${tripTitleSql("l")} as trip_title,
           l.departure_id, dep.start_date, dep.end_date, l.party_size, l.created_at,
           exists (select 1 from wait_request w where w.lead_id = l.id and w.wants_this_departure and w.removed_at is null) as waits_this,
           exists (select 1 from wait_request w where w.lead_id = l.id and not w.wants_this_departure and w.removed_at is null) as waits_next
    from lead l
    left join admin a on a.id = l.assignee_id
    left join departure dep on dep.id = l.departure_id
    where true
      ${q ? sql`and (l.full_name ilike ${"%" + q + "%"} ${digits.length >= 3 ? sql`or regexp_replace(l.phone, '\\D', '', 'g') like ${"%" + digits + "%"}` : sql``})` : sql``}
      ${f.tripId ? sql`and (l.trip_id = ${f.tripId} or exists (select 1 from wait_request w where w.lead_id = l.id and w.trip_id = ${f.tripId}))` : sql``}
      ${f.departureId ? sql`and (l.departure_id = ${f.departureId} or exists (select 1 from wait_request w where w.lead_id = l.id and w.departure_id = ${f.departureId}) or exists (select 1 from registration r where r.lead_id = l.id and r.departure_id = ${f.departureId}))` : sql``}
      ${f.kind ? sql`and l.kind = ${f.kind}` : sql``}
      ${f.status ? sql`and l.status = ${f.status}` : sql``}
      ${f.assignee === "none" ? sql`and l.assignee_id is null` : f.assignee ? sql`and l.assignee_id = ${f.assignee}` : sql``}
    order by l.created_at desc
    limit 500`;
}

export async function leadCounts() {
  const [row] = await db()<{ new_count: number }[]>`select count(*) filter (where status = 'new')::int as new_count from lead`;
  return row;
}

/** Trips and their departures for filters and forms (admin titles, all departures with dates). */
export async function tripOptions() {
  const sql = db();
  const trips = await sql<{ id: string; title: string }[]>`
    select t.id, coalesce(p.source->>'title', d.source->>'title', t.slug) as title
    from trip t
    left join content_entity e on e.kind = 'trip' and e.ref_id = t.id
    left join release p on p.id = e.published_release_id
    left join release d on d.entity_id = e.id and d.state = 'draft'
    order by t.created_at`;
  const deps = await sql<{ id: string; trip_id: string; start_date: string | null; end_date: string | null; registration_state: "open" | "full" }[]>`
    select id, trip_id, start_date, end_date, registration_state from departure order by start_date nulls last`;
  return trips.map((t) => ({ ...t, departures: deps.filter((d) => d.trip_id === t.id) }));
}

export async function getLead(id: string) {
  const sql = db();
  const [lead] = await sql<(LeadRow & { message: string | null; preferred_channel: string | null; internal_note: string | null; search_snapshot: Record<string, unknown> | null })[]>`
    select l.*, a.display_name as assignee_name, ${tripTitleSql("l")} as trip_title, dep.start_date, dep.end_date,
           false as waits_this, false as waits_next
    from lead l left join admin a on a.id = l.assignee_id left join departure dep on dep.id = l.departure_id
    where l.id = ${id}`;
  if (!lead) return null;
  const waits = await sql<
    { id: string; trip_id: string; departure_id: string | null; start_date: string | null; end_date: string | null; party_size: number; wants_this_departure: boolean; joined_at: Date; removed_at: Date | null; offered_at: Date | null; offered_by_name: string | null; hold_quantity: number | null; hold_expires: Date | null }[]
  >`
    select w.id, w.trip_id, w.departure_id, d.start_date, d.end_date, w.party_size, w.wants_this_departure, w.joined_at, w.removed_at,
           w.offered_at, a.display_name as offered_by_name, h.quantity as hold_quantity, h.expires_at as hold_expires
    from wait_request w
    left join departure d on d.id = w.departure_id
    left join admin a on a.id = w.offered_by
    left join hold h on h.wait_request_id = w.id and h.status = 'active'
    where w.lead_id = ${id} order by w.joined_at`;
  const registrations = await sql<{ id: string; departure_id: string; trip_id: string; start_date: string | null; end_date: string | null; travelers: number; created_at: Date; created_by_name: string | null }[]>`
    select r.id, r.departure_id, d.trip_id, d.start_date, d.end_date, r.travelers, r.created_at, a.display_name as created_by_name
    from registration r join departure d on d.id = r.departure_id left join admin a on a.id = r.created_by
    where r.lead_id = ${id} order by r.created_at`;
  return { lead, waits, registrations };
}

export async function updateLead(id: string, input: { status: LeadStatus; assigneeId: string | null; note: string | null }) {
  const res = await db()`
    update lead set status = ${input.status}, assignee_id = ${input.assigneeId}, internal_note = ${input.note} where id = ${id}`;
  if (res.count === 0) throw new ValidationError("invalid");
}

/** A lead that arrived outside the site forms (WhatsApp, Facebook, phone…). No email alert: an admin entered it. */
export async function createManualLead(input: {
  source: Exclude<LeadSource, "site_form">;
  kind: LeadKind;
  fullName: string;
  phone: string;
  email: string | null;
  locale: Locale;
  message: string | null;
  tripId: string | null;
  departureId: string | null;
  partySize: number | null;
  waitThis: boolean;
  waitNext: boolean;
  adminId: string;
}): Promise<string> {
  return db().begin(async (tx) => {
    if (input.departureId) {
      const [d] = await tx<{ trip_id: string }[]>`select trip_id from departure where id = ${input.departureId}`;
      if (!d || d.trip_id !== input.tripId) throw new ValidationError("invalid");
    }
    if ((input.waitThis && !input.departureId) || ((input.waitThis || input.waitNext) && (!input.tripId || !input.partySize))) {
      throw new ValidationError("waitNeeds");
    }
    const [row] = await tx<{ id: string }[]>`
      insert into lead (kind, source, locale, full_name, phone, email, message, trip_id, departure_id, party_size, assignee_id)
      values (${input.kind}, ${input.source}, ${input.locale}, ${input.fullName}, ${input.phone}, ${input.email}, ${input.message},
              ${input.tripId}, ${input.departureId}, ${input.partySize}, ${input.adminId})
      returning id`;
    if (input.waitThis) {
      await tx`insert into wait_request (lead_id, departure_id, trip_id, party_size, wants_this_departure)
               values (${row.id}, ${input.departureId}, ${input.tripId}, ${input.partySize}, true)`;
    }
    if (input.waitNext) {
      await tx`insert into wait_request (lead_id, departure_id, trip_id, party_size, wants_this_departure)
               values (${row.id}, null, ${input.tripId}, ${input.partySize}, false)`;
    }
    return row.id;
  });
}

export async function listAdminsForAssign() {
  return db()<{ id: string; display_name: string }[]>`select id, display_name from admin order by display_name`;
}

// ───────── one departure: waiting list + registrations ─────────

export async function departurePeople(tripId: string, departureId: string) {
  const sql = db();
  const [dep] = await sql<{ id: string; trip_id: string; start_date: string | null; end_date: string | null; available: number | null; registration_state: "open" | "full"; show_available: boolean }[]>`
    select id, trip_id, start_date, end_date, available, registration_state, show_available from departure
    where id = ${departureId} and trip_id = ${tripId}`;
  if (!dep) return null;
  const waiting = await sql<
    { id: string; lead_id: string; full_name: string; phone: string; email: string | null; party_size: number; joined_at: Date; offered_at: Date | null; offered_by_name: string | null; hold_quantity: number | null; hold_expires: Date | null; also_next: boolean }[]
  >`
    select w.id, w.lead_id, l.full_name, l.phone, l.email, w.party_size, w.joined_at, w.offered_at, a.display_name as offered_by_name,
           h.quantity as hold_quantity, h.expires_at as hold_expires,
           exists (select 1 from wait_request n where n.lead_id = w.lead_id and not n.wants_this_departure and n.removed_at is null) as also_next
    from wait_request w
    join lead l on l.id = w.lead_id
    left join admin a on a.id = w.offered_by
    left join hold h on h.wait_request_id = w.id and h.status = 'active' and h.expires_at > now()
    where w.departure_id = ${departureId} and w.wants_this_departure and w.removed_at is null
    order by w.joined_at, w.id`;
  const registrations = await sql<{ id: string; lead_id: string; full_name: string; phone: string; travelers: number; created_at: Date; created_by_name: string | null }[]>`
    select r.id, r.lead_id, l.full_name, l.phone, r.travelers, r.created_at, a.display_name as created_by_name
    from registration r join lead l on l.id = r.lead_id left join admin a on a.id = r.created_by
    where r.departure_id = ${departureId} order by r.created_at`;
  const held = waiting.reduce((s, w) => s + (w.hold_quantity ?? 0), 0);
  return { dep, title: await adminTripTitle(sql, tripId), waiting, registrations, held };
}

// ───────── "next departure" interest and the new-departure notice ─────────

/** People who asked to hear about this trip's future dates and left an email. */
export async function interestedInTrip(tripId: string) {
  return db()<{ lead_id: string; full_name: string; email: string; locale: Locale; reason: LeadKind; joined_at: Date; notified: boolean }[]>`
    select distinct on (l.id) l.id as lead_id, l.full_name, l.email, l.locale, l.kind as reason, l.created_at as joined_at,
           exists (select 1 from outbox o where o.kind = 'new_departure' and o.dedupe_key like 'new_departure:%:' || l.id) as notified
    from lead l
    left join wait_request w on w.lead_id = l.id and not w.wants_this_departure and w.removed_at is null
    where l.email is not null and l.trip_id = ${tripId}
      and (l.kind in ('notify_open', 'next_departure') or w.id is not null)
    order by l.id, l.created_at`;
}

/** The message each language group will receive (preview before sending). */
export function newDeparturePreview(payload: NewDeparturePayload, locale: Locale) {
  return renderMail({ kind: "new_departure", payload }, locale);
}

/**
 * Queue the new-departure email for the chosen people (one per person and departure, never twice).
 * `texts` holds the trip title and dates per language, taken from the published content.
 */
export async function sendNewDepartureNotice(
  departureId: string,
  leadIds: string[],
  texts: Record<Locale, { tripTitle: string; dates: string; tripUrl: string }>,
): Promise<number> {
  if (leadIds.length === 0) throw new ValidationError("noRecipients");
  return db().begin(async (tx) => {
    const leads = await tx<{ id: string; full_name: string; email: string | null; locale: Locale }[]>`
      select id, full_name, email, locale from lead where id = any(${leadIds}::uuid[])`;
    let n = 0;
    for (const l of leads) {
      if (!l.email) continue;
      const t = texts[l.locale];
      await enqueue(tx, { kind: "new_departure", payload: { fullName: l.full_name, ...t } }, l.email, l.locale, `new_departure:${departureId}:${l.id}`);
      n++;
    }
    return n;
  });
}

export const tripUrl = (locale: Locale, slug: string, departureId: string) => `${siteUrl()}/${locale}/trips/${slug}?departure=${departureId}`;

/** Per departure of a trip: people waiting for it and travelers registered. */
export async function departureCounts(tripId: string) {
  const rows = await db()<{ id: string; waiting: number; registered: number }[]>`
    select d.id,
      (select count(*)::int from wait_request w where w.departure_id = d.id and w.wants_this_departure and w.removed_at is null) as waiting,
      (select coalesce(sum(r.travelers), 0)::int from registration r where r.departure_id = d.id) as registered
    from departure d where d.trip_id = ${tripId}`;
  return new Map(rows.map((r) => [r.id, r]));
}
