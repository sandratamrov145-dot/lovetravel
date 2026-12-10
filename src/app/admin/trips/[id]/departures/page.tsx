import Link from "next/link";
import Notice from "@/components/admin/Notice";
import { adminContext } from "@/lib/admin/context";
import { departureCounts } from "@/lib/admin/leadsStore";
import { listDepartures } from "@/lib/admin/store";
import NewDepartureNotice from "./NewDepartureNotice";
import { formatMoney } from "@/lib/domain/format";
import { createDepartureAction, duplicateDepartureAction } from "../../../actions";

export default async function DeparturesPage({ params, searchParams }: PageProps<"/admin/trips/[id]/departures">) {
  const { t } = await adminContext();
  const { id } = await params;
  const sp = await searchParams;
  const [deps, counts] = await Promise.all([listDepartures(id), departureCounts(id)]);

  return (
    <div className="space-y-4">
      <Notice t={t} sp={sp} extra={{ noticeSent: t.notice.sent }} />
      <p className="text-sm text-ink/70">{t.deps.liveNote}</p>
      <ul className="divide-y divide-divider rounded-lg border border-divider bg-white/60">
        {deps.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3 text-sm">
            <Link href={`/admin/trips/${id}/departures/${d.id}`} className="min-w-48 font-medium text-action hover:underline">
              <bdi dir="ltr">{d.start_date && d.end_date ? `${d.start_date} → ${d.end_date}` : t.deps.noDates}</bdi>
            </Link>
            <span className={d.published ? "text-accent" : "text-ink/60"}>{d.published ? t.deps.published : t.deps.hidden}</span>
            <span className={d.registration_state === "full" ? "font-medium text-red-800" : ""}>
              {d.registration_state === "full" ? t.deps.full : t.deps.open}
            </span>
            <span>
              {t.deps.seats}: {d.available ?? t.common.unknown}
            </span>
            <span dir="ltr">
              {d.price_single !== null && formatMoney(d.price_single, d.currency, "en")}
              {d.price_couple !== null && ` · ${formatMoney(d.price_couple, d.currency, "en")}`}
            </span>
            <Link href={`/admin/trips/${id}/departures/${d.id}/waitlist`} className="text-action underline underline-offset-4">
              {t.wait.people} ({counts.get(d.id)?.waiting ?? 0} · {counts.get(d.id)?.registered ?? 0})
            </Link>
            <form action={duplicateDepartureAction} className="ms-auto">
              <input type="hidden" name="tripId" value={id} />
              <input type="hidden" name="departureId" value={d.id} />
              <button className="rounded border border-divider px-3 py-1 text-xs hover:bg-white">{t.deps.duplicate}</button>
            </form>
          </li>
        ))}
      </ul>
      <form action={createDepartureAction}>
        <input type="hidden" name="tripId" value={id} />
        <button className="rounded-md bg-action px-4 py-2 text-white">{t.deps.new}</button>
      </form>
      <NewDepartureNotice tripId={id} departures={deps} selected={typeof sp.departureId === "string" ? sp.departureId : undefined} />
    </div>
  );
}
