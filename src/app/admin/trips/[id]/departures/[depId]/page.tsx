import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBanner } from "@/components/admin/fields";
import { adminContext, errorText } from "@/lib/admin/context";
import { getDeparture, getTripForEdit, listHotelOptions } from "@/lib/admin/store";
import { setRegistrationStateAction } from "../../../../actions";
import DepartureEditor from "./DepartureEditor";

export default async function DeparturePage({ params, searchParams }: PageProps<"/admin/trips/[id]/departures/[depId]">) {
  const { admin, t } = await adminContext();
  const { id, depId } = await params;
  const sp = await searchParams;
  const found = /^[0-9a-f-]{36}$/.test(depId) ? await getDeparture(id, depId) : null;
  if (!found) notFound();
  const { dep, flights } = found;
  const doc = (await getTripForEdit(id))!.working?.source;
  const error = errorText(t, sp.error as string | undefined);
  const full = dep.registration_state === "full";

  return (
    <div className="space-y-6">
      <Link href={`/admin/trips/${id}/departures`} className="text-sm text-action hover:underline">
        {t.common.back}
      </Link>
      {sp.msg === "duplicated" && <StatusBanner kind="info">{t.deps.duplicated}</StatusBanner>}
      {sp.msg === "saved" && <StatusBanner kind="ok">{t.common.saved}</StatusBanner>}
      {error && <StatusBanner kind="error">{error}</StatusBanner>}

      <section className="flex flex-wrap items-center gap-4 rounded-lg border border-divider bg-white/60 p-4">
        <span className="text-sm">
          {t.deps.registration}:{" "}
          <strong className={full ? "text-red-800" : "text-accent"}>{full ? t.deps.full : t.deps.open}</strong>
        </span>
        <form action={setRegistrationStateAction}>
          <input type="hidden" name="tripId" value={id} />
          <input type="hidden" name="departureId" value={depId} />
          <input type="hidden" name="state" value={full ? "open" : "full"} />
          <button className="rounded border border-divider px-3 py-1 text-sm hover:bg-white">{full ? t.deps.reopen : t.deps.markFull}</button>
        </form>
        <Link href={`/admin/trips/${id}/departures/${depId}/waitlist`} className="ms-auto text-sm text-action underline underline-offset-4">
          {t.wait.people}
        </Link>
        {full && <p className="w-full text-xs text-ink/70">{t.deps.reopenNote}</p>}
      </section>

      <DepartureEditor
        // Mark full / reopen changes the stored row outside this editor: start again from the database.
        key={dep.registration_state}
        locale={admin.uiLocale}
        tripId={id}
        depId={depId}
        days={doc?.days ?? []}
        stays={doc?.stays ?? []}
        hotels={await listHotelOptions()}
        content={doc?.departures[depId] ?? {}}
        initial={{
          expectedVersion: dep.version,
          published: dep.published,
          startDate: dep.start_date,
          endDate: dep.end_date,
          currency: dep.currency,
          priceSingle: dep.price_single,
          priceCouple: dep.price_couple,
          showPriceSingle: dep.show_price_single,
          showPriceCouple: dep.show_price_couple,
          available: dep.available,
          showAvailable: dep.show_available,
          flights,
        }}
      />
    </div>
  );
}
