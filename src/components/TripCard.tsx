import Link from "next/link";
import type { Departure, Hotel, Trip } from "@/lib/domain/types";
import { cardDeparture, resolveTrip } from "@/lib/domain/resolve";
import { formatDateRange } from "@/lib/domain/format";
import type { Dictionary, Locale } from "@/lib/i18n";
import PriceList from "./PriceList";

/**
 * Catalog card (spec "מסלול אחד ומספר מועדי יציאה"): nearest open departure and its prices,
 * an "all dates" link when there are more departures, "all dates full" + waitlist when none
 * is open, and no price row for a trip in planning.
 */
export default function TripCard({
  trip,
  departures,
  hotels,
  locale,
  t,
  forced,
}: {
  trip: Trip;
  departures: Departure[];
  hotels: Hotel[];
  locale: Locale;
  t: Dictionary;
  /** Search results: the matching departure, a line explaining how it differs, and the other matching dates. */
  forced?: { departure: Departure; note?: string; moreLabel?: string };
}) {
  const pick = forced
    ? { departure: forced.departure, allFull: false, moreCount: 0 }
    : trip.status === "planning"
      ? { departure: null, allFull: false, moreCount: 0 }
      : cardDeparture(departures);
  const r = resolveTrip(trip, pick.departure, hotels, locale);
  const base = `/${locale}/trips/${trip.slug}`;
  const href = pick.departure ? `${base}?departure=${pick.departure.id}` : base;
  const dep = r.departure;

  return (
    <article className="relative flex flex-col overflow-hidden rounded-lg border border-divider bg-white/60">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote CMS media; next/image config comes with Supabase storage */}
      <img src={r.heroImageUrl} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className="font-display text-xl font-semibold">
          <Link href={href} className="after:absolute after:inset-0 hover:text-action">
            {r.title}
          </Link>
        </h3>
        <p className="text-sm text-ink/80">{r.summary}</p>

        {trip.status === "planning" ? (
          <p className="text-sm">
            <span className="rounded bg-accent/15 px-2 py-0.5 text-accent">{t.trips.planning}</span>
            {r.seasonEstimate && <span className="ms-2">{r.seasonEstimate}</span>}
          </p>
        ) : dep ? (
          <div className="text-sm">
            <p>
              {formatDateRange(dep.startDate, dep.endDate, locale)} · {t.trips.nights(dep.nights)}
            </p>
            {pick.moreCount > 0 && (
              <Link href={`${base}#departures`} className="relative z-10 text-action underline underline-offset-4">
                {t.trips.allDates}
              </Link>
            )}
            {forced?.note && <p className="mt-1 rounded bg-accent/10 px-2 py-1 text-accent">{forced.note}</p>}
            {forced?.moreLabel && (
              <Link href={`${base}#departures`} className="relative z-10 text-action underline underline-offset-4">
                {forced.moreLabel}
              </Link>
            )}
            {pick.allFull && <p className="mt-1 font-medium">{t.trips.allFull}</p>}
          </div>
        ) : null}

        <div className="mt-auto">
          {dep && !pick.allFull && <PriceList prices={dep.prices} locale={locale} t={t} />}
          {(pick.allFull || trip.status === "planning") && (
            <Link
              href={pick.allFull ? `${href}#waitlist` : `${base}#notify`}
              className="relative z-10 mt-2 inline-block rounded bg-action px-3 py-2 text-sm text-white hover:bg-action/90"
            >
              {pick.allFull ? t.trips.joinWaitlist : t.home.notifyWhenOpen}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
