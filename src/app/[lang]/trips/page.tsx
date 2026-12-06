import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TripCard from "@/components/TripCard";
import { loadCatalog } from "@/lib/data/repository";
import { getDictionary, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/trips">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getDictionary(lang).trips.title } : {};
}

// Step 1 catalog. Search form, sorting and category pages arrive in step 3.
// Catalog depends on "today" (ended departures drop off) — re-render periodically.
export const revalidate = 300;

export default async function TripsPage({ params }: PageProps<"/[lang]/trips">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const catalog = await loadCatalog();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-display mb-8 text-4xl font-semibold">{t.trips.title}</h1>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.map(({ trip, departures, hotels }) => (
          <TripCard key={trip.id} trip={trip} departures={departures} hotels={hotels} locale={lang} t={t} />
        ))}
      </div>
    </div>
  );
}
