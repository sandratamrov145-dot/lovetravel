// Seat inventory rules (spec §5 "מלאי, רשימת המתנה והרשמות").
//
// `available` = seats that can be allocated now, after active holds. NULL = unknown, not zero.
// Every command is planned here as a signed change of `available` (pure, tested) and applied by
// src/lib/inventory/store.ts in one transaction that locks the departure row.

export type InventoryError =
  | "seatsUnknown" // `available` was never entered: fill it in before promising seats
  | "notEnoughSeats"
  | "invalidQuantity"
  | "holdNotActive"
  | "increaseNotAllowed"; // a registration is only reduced or cancelled here; more travelers = a new registration

export type Plan = { ok: true; delta: number } | { ok: false; error: InventoryError };

const ok = (delta: number): Plan => ({ ok: true, delta });
const fail = (error: InventoryError): Plan => ({ ok: false, error });
const positiveInt = (n: number) => Number.isInteger(n) && n > 0;

/** Hold h seats for a waiting traveler until a given time: −h, only out of the available balance. */
export function planHold(available: number | null, quantity: number): Plan {
  if (!positiveInt(quantity)) return fail("invalidQuantity");
  if (available === null) return fail("seatsUnknown");
  if (quantity > available) return fail("notEnoughSeats");
  return ok(-quantity);
}

/**
 * Confirm n travelers. Without a hold: −n. From an active hold of h: h−n (the hold is closed in the
 * same transaction; fewer travelers release the rest, more take the difference from the balance).
 */
export function planRegister(available: number | null, travelers: number, heldQuantity: number | null = null): Plan {
  if (!positiveInt(travelers)) return fail("invalidQuantity");
  const held = heldQuantity ?? 0;
  const needed = travelers - held;
  if (needed > 0) {
    if (available === null) return fail("seatsUnknown");
    if (needed > available) return fail("notEnoughSeats");
  }
  return ok(held - travelers);
}

/** A hold expires or its traveler leaves the waiting list: +h, once. */
export function planRelease(heldQuantity: number): Plan {
  if (!positiveInt(heldQuantity)) return fail("invalidQuantity");
  return ok(heldQuantity);
}

/** Reduce or cancel a registration: + the travelers actually cancelled (before − after). */
export function planChangeRegistration(current: number, next: number): Plan {
  if (!Number.isInteger(next) || next < 0) return fail("invalidQuantity");
  if (next > current) return fail("increaseNotAllowed");
  return ok(current - next);
}

/** Manual correction to an exact balance: target − current. Never creates a registration. */
export function planAdjust(available: number | null, target: number): Plan {
  if (!Number.isInteger(target) || target < 0) return fail("invalidQuantity");
  return ok(target - (available ?? 0));
}

/** The balance after a change. Unknown stays unknown (only a manual correction sets a number). */
export const applyDelta = (available: number | null, delta: number): number | null =>
  available === null ? null : available + delta;

/**
 * Seats freed on a departure that is closed to the public go to the waiting list first:
 * admins get one alert per event when someone waits for this very departure (INV-03).
 */
export const shouldAlertWaitlist = (registrationState: "open" | "full", delta: number, activeWaiters: number): boolean =>
  registrationState === "full" && delta > 0 && activeWaiters > 0;

/** Holds are checked against server time on every command, even before the background job runs. */
export const isHoldExpired = (expiresAt: Date, now: Date): boolean => expiresAt.getTime() <= now.getTime();
