// Inventory commands (spec §5). Each command:
//   1. locks the departure row (two admins on the last seat: one wins, the other sees the new state),
//   2. returns early when its request_id was already applied (double submit / retry = no second change),
//   3. expires due holds against server time first, even if the background job has not run,
//   4. applies the change planned by src/lib/domain/inventory.ts, logs it in inventory_change, and
//   5. queues one admin alert when seats are freed on a full departure that has people waiting for it.
// Registration, inventory and the alert job are written in one transaction.

import "server-only";
import type postgres from "postgres";
import { db } from "@/lib/db";
import {
  applyDelta,
  planAdjust,
  planChangeRegistration,
  planHold,
  planRegister,
  planRelease,
  shouldAlertWaitlist,
  type InventoryError,
  type Plan,
} from "@/lib/domain/inventory";
import { adminRecipients, enqueue } from "@/lib/mail/outbox";
import { siteUrl } from "@/lib/site";

type Tx = postgres.TransactionSql;

export class InventoryCommandError extends Error {
  constructor(public code: InventoryError | "notFound" | "alreadyHeld") {
    super(code);
  }
}

interface LockedDeparture {
  id: string;
  trip_id: string;
  available: number | null;
  registration_state: "open" | "full";
  start_date: string | null;
  end_date: string | null;
}

export interface CommandResult {
  repeated: boolean; // the same request_id was already applied; nothing changed
  available: number | null;
  registrationState: "open" | "full";
}

const unwrap = (p: Plan): number => {
  if (!p.ok) throw new InventoryCommandError(p.error);
  return p.delta;
};

async function lockDeparture(tx: Tx, departureId: string): Promise<LockedDeparture> {
  const [dep] = await tx<LockedDeparture[]>`
    select id, trip_id, available, registration_state, start_date, end_date
    from departure where id = ${departureId} for update`;
  if (!dep) throw new InventoryCommandError("notFound");
  return dep;
}

async function alreadyApplied(tx: Tx, requestId: string) {
  const [row] = await tx`select 1 from inventory_change where request_id = ${requestId}`;
  return !!row;
}

/** Write the new balance (the DB trigger marks 0 as full) and log the change. Returns the change id. */
async function record(
  tx: Tx,
  dep: LockedDeparture,
  change: { requestId: string; action: string; delta: number; adminId: string | null; registrationId?: string; holdId?: string },
  newAvailable: number | null = applyDelta(dep.available, change.delta),
): Promise<string> {
  if (newAvailable !== dep.available) {
    const [row] = await tx<{ available: number | null; registration_state: "open" | "full" }[]>`
      update departure set available = ${newAvailable}, version = version + 1 where id = ${dep.id}
      returning available, registration_state`;
    dep.available = row.available;
    // state before the change decides the alert; keep it, then update
    const before = dep.registration_state;
    dep.registration_state = row.registration_state;
    const [c] = await tx<{ id: string }[]>`
      insert into inventory_change (departure_id, request_id, action, delta, registration_id, hold_id, admin_id)
      values (${dep.id}, ${change.requestId}, ${change.action}, ${change.delta}, ${change.registrationId ?? null},
              ${change.holdId ?? null}, ${change.adminId})
      returning id`;
    await alertIfWaiting(tx, { ...dep, registration_state: before }, change.delta, c.id);
    return c.id;
  }
  const [c] = await tx<{ id: string }[]>`
    insert into inventory_change (departure_id, request_id, action, delta, registration_id, hold_id, admin_id)
    values (${dep.id}, ${change.requestId}, ${change.action}, ${change.delta}, ${change.registrationId ?? null},
            ${change.holdId ?? null}, ${change.adminId})
    returning id`;
  return c.id;
}

/** Title for admin messages: the Russian source of the published (else draft) release. */
export async function adminTripTitle(tx: postgres.Sql | Tx, tripId: string): Promise<string> {
  const [row] = await tx<{ title: string | null; slug: string }[]>`
    select coalesce(p.source->>'title', d.source->>'title') as title, t.slug
    from trip t
    left join content_entity e on e.kind = 'trip' and e.ref_id = t.id
    left join release p on p.id = e.published_release_id
    left join release d on d.entity_id = e.id and d.state = 'draft'
    where t.id = ${tripId}`;
  return row?.title || row?.slug || "";
}

export const waitlistPath = (tripId: string, departureId: string) => `/admin/trips/${tripId}/departures/${departureId}/waitlist`;

/**
 * One alert per event to the admin list when seats were freed on a departure closed to the public
 * and someone asked for a place on this very departure (spec "טיפול בממתינים כשמתפנים מקומות").
 * Used by cancellations, released/expired holds and manual increases alike.
 */
export async function alertIfWaiting(tx: Tx, dep: LockedDeparture, delta: number, changeId: string) {
  if (dep.registration_state !== "full" || delta <= 0) return;
  const [{ waiters }] = await tx<{ waiters: number }[]>`
    select count(*)::int as waiters from wait_request
    where departure_id = ${dep.id} and wants_this_departure and removed_at is null`;
  if (!shouldAlertWaitlist(dep.registration_state, delta, waiters)) return;
  const payload = {
    tripTitle: await adminTripTitle(tx, dep.trip_id),
    dates: `${dep.start_date ?? "?"} – ${dep.end_date ?? "?"}`,
    freed: delta,
    waiters,
    adminUrl: siteUrl() + waitlistPath(dep.trip_id, dep.id),
  };
  for (const r of await adminRecipients(tx)) {
    await enqueue(tx, { kind: "seats_freed", payload }, r.email, r.locale, `seats_freed:${changeId}:${r.email.toLowerCase()}`);
  }
}

/** Release every hold of this departure whose time is up (server time). Each hold is released once. */
async function expireDueHolds(tx: Tx, dep: LockedDeparture) {
  const due = await tx<{ id: string; quantity: number }[]>`
    select id, quantity from hold
    where departure_id = ${dep.id} and status = 'active' and expires_at <= now()
    order by expires_at`;
  for (const h of due) {
    await tx`update hold set status = 'expired' where id = ${h.id}`;
    await record(tx, dep, { requestId: `expire:${h.id}`, action: "expire", delta: unwrap(planRelease(h.quantity)), adminId: null, holdId: h.id });
  }
}

async function run(
  departureId: string,
  requestId: string,
  body: (tx: Tx, dep: LockedDeparture) => Promise<void>,
): Promise<CommandResult> {
  return db().begin(async (tx) => {
    const dep = await lockDeparture(tx, departureId);
    if (await alreadyApplied(tx, requestId)) {
      return { repeated: true, available: dep.available, registrationState: dep.registration_state };
    }
    await expireDueHolds(tx, dep);
    await body(tx, dep);
    return { repeated: false, available: dep.available, registrationState: dep.registration_state };
  });
}

// ───────── commands ─────────

interface ActiveWait {
  id: string;
  lead_id: string;
  departure_id: string;
  party_size: number;
}

async function activeWaitRequest(tx: Tx | postgres.Sql, waitRequestId: string): Promise<ActiveWait> {
  const [w] = await tx<ActiveWait[]>`
    select id, lead_id, departure_id, party_size from wait_request
    where id = ${waitRequestId} and removed_at is null and departure_id is not null`;
  if (!w) throw new InventoryCommandError("notFound");
  return w;
}

/** "הוצע מקום": records who contacted the waiting traveler and when. No seat change. */
export async function markOffered(waitRequestId: string, adminId: string) {
  const res = await db()`
    update wait_request set offered_by = ${adminId}, offered_at = now()
    where id = ${waitRequestId} and removed_at is null`;
  if (res.count === 0) throw new InventoryCommandError("notFound");
}

/** Hold h seats for a waiting traveler until `expiresAt`. Only out of the available balance. */
export async function holdSeats(input: { waitRequestId: string; quantity: number; expiresAt: Date; requestId: string; adminId: string }) {
  const w = await activeWaitRequest(db(), input.waitRequestId);
  return run(w.departure_id, input.requestId, async (tx, dep) => {
    await activeWaitRequest(tx, input.waitRequestId); // still on the list after the lock
    const [existing] = await tx`select 1 from hold where wait_request_id = ${w.id} and status = 'active'`;
    if (existing) throw new InventoryCommandError("alreadyHeld");
    if (input.expiresAt.getTime() <= Date.now()) throw new InventoryCommandError("invalidQuantity");
    const delta = unwrap(planHold(dep.available, input.quantity));
    const [h] = await tx<{ id: string }[]>`
      insert into hold (departure_id, wait_request_id, quantity, expires_at, created_by)
      values (${dep.id}, ${w.id}, ${input.quantity}, ${input.expiresAt}, ${input.adminId}) returning id`;
    await record(tx, dep, { requestId: input.requestId, action: "hold", delta, adminId: input.adminId, holdId: h.id });
  });
}

/**
 * "נסגרה הרשמה": confirm n travelers of a lead on a departure. An active hold of the same traveler on
 * that departure is converted (counted once; the rest released, or the difference taken from the
 * balance). Completing the registration removes the traveler from that departure's waiting list.
 */
export async function registerTravelers(input: { leadId: string; departureId: string; travelers: number; requestId: string; adminId: string }) {
  let registrationId = "";
  const result = await run(input.departureId, input.requestId, async (tx, dep) => {
    const [lead] = await tx`select 1 from lead where id = ${input.leadId}`;
    if (!lead) throw new InventoryCommandError("notFound");
    const [hold] = await tx<{ id: string; quantity: number }[]>`
      select h.id, h.quantity from hold h join wait_request w on w.id = h.wait_request_id
      where h.departure_id = ${dep.id} and h.status = 'active' and w.lead_id = ${input.leadId}
      order by h.created_at limit 1`;
    const delta = unwrap(planRegister(dep.available, input.travelers, hold?.quantity ?? null));
    const [reg] = await tx<{ id: string }[]>`
      insert into registration (departure_id, lead_id, travelers, created_by)
      values (${dep.id}, ${input.leadId}, ${input.travelers}, ${input.adminId}) returning id`;
    registrationId = reg.id;
    if (hold) await tx`update hold set status = 'converted' where id = ${hold.id}`;
    await tx`update wait_request set removed_at = now()
             where lead_id = ${input.leadId} and departure_id = ${dep.id} and removed_at is null`;
    await record(tx, dep, {
      requestId: input.requestId,
      action: hold ? "convert" : "register",
      delta,
      adminId: input.adminId,
      registrationId: reg.id,
      holdId: hold?.id,
    });
  });
  return { ...result, registrationId };
}

/**
 * The traveler gave up: remove them from this departure's waiting list (no "gave up" status) and
 * release seats held for them, once. The lead and a separate "next departure" request are kept.
 */
export async function removeFromWaitlist(input: { waitRequestId: string; requestId: string; adminId: string }) {
  const [w] = await db()<{ id: string; departure_id: string | null }[]>`
    select id, departure_id from wait_request where id = ${input.waitRequestId}`;
  if (!w) throw new InventoryCommandError("notFound");
  if (!w.departure_id) {
    // "next departure" request: no seats involved
    await db()`update wait_request set removed_at = coalesce(removed_at, now()) where id = ${w.id}`;
    return null;
  }
  return run(w.departure_id, input.requestId, async (tx, dep) => {
    const updated = await tx`update wait_request set removed_at = now() where id = ${w.id} and removed_at is null`;
    const [hold] = await tx<{ id: string; quantity: number }[]>`
      update hold set status = 'released' where wait_request_id = ${w.id} and status = 'active' returning id, quantity`;
    if (updated.count === 0 && !hold) return; // already removed earlier
    await record(tx, dep, {
      requestId: input.requestId,
      action: "release",
      delta: hold ? unwrap(planRelease(hold.quantity)) : 0,
      adminId: input.adminId,
      holdId: hold?.id,
    });
  });
}

/** Reduce or cancel a registration; the cancelled travelers return to that departure's balance. */
export async function changeRegistration(input: { registrationId: string; travelers: number; requestId: string; adminId: string }) {
  const [reg] = await db()<{ departure_id: string }[]>`select departure_id from registration where id = ${input.registrationId}`;
  if (!reg) throw new InventoryCommandError("notFound");
  return run(reg.departure_id, input.requestId, async (tx, dep) => {
    const [cur] = await tx<{ travelers: number }[]>`select travelers from registration where id = ${input.registrationId} for update`;
    const delta = unwrap(planChangeRegistration(cur.travelers, input.travelers));
    await tx`update registration set travelers = ${input.travelers} where id = ${input.registrationId}`;
    await record(tx, dep, {
      requestId: input.requestId,
      action: input.travelers === 0 ? "cancel" : "reduce",
      delta,
      adminId: input.adminId,
      registrationId: input.registrationId,
    });
  });
}

/** Manual correction to an exact balance (after existing holds). Never creates a registration. */
export async function adjustSeats(input: { departureId: string; target: number; requestId: string; adminId: string }) {
  return run(input.departureId, input.requestId, async (tx, dep) => {
    const delta = unwrap(planAdjust(dep.available, input.target));
    await record(tx, dep, { requestId: input.requestId, action: "adjust", delta, adminId: input.adminId }, input.target);
  });
}

/** Background job: expire due holds on every departure (commands also do this on their own). */
export async function expireAllDueHolds(): Promise<number> {
  const deps = await db()<{ departure_id: string }[]>`
    select distinct departure_id from hold where status = 'active' and expires_at <= now()`;
  for (const d of deps) {
    await db().begin(async (tx) => expireDueHolds(tx, await lockDeparture(tx, d.departure_id)));
  }
  return deps.length;
}
