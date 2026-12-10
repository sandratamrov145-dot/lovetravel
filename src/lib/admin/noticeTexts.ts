// Per-language trip title and dates for the new-departure email, from the published content
// (the same resolver the site uses). Not a server action: called by actions and pages only.

import "server-only";
import { loadCatalog } from "@/lib/data/repository";
import { resolveTrip } from "@/lib/domain/resolve";
import { formatDateRange } from "@/lib/domain/format";
import { locales, type Locale } from "@/lib/i18n/config";
import { tripUrl } from "./leadsStore";
import { ValidationError } from "./store";

export async function noticeTexts(tripId: string, departureId: string) {
  const entry = (await loadCatalog()).find((e) => e.trip.id === tripId);
  const dep = entry?.departures.find((d) => d.id === departureId && d.published);
  if (!entry || !dep) throw new ValidationError("invalid");
  return Object.fromEntries(
    locales.map((l) => [
      l,
      {
        tripTitle: resolveTrip(entry.trip, dep, entry.hotels, l).title,
        dates: formatDateRange(dep.startDate, dep.endDate, l),
        tripUrl: tripUrl(l, entry.trip.slug, dep.id),
      },
    ]),
  ) as Record<Locale, { tripTitle: string; dates: string; tripUrl: string }>;
}
