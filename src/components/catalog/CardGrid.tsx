import TripCard from "@/components/TripCard";
import type { CatalogEntry } from "@/lib/data/repository";
import type { Dictionary, Locale } from "@/lib/i18n";

export default function CardGrid({ entries, locale, t }: { entries: CatalogEntry[]; locale: Locale; t: Dictionary }) {
  if (entries.length === 0) return <p className="text-ink/70">{t.catalog.empty}</p>;
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(({ trip, departures, hotels }) => (
        <TripCard key={trip.id} trip={trip} departures={departures} hotels={hotels} locale={locale} t={t} />
      ))}
    </div>
  );
}
