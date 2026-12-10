// Inventory against a real Postgres (spec §8 INV-01, INV-02, INV-03, WAIT-01).
// Runs only with TEST_DATABASE_URL pointing at a disposable local database created by
//   scripts/db-reset-local.sh love_travel_test
// Never point it at Supabase or production: it writes test rows.

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("inventory commands on Postgres", async () => {
  const { db } = await import("@/lib/db");
  const inv = await import("./store");
  const sql = db();
  let tripId = "";
  let adminA = "";
  let adminB = "";

  const newDeparture = async (available: number | null, state: "open" | "full" = "open") => {
    const [d] = await sql<{ id: string }[]>`
      insert into departure (trip_id, published, start_date, end_date, available, registration_state)
      values (${tripId}, true, '2030-05-01', '2030-05-08', ${available}, ${state}) returning id`;
    return d.id;
  };
  const newLead = async (name = "TEST traveler") => {
    const [l] = await sql<{ id: string }[]>`
      insert into lead (kind, locale, full_name, phone, trip_id) values ('waitlist', 'he', ${name}, '0500000000', ${tripId}) returning id`;
    return l.id;
  };
  const wait = async (leadId: string, departureId: string | null, party = 2) => {
    const [w] = await sql<{ id: string }[]>`
      insert into wait_request (lead_id, departure_id, trip_id, party_size, wants_this_departure)
      values (${leadId}, ${departureId}, ${tripId}, ${party}, ${departureId !== null}) returning id`;
    return w.id;
  };
  const state = async (id: string) =>
    (await sql<{ available: number | null; registration_state: string }[]>`select available, registration_state from departure where id = ${id}`)[0];
  const rid = () => randomUUID();

  beforeAll(async () => {
    [{ id: tripId }] = await sql<{ id: string }[]>`select id from trip order by created_at limit 1`;
    [{ id: adminA }, { id: adminB }] = await sql<{ id: string }[]>`select id from admin order by display_name`;
  });
  afterAll(async () => {
    await sql.end();
  });

  it("INV-01: two admins confirm the last seat at once → one registration, 0 left, full", async () => {
    const dep = await newDeparture(1);
    const [l1, l2] = [await newLead("A"), await newLead("B")];
    const results = await Promise.allSettled([
      inv.registerTravelers({ leadId: l1, departureId: dep, travelers: 1, requestId: rid(), adminId: adminA }),
      inv.registerTravelers({ leadId: l2, departureId: dep, travelers: 1, requestId: rid(), adminId: adminB }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason.code).toBe("notEnoughSeats");
    expect(await state(dep)).toEqual({ available: 0, registration_state: "full" });
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from registration where departure_id = ${dep}`;
    expect(n).toBe(1);
  });

  it("INV-02: 6 → hold 3 → confirm 2 of it → cancel 1 = 3, 4, 5; repeating a request changes nothing", async () => {
    const dep = await newDeparture(6);
    const lead = await newLead();
    const w = await wait(lead, dep, 3);
    const holdReq = rid();
    await inv.holdSeats({ waitRequestId: w, quantity: 3, expiresAt: new Date(Date.now() + 86_400_000), requestId: holdReq, adminId: adminA });
    expect((await state(dep)).available).toBe(3);

    const regReq = rid();
    const { registrationId } = await inv.registerTravelers({ leadId: lead, departureId: dep, travelers: 2, requestId: regReq, adminId: adminA });
    expect((await state(dep)).available).toBe(4);
    // the same confirmation again (double click / retry)
    const again = await inv.registerTravelers({ leadId: lead, departureId: dep, travelers: 2, requestId: regReq, adminId: adminA });
    expect(again.repeated).toBe(true);
    expect((await state(dep)).available).toBe(4);

    const cancelReq = rid();
    await inv.changeRegistration({ registrationId, travelers: 1, requestId: cancelReq, adminId: adminB });
    await inv.changeRegistration({ registrationId, travelers: 1, requestId: cancelReq, adminId: adminB });
    expect((await state(dep)).available).toBe(5);

    // completing the registration removed the traveler from this departure's waiting list
    const [{ removed }] = await sql<{ removed: boolean }[]>`select removed_at is not null as removed from wait_request where id = ${w}`;
    expect(removed).toBe(true);
  });

  it("INV-03: cancellation on a full departure keeps it closed and alerts admins once when someone waits", async () => {
    const dep = await newDeparture(2);
    const lead = await newLead();
    const { registrationId } = await inv.registerTravelers({ leadId: lead, departureId: dep, travelers: 2, requestId: rid(), adminId: adminA });
    expect(await state(dep)).toEqual({ available: 0, registration_state: "full" });
    await wait(await newLead("Waiting"), dep, 2);

    const req = rid();
    await inv.changeRegistration({ registrationId, travelers: 0, requestId: req, adminId: adminA });
    await inv.changeRegistration({ registrationId, travelers: 0, requestId: req, adminId: adminA });
    expect(await state(dep)).toEqual({ available: 2, registration_state: "full" });
    const alerts = await sql`select recipient from outbox where kind = 'seats_freed' and payload->>'adminUrl' like ${"%" + dep + "%"}`;
    expect(alerts.length).toBe(1); // one recipient configured in the seed, one alert for the event

    // manual correction 0 → 2 alerts too, and still does not open the departure
    const dep2 = await newDeparture(0, "full");
    await wait(await newLead("Waiting 2"), dep2, 1);
    await inv.adjustSeats({ departureId: dep2, target: 2, requestId: rid(), adminId: adminB });
    expect(await state(dep2)).toEqual({ available: 2, registration_state: "full" });
    const alerts2 = await sql`select 1 from outbox where kind = 'seats_freed' and payload->>'adminUrl' like ${"%" + dep2 + "%"}`;
    expect(alerts2.length).toBe(1);
    const [{ regs }] = await sql<{ regs: number }[]>`select count(*)::int as regs from registration where departure_id = ${dep2}`;
    expect(regs).toBe(0);
  });

  it("WAIT-01: removal from a departure releases its hold once; lead and future request are kept", async () => {
    const dep = await newDeparture(4);
    const lead = await newLead();
    const wThis = await wait(lead, dep, 2);
    const wNext = await wait(lead, null, 2);
    await inv.holdSeats({ waitRequestId: wThis, quantity: 2, expiresAt: new Date(Date.now() + 3_600_000), requestId: rid(), adminId: adminA });
    expect((await state(dep)).available).toBe(2);

    const req = rid();
    await inv.removeFromWaitlist({ waitRequestId: wThis, requestId: req, adminId: adminA });
    await inv.removeFromWaitlist({ waitRequestId: wThis, requestId: req, adminId: adminA });
    await inv.removeFromWaitlist({ waitRequestId: wThis, requestId: rid(), adminId: adminB }); // other admin, already removed
    expect((await state(dep)).available).toBe(4);

    const [{ leads }] = await sql<{ leads: number }[]>`select count(*)::int as leads from lead where id = ${lead}`;
    expect(leads).toBe(1);
    const [next] = await sql<{ removed_at: Date | null }[]>`select removed_at from wait_request where id = ${wNext}`;
    expect(next.removed_at).toBeNull();
  });

  it("an expired hold is released by the next command (server time), once", async () => {
    const dep = await newDeparture(3);
    const w = await wait(await newLead(), dep, 2);
    await inv.holdSeats({ waitRequestId: w, quantity: 2, expiresAt: new Date(Date.now() + 60_000), requestId: rid(), adminId: adminA });
    await sql`update hold set expires_at = now() - interval '1 minute' where wait_request_id = ${w}`;
    expect((await state(dep)).available).toBe(1);
    await inv.adjustSeats({ departureId: dep, target: 3, requestId: rid(), adminId: adminA }); // sees 3 after expiry → no change
    expect((await state(dep)).available).toBe(3);
    expect(await inv.expireAllDueHolds()).toBe(0);
    const [{ status }] = await sql<{ status: string }[]>`select status from hold where wait_request_id = ${w}`;
    expect(status).toBe("expired");
  });

  it("refuses holds beyond the balance and unknown balances", async () => {
    const dep = await newDeparture(null);
    const w = await wait(await newLead(), dep, 1);
    await expect(
      inv.holdSeats({ waitRequestId: w, quantity: 1, expiresAt: new Date(Date.now() + 60_000), requestId: rid(), adminId: adminA }),
    ).rejects.toMatchObject({ code: "seatsUnknown" });
    const dep2 = await newDeparture(1);
    const w2 = await wait(await newLead(), dep2, 2);
    await expect(
      inv.holdSeats({ waitRequestId: w2, quantity: 2, expiresAt: new Date(Date.now() + 60_000), requestId: rid(), adminId: adminA }),
    ).rejects.toMatchObject({ code: "notEnoughSeats" });
  });
});
