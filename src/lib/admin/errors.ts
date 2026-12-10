// Turns an error code from an admin action into a sentence in the admin's language.
// Shared by server pages and client editors (no server-only imports here).

import type { AdminDictionary } from "./i18n";

export function errorMessage(t: AdminDictionary, code: string): string {
  const map: Record<string, string> = {
    slug: t.trips.slugInvalid,
    slugTaken: t.trips.slugTaken,
    slugLocked: t.trips.slugLocked,
    conflict: t.common.conflict,
    invalidDates: t.deps.invalidDates,
    needDates: t.deps.needDates,
    reopenZero: t.deps.reopenZero,
    required: t.tr.required,
    noDraft: t.tr.noDraft,
    problems: t.tr.problems,
    hasChildren: t.errors.hasChildren,
    parent: t.errors.parent,
    coords: t.errors.coords,
    inUse: t.errors.inUse,
    invalid: t.errors.invalid,
    seatsUnknown: t.errors.seatsUnknown,
    notEnoughSeats: t.errors.notEnoughSeats,
    invalidQuantity: t.errors.invalidQuantity,
    increaseNotAllowed: t.errors.increaseNotAllowed,
    alreadyHeld: t.errors.alreadyHeld,
    notFound: t.errors.notFound,
    waitNeeds: t.errors.waitNeeds,
    noRecipients: t.errors.noRecipients,
    email: t.errors.email,
    phone: t.errors.phone,
  };
  return map[code] ?? t.common.error;
}
