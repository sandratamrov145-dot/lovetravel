import Link from "next/link";
import { adminContext, errorText } from "@/lib/admin/context";
import { listAdminTrips } from "@/lib/admin/store";
import { createTripAction } from "../actions";

export default async function TripsAdminPage({ searchParams }: PageProps<"/admin/trips">) {
  const { t } = await adminContext();
  const trips = await listAdminTrips();
  const error = errorText(t, (await searchParams).error as string | undefined);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">{t.trips.title}</h1>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-divider text-start">
            <th className="py-2 text-start">{t.editor.title}</th>
            <th className="py-2 text-start">{t.trips.status}</th>
            <th className="py-2 text-start">{t.trips.publication}</th>
            <th className="py-2 text-start">{t.trips.departures}</th>
          </tr>
        </thead>
        <tbody>
          {trips.map((trip) => (
            <tr key={trip.id} className="border-b border-divider/60">
              <td className="py-3">
                <Link href={`/admin/trips/${trip.id}`} className="font-medium text-action underline-offset-4 hover:underline">
                  {trip.title || trip.slug}
                </Link>
                <div className="text-xs text-ink/60" dir="ltr">
                  /{trip.slug}
                </div>
              </td>
              <td>{trip.status === "planning" ? t.trips.planning : t.trips.active}</td>
              <td>
                {!trip.has_published ? (
                  <span className="text-ink/60">{t.trips.neverPublished}</span>
                ) : trip.has_draft ? (
                  <span className="text-[var(--walk-moderate)]">{t.trips.draftPending}</span>
                ) : (
                  <span className="text-accent">{t.trips.published}</span>
                )}
              </td>
              <td>{trip.departures}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="max-w-xl rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="mb-3 text-lg font-semibold">{t.trips.new}</h2>
        {error && <p className="mb-3 rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}
        <form action={createTripAction} className="grid gap-3">
          <label className="grid gap-1 text-sm">
            {t.trips.titleRu}
            <input name="title" required lang="ru" dir="ltr" className="rounded border border-divider px-3 py-2" />
          </label>
          <label className="grid gap-1 text-sm">
            {t.trips.slug}
            <input
              name="slug"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              dir="ltr"
              placeholder="alsace-christmas"
              className="rounded border border-divider px-3 py-2"
            />
            <span className="text-xs text-ink/60">{t.trips.slugHint}</span>
          </label>
          <button className="justify-self-start rounded-md bg-action px-4 py-2 text-white">{t.trips.create}</button>
        </form>
      </section>
    </div>
  );
}
