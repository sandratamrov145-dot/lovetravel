import Link from "next/link";
import PriceList from "@/components/PriceList";
import TripContact, { type ContactDetails } from "@/components/TripContact";
import type { Departure } from "@/lib/domain/types";
import { publicAvailability, type ResolvedTrip } from "@/lib/domain/resolve";
import { formatDateRange, formatLocalTime } from "@/lib/domain/format";
import { getDictionary, type Locale } from "@/lib/i18n";

/**
 * The trip page body. Used by the public page and by the admin preview, so the preview
 * shows exactly what travelers will see. `base` is the URL departure links point to.
 */
export default function TripView({
  lang,
  r,
  upcoming,
  selectedId,
  base,
  contact,
  preview,
}: {
  lang: Locale;
  r: ResolvedTrip;
  upcoming: Departure[];
  selectedId: string | null;
  base: string;
  contact: ContactDetails;
  /** Admin preview: forms are shown but cannot be sent. */
  preview?: boolean;
}) {
  const t = getDictionary(lang);
  const dep = r.departure;
  const sep = base.includes("?") ? "&" : "?";

  return (
    <article>
      {/* eslint-disable-next-line @next/next/no-img-element -- CMS media */}
      <img src={r.heroImageUrl} alt="" className="h-56 w-full object-cover md:h-80" />
      <div className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="font-display text-4xl font-semibold">{r.title}</h1>

        <section className="mt-4 rounded-lg border border-divider bg-white/60 p-4" aria-label={t.trips.selectDeparture}>
          {dep ? (
            <>
              <p className="text-lg">
                {formatDateRange(dep.startDate, dep.endDate, lang)} · {t.trips.nights(dep.nights)}
              </p>
              {dep.availability.state === "open" && dep.availability.seatsShown !== null && (
                <p className="text-sm text-accent">{t.trips.seatsLeft(dep.availability.seatsShown)}</p>
              )}
              {dep.availability.state === "full" && <p className="font-medium">{t.trips.full}</p>}
              <div className="mt-3">
                <PriceList prices={dep.prices} locale={lang} t={t} large />
              </div>
              {dep.note && <p className="mt-3 rounded bg-accent/10 p-2 text-sm">{dep.note}</p>}
            </>
          ) : (
            <p>
              <span className="rounded bg-accent/15 px-2 py-0.5 text-accent">{t.trips.planning}</span>
              {r.seasonEstimate && <span className="ms-2">{r.seasonEstimate}</span>}
            </p>
          )}
        </section>

        {upcoming.length > 1 && (
          <section id="departures" className="mt-6">
            <h2 className="mb-2 text-xl font-semibold">{t.trips.allDates}</h2>
            <ul className="flex flex-wrap gap-2">
              {upcoming.map((d) => {
                const full = publicAvailability(d).state === "full";
                return (
                  <li key={d.id}>
                    <Link
                      href={`${base}${sep}departure=${d.id}`}
                      aria-current={d.id === selectedId ? "true" : undefined}
                      scroll={false}
                      className={`block rounded border px-3 py-2 text-sm ${
                        d.id === selectedId ? "border-action bg-action text-white" : "border-divider"
                      }`}
                    >
                      {formatDateRange(d.startDate, d.endDate, lang)}
                      {full && ` · ${t.trips.full}`}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <TripContact lang={lang} r={r} upcoming={upcoming} contact={contact} preview={preview} />

        <p className="mt-6 text-lg">{r.description}</p>
        <p className="mt-2 text-sm text-ink/70">{t.trips.changesNote}</p>

        {r.days.length > 0 && (
          <section className="mt-8">
            {r.days.map((d) => (
              <details key={d.id} className="border-b border-divider py-3">
                <summary className="cursor-pointer font-medium">
                  {d.number}. {d.destination} — {d.highlight}
                </summary>
                <p className="mt-2 text-ink/80">{d.body}</p>
              </details>
            ))}
          </section>
        )}

        {r.stays.length > 0 && (
          <section className="mt-8 space-y-3">
            {r.stays.map((s) => (
              <div key={s.id} className="rounded border border-divider p-3">
                <p className="font-semibold">{s.hotelName}</p>
                <p className="text-sm">
                  {s.firstNight === s.lastNight ? `#${s.firstNight}` : `#${s.firstNight}–${s.lastNight}`} · {s.town}
                </p>
                {s.rating && (
                  <p className="text-sm text-ink/70" dir="ltr">
                    {s.rating.source}: {s.rating.score} / {s.rating.scale}
                  </p>
                )}
                {s.evelinaNote && <p className="mt-1 text-sm italic">{s.evelinaNote}</p>}
              </div>
            ))}
          </section>
        )}

        {r.flights.length > 0 && (
          <section className="mt-8 space-y-4">
            {r.flights.map((leg) => (
              <div key={leg.direction}>
                <ul className="space-y-2 text-sm">
                  {leg.segments.map((s) => (
                    <li key={s.id}>
                      <p>
                        <bdi>
                          {s.airline} {s.flightNumber}
                        </bdi>
                      </p>
                      <p>
                        <bdi>{s.fromAirport}</bdi> <bdi>{s.departLocal ? formatLocalTime(s.departLocal, lang) : "—"}</bdi> {lang === "he" ? "←" : "→"}{" "}
                        <bdi>{s.toAirport}</bdi> <bdi>{s.arriveLocal ? formatLocalTime(s.arriveLocal, lang) : "—"}</bdi>
                        {s.arrivalDayOffset > 0 && <sup dir="ltr"> +{s.arrivalDayOffset}</sup>}
                      </p>
                      {s.layoverMinutesAfter !== null && (
                        <p className="text-ink/60">
                          ⏱ <bdi dir="ltr">{Math.floor(s.layoverMinutesAfter / 60)}:{String(s.layoverMinutesAfter % 60).padStart(2, "0")}</bdi>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
                {leg.baggage && <p className="text-sm text-ink/70">{leg.baggage}</p>}
              </div>
            ))}
          </section>
        )}
      </div>
    </article>
  );
}
