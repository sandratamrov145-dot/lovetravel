import { describe, expect, it } from "vitest";
import {
  applyDelta,
  isHoldExpired,
  planAdjust,
  planChangeRegistration,
  planHold,
  planRegister,
  planRelease,
  shouldAlertWaitlist,
  type Plan,
} from "./inventory";

const delta = (p: Plan) => (p.ok ? p.delta : p.error);

describe("inventory planning (spec §5)", () => {
  it("INV-02: balance 6, hold 3, confirm 2 of it, cancel one traveler → 3, 4, 5", () => {
    let available: number | null = 6;
    const hold = planHold(available, 3);
    available = applyDelta(available, hold.ok ? hold.delta : 0);
    expect(available).toBe(3);
    const reg = planRegister(available, 2, 3);
    available = applyDelta(available, reg.ok ? reg.delta : 0);
    expect(available).toBe(4);
    const cancel = planChangeRegistration(2, 1);
    available = applyDelta(available, cancel.ok ? cancel.delta : 0);
    expect(available).toBe(5);
  });

  it("holds only out of the known available balance", () => {
    expect(delta(planHold(2, 3))).toBe("notEnoughSeats");
    expect(delta(planHold(null, 1))).toBe("seatsUnknown");
    expect(delta(planHold(5, 0))).toBe("invalidQuantity");
    expect(delta(planHold(5, 1.5))).toBe("invalidQuantity");
    expect(delta(planHold(5, 5))).toBe(-5);
  });

  it("confirming without a hold needs enough seats; unknown seats cannot be promised", () => {
    expect(delta(planRegister(1, 1))).toBe(-1);
    expect(delta(planRegister(0, 1))).toBe("notEnoughSeats");
    expect(delta(planRegister(null, 2))).toBe("seatsUnknown");
  });

  it("confirming more than held takes the difference from the balance", () => {
    expect(delta(planRegister(1, 4, 3))).toBe(-1);
    expect(delta(planRegister(0, 4, 3))).toBe("notEnoughSeats");
    // exactly the held amount needs no free balance, even when it is unknown or zero
    expect(delta(planRegister(0, 3, 3))).toBe(0);
    expect(delta(planRegister(null, 2, 3))).toBe(1);
  });

  it("release and cancel return seats; a registration cannot grow here", () => {
    expect(delta(planRelease(3))).toBe(3);
    expect(delta(planChangeRegistration(2, 0))).toBe(2);
    expect(delta(planChangeRegistration(2, 2))).toBe(0);
    expect(delta(planChangeRegistration(2, 3))).toBe("increaseNotAllowed");
    expect(delta(planChangeRegistration(2, -1))).toBe("invalidQuantity");
  });

  it("manual correction sets an exact balance from the current one", () => {
    expect(delta(planAdjust(0, 2))).toBe(2);
    expect(delta(planAdjust(5, 1))).toBe(-4);
    expect(delta(planAdjust(null, 4))).toBe(4);
    expect(delta(planAdjust(3, -1))).toBe("invalidQuantity");
  });

  it("INV-03: freed seats on a full departure alert admins only when someone waits for it", () => {
    expect(shouldAlertWaitlist("full", 2, 1)).toBe(true);
    expect(shouldAlertWaitlist("full", 2, 0)).toBe(false);
    expect(shouldAlertWaitlist("open", 2, 3)).toBe(false);
    expect(shouldAlertWaitlist("full", -1, 3)).toBe(false);
  });

  it("hold expiry is decided by server time", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(isHoldExpired(new Date("2026-12-10T10:00:00Z"), now)).toBe(true);
    expect(isHoldExpired(new Date("2026-12-10T10:00:01Z"), now)).toBe(false);
  });
});
