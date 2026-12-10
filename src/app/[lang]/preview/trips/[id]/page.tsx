import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TripView from "@/components/TripView";
import { getAdmin } from "@/lib/admin/auth";
import { loadTripForPreview } from "@/lib/content/store";
import { hasDatabase } from "@/lib/db";
import { cardDeparture, resolveTrip, upcomingDepartures } from "@/lib/domain/resolve";
import { isLocale } from "@/lib/i18n";
import { loadContactDetails } from "@/lib/leads/store";

// Draft preview for admins (spec: preview in every language and departure before publishing).
// Shows the working draft texts and unpublished departures through the same TripView travelers see.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TripPreviewPage({ params, searchParams }: PageProps<"/[lang]/preview/trips/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !hasDatabase() || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (!(await getAdmin())) notFound(); // never reveal drafts to visitors
  const data = await loadTripForPreview(id);
  if (!data) notFound();
  const { trip, hotels } = data;
  // Unpublished departures are shown in the preview as if they were live.
  const departures = data.departures.map((d) => ({ ...d, published: true }));
  const upcoming = trip.status === "planning" ? [] : upcomingDepartures(departures);
  const requested = (await searchParams).departure;
  const selected =
    upcoming.find((d) => d.id === requested) ?? (trip.status === "planning" ? null : cardDeparture(departures).departure);

  return (
    <TripView
      lang={lang}
      r={resolveTrip(trip, selected, hotels, lang)}
      upcoming={upcoming}
      selectedId={selected?.id ?? null}
      base={`/${lang}/preview/trips/${id}`}
      contact={await loadContactDetails()}
      preview
    />
  );
}
