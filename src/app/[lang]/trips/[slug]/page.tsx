import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TripView from "@/components/TripView";
import { getTripEntryBySlug } from "@/lib/data/repository";
import { cardDeparture, resolveTrip, upcomingDepartures } from "@/lib/domain/resolve";
import { isLocale, locales } from "@/lib/i18n";
import { loadContactDetails } from "@/lib/leads/store";

type Props = PageProps<"/[lang]/trips/[slug]">;

async function load({ params, searchParams }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const entry = await getTripEntryBySlug(slug);
  if (!entry) notFound();
  const { trip, departures, hotels } = entry;
  const upcoming = trip.status === "planning" ? [] : upcomingDepartures(departures);
  const requested = (await searchParams).departure;
  // A departure id from another trip (or an ended one) is ignored, never shown.
  const selected =
    upcoming.find((d) => d.id === requested) ?? (trip.status === "planning" ? null : cardDeparture(departures).departure);
  return { lang, trip, upcoming, selected, r: resolveTrip(trip, selected, hotels, lang) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, trip, r } = await load(props);
  return {
    title: r.title,
    description: r.summary,
    alternates: {
      canonical: `/${lang}/trips/${trip.slug}`,
      languages: Object.fromEntries(locales.map((l) => [l, `/${l}/trips/${trip.slug}`])),
    },
  };
}

// The full design (sticky contact bar, "open all days", PDF, share) comes in step 5.
export default async function TripPage(props: Props) {
  const { lang, trip, upcoming, selected, r } = await load(props);
  return (
    <TripView
      lang={lang}
      r={r}
      upcoming={upcoming}
      selectedId={selected?.id ?? null}
      base={`/${lang}/trips/${trip.slug}`}
      contact={await loadContactDetails()}
    />
  );
}
