import { describe, expect, it } from "vitest";
import { createRateLimiter, validateLead } from "./validate";

const base = { kind: "contact", fullName: "Test Traveler", phone: "050-000-0000" };

describe("lead validation (LEAD-01)", () => {
  it("phone only is enough", () => {
    const r = validateLead(base);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.lead.email).toBeNull();
  });

  it("choosing email as the reply channel without an address is a field error", () => {
    const r = validateLead({ ...base, preferredChannel: "email" });
    expect(r).toEqual({ ok: false, errors: { email: "emailForChannel" } });
  });

  it("with an address it succeeds", () => {
    const r = validateLead({ ...base, preferredChannel: "email", email: "t@example.test" });
    expect(r.ok && r.lead.preferredChannel).toBe("email");
  });

  it("name and phone are required; phone and email are checked", () => {
    const r = validateLead({ kind: "contact", fullName: " ", phone: "abc", email: "nope" });
    expect(r).toEqual({ ok: false, errors: { fullName: "required", phone: "invalidPhone", email: "invalidEmail" } });
    expect(validateLead({ ...base, phone: "+972 50 000 0000" }).ok).toBe(true);
    expect(validateLead({ ...base, phone: "12345" }).ok).toBe(false);
  });

  it("waiting list: party size from 1, at least one request, a departure for 'this departure'", () => {
    const w = { ...base, kind: "waitlist", tripId: "t1" };
    expect(validateLead(w)).toEqual({ ok: false, errors: { partySize: "required", request: "chooseRequest" } });
    expect(validateLead({ ...w, partySize: "0", wantsNextDeparture: "on" })).toEqual({ ok: false, errors: { partySize: "invalidParty" } });
    expect(validateLead({ ...w, partySize: "2", wantsThisDeparture: "on" })).toEqual({ ok: false, errors: { departureId: "chooseDeparture" } });
    const both = validateLead({ ...w, partySize: "3", wantsThisDeparture: "on", wantsNextDeparture: "on", departureId: "d1" });
    expect(both.ok && [both.lead.wantsThisDeparture, both.lead.wantsNextDeparture, both.lead.departureId]).toEqual([true, true, "d1"]);
    // only "next departure": the selected departure is not attached
    const next = validateLead({ ...w, partySize: "1", wantsNextDeparture: "on", departureId: "d1" });
    expect(next.ok && next.lead.departureId).toBeNull();
  });

  it("notify-match keeps the original search", () => {
    const r = validateLead({ ...base, kind: "notify_match", searchDestination: "Кольмар", searchFrom: "2027-12-01", searchTo: "bad", searchParty: "3" });
    expect(r.ok && r.lead.search).toEqual({ destination: "Кольмар", from: "2027-12-01", party: 3 });
  });

  it("unknown kinds fall back to a general contact", () => {
    const r = validateLead({ ...base, kind: "admin" });
    expect(r.ok && r.lead.kind).toBe("contact");
  });
});

describe("rate limiter", () => {
  it("allows up to the limit in the window", () => {
    const allow = createRateLimiter(2, 1000);
    expect([allow("ip", 0), allow("ip", 10), allow("ip", 20), allow("other", 20), allow("ip", 1500)]).toEqual([true, true, false, true, true]);
  });
});
