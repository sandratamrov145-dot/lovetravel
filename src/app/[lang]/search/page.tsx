import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SearchForm from "@/components/catalog/SearchForm";
import TripCard from "@/components/TripCard";
import { loadCatalog, loadSiteStructure } from "@/lib/data/repository";
import { formatDateRange } from "@/lib/domain/format";
import { parseQuery, searchTrips, type SearchHit } from "@/lib/domain/search";
import type { Destination } from "@/lib/domain/types";
import { getDictionary, isLocale, type Dictionary, type Locale } from "@/lib/i18n";

const FIELDS = ["destination", "from", "to", "party"];

export async function generateMetadata({ params }: PageProps<"/[lang]/search">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  // Result pages depend on the query; keep them out of search engines.
  return { title: getDictionary(lang).search.title, robots: { index: false, follow: true } };
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[lang]/search">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const t = getDictionary(lang);
  const [catalog, site] = await Promise.all([loadCatalog(), loadSiteStructure()]);
  const parsed = parseQuery(sp);
  const submitted = FIELDS.some((f) => f in sp);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <h1 className="font-display text-3xl font-semibold md:text-4xl">{t.search.title}</h1>
      <SearchForm locale={lang} t={t} destinations={site.destinations} query={parsed.query} />
      {"error" in parsed ? (
        <p role="alert" className="rounded bg-red-50 p-3 text-red-800">
          {t.search.errors[parsed.error]}
        </p>
      ) : submitted ? (
        <Results lang={lang} t={t} catalog={catalog} site={site} query={parsed.query} />
      ) : sp.destinations === "all" ? (
        <DestinationList lang={lang} t={t} items={site.destinations} title={t.search.allDestinations} />
      ) : (
        <Suggestions lang={lang} t={t} catalog={catalog} site={site} />
      )}
    </div>
  );
}

type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
type Site = Awaited<ReturnType<typeof loadSiteStructure>>;

function Results({ lang, t, catalog, site, query }: { lang: Locale; t: Dictionary; catalog: Catalog; site: Site; query: ReturnType<typeof parseQuery>["query"] }) {
  const result = searchTrips(
    catalog.map((e) => ({ tripId: e.trip.id, title: e.trip.title, destinationIds: e.trip.destinationIds, departures: e.departures })),
    site.destinations,
    site.searchSettings,
    query,
  );
  const entry = new Map(catalog.map((e) => [e.trip.id, e]));
  const destName = new Map(site.destinations.map((d) => [d.id, d.name[lang]]));
  const isExact = result.available.some((h) => h.reason === "match");
  const anyField = Boolean(query.destination || query.from || query.to || query.partySize);

  const note = (h: SearchHit) => {
    if (h.reason === "alternate_dates" && h.shiftDays) {
      return h.shiftDays < 0 ? t.search.earlier(-h.shiftDays) : t.search.later(h.shiftDays);
    }
    if (h.reason === "nearby_destination" && h.distanceKm !== undefined) {
      return t.search.nearby(h.distanceKm, destName.get(h.nearDestinationId ?? "") ?? "");
    }
    return undefined;
  };

  // "Notify me" form (step 4) receives what the visitor already typed.
  const notify = new URLSearchParams({ kind: "notify_match" });
  if (query.destination) notify.set("destination", query.destination);
  if (query.from) notify.set("from", query.from);
  if (query.to) notify.set("to", query.to);
  if (query.partySize) notify.set("party", String(query.partySize));

  return (
    <div className="space-y-10">
      {result.available.length > 0 && (
        <section aria-labelledby="available" className="space-y-4">
          <h2 id="available" className="text-2xl font-semibold">
            {anyField ? t.search.results : t.search.upcoming}
          </h2>
          {!isExact && <p className="text-ink/80">{t.search.alternatives}</p>}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {result.available.map((h) => {
              const e = entry.get(h.tripId)!;
              return (
                <TripCard
                  key={h.tripId}
                  trip={e.trip}
                  departures={e.departures}
                  hotels={e.hotels}
                  locale={lang}
                  t={t}
                  forced={{
                    departure: h.departure,
                    note: note(h),
                    moreLabel: h.moreDepartureIds.length ? t.search.moreDates(h.moreDepartureIds.length) : undefined,
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      {result.full.length > 0 && (
        <section aria-labelledby="full" className="space-y-3">
          <h2 id="full" className="text-2xl font-semibold">
            {t.search.full}
          </h2>
          <p className="text-sm text-ink/70">{t.search.fullHint}</p>
          <ul className="divide-y divide-divider rounded-lg border border-divider bg-white/60">
            {result.full.map(({ tripId, departure }) => {
              const e = entry.get(tripId)!;
              return (
                <li key={departure.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
                  <span className="font-medium">{e.trip.title[lang]}</span>
                  <span>{formatDateRange(departure.startDate, departure.endDate, lang)}</span>
                  <span className="rounded bg-ink/10 px-2 py-0.5 text-sm">{t.trips.full}</span>
                  <Link
                    href={`/${lang}/trips/${e.trip.slug}?departure=${departure.id}#waitlist`}
                    className="ms-auto rounded-md bg-action px-4 py-2 text-sm text-white hover:bg-action/90"
                  >
                    {t.trips.joinWaitlist}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {result.available.length === 0 && (
        <section className="rounded-lg border border-divider bg-white/60 p-6 text-center">
          <p className="mb-4 text-lg">{t.search.noResults}</p>
          <Link href={`/${lang}/contact?${notify}`} className="inline-block rounded-md bg-action px-5 py-2.5 text-white hover:bg-action/90">
            {t.search.notifyCta}
          </Link>
        </section>
      )}
    </div>
  );
}

/** Before typing: suggested destinations (vertical list) and recommended trips, both in the admins' order. */
function Suggestions({ lang, t, catalog, site }: { lang: Locale; t: Dictionary; catalog: Catalog; site: Site }) {
  const byId = new Map(site.destinations.map((d) => [d.id, d]));
  const dests = site.searchSuggestions.destinationIds.map((id) => byId.get(id)).filter((d): d is Destination => Boolean(d));
  const trips = site.searchSuggestions.tripIds
    .map((id) => catalog.find((e) => e.trip.id === id))
    .filter((e): e is Catalog[number] => Boolean(e));
  return (
    <div className="grid gap-10 md:grid-cols-[1fr_2fr]">
      <div>
        <DestinationList lang={lang} t={t} items={dests} title={t.search.suggested} />
        <Link href={`/${lang}/search?destinations=all`} className="mt-3 inline-block text-action underline underline-offset-4">
          {t.search.allDestinations}
        </Link>
      </div>
      {trips.length > 0 && (
        <section aria-labelledby="recommended">
          <h2 id="recommended" className="mb-3 text-xl font-semibold">
            {t.search.recommended}
          </h2>
          <ul className="grid gap-3">
            {trips.map(({ trip }) => (
              <li key={trip.id}>
                <Link href={`/${lang}/trips/${trip.slug}`} className="flex items-center gap-4 rounded-lg border border-divider bg-white/60 p-3 hover:border-action">
                  {/* eslint-disable-next-line @next/next/no-img-element -- CMS media */}
                  <img src={trip.heroImageUrl} alt="" className="h-16 w-20 rounded object-cover" loading="lazy" />
                  <span>
                    <span className="block font-medium">{trip.title[lang]}</span>
                    <span className="text-sm text-ink/70">{trip.summary[lang]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function DestinationList({ lang, t, items, title }: { lang: Locale; t: Dictionary; items: Destination[]; title: string }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      <ul className="divide-y divide-divider rounded-lg border border-divider bg-white/60">
        {items.map((d) => (
          <li key={d.id}>
            <Link
              href={`/${lang}/search?${new URLSearchParams({ destination: d.name[lang] })}`}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white"
            >
              <span className="font-medium">{d.name[lang]}</span>
              <span className="text-sm text-ink/60">{t.search.kind[d.kind]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
