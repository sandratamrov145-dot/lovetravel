import Link from "next/link";
import { notFound } from "next/navigation";
import TripCard from "@/components/TripCard";
import SearchForm from "@/components/catalog/SearchForm";
import { loadCatalog, loadSiteStructure } from "@/lib/data/repository";
import { BRAND_NAME, getDictionary, isLocale } from "@/lib/i18n";

// Home: brand hero, upcoming trips, search. The CMS-driven section order, hide/show,
// and the remaining sections (Evelina, album, blog, WhatsApp) come in later steps.
// Catalog depends on "today" (ended departures drop off) — re-render periodically.
export const revalidate = 300;

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const [catalog, site] = await Promise.all([loadCatalog(), loadSiteStructure()]);

  return (
    <>
      <section className="relative isolate overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- hero media will be chosen in the CMS (image or video) */}
        <img
          src="https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=2000&q=70"
          alt=""
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-black/40" />
        <div className="mx-auto max-w-6xl px-4 py-28 text-white md:py-40">
          <p className="mb-2 text-lg" lang="en" dir="ltr">
            {BRAND_NAME}
          </p>
          <h1 className="font-display max-w-2xl text-4xl font-semibold leading-tight md:text-6xl">{t.home.heroTitle}</h1>
          <p className="mt-4 max-w-xl text-lg">{t.home.heroText}</p>
          <Link
            href={`/${lang}/trips`}
            className="mt-8 inline-block rounded-md bg-action px-6 py-3 font-medium text-white hover:bg-action/90"
          >
            {t.home.heroCta}
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="upcoming">
        <h2 id="upcoming" className="font-display mb-6 text-3xl font-semibold">
          {t.home.upcoming}
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.map(({ trip, departures, hotels }) => (
            <TripCard key={trip.id} trip={trip} departures={departures} hotels={hotels} locale={lang} t={t} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-12" aria-labelledby="home-search">
        <h2 id="home-search" className="font-display mb-4 text-3xl font-semibold">
          {t.search.title}
        </h2>
        <SearchForm locale={lang} t={t} destinations={site.destinations} />
      </section>
    </>
  );
}
