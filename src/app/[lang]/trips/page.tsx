import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CardGrid from "@/components/catalog/CardGrid";
import SearchForm from "@/components/catalog/SearchForm";
import SortControls from "@/components/catalog/SortControls";
import { loadCatalog, loadSiteStructure } from "@/lib/data/repository";
import { parsePriceKind, parseSort, sortCards } from "@/lib/domain/catalog";
import { getDictionary, isLocale, locales } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/trips">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return {
    title: getDictionary(lang).trips.title,
    alternates: { canonical: `/${lang}/trips`, languages: Object.fromEntries(locales.map((l) => [l, `/${l}/trips`])) },
  };
}

// Catalog: the full search form above the cards, then the cards with a visitor sort.
export default async function TripsPage({ params, searchParams }: PageProps<"/[lang]/trips">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const t = getDictionary(lang);
  const [catalog, site] = await Promise.all([loadCatalog(), loadSiteStructure()]);
  const sort = parseSort(sp.sort);
  const priceKind = parsePriceKind(sp.price);
  const entries = sortCards(
    catalog.map((e) => ({ ...e, tripId: e.trip.id })),
    sort,
    priceKind,
    site.fxToIls,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <h1 className="font-display text-4xl font-semibold">{t.trips.title}</h1>
      <SearchForm locale={lang} t={t} destinations={site.destinations} />
      <SortControls t={t} sort={sort} priceKind={priceKind} action={`/${lang}/trips`} />
      <CardGrid entries={entries} locale={lang} t={t} />
    </div>
  );
}
