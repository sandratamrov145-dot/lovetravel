import Link from "next/link";
import Notice from "@/components/admin/Notice";
import { inputCls } from "@/components/admin/fields";
import { adminContext } from "@/lib/admin/context";
import { dateRange, fmtDateTime } from "@/lib/admin/format";
import { LEAD_KINDS, LEAD_STATUSES, listAdminsForAssign, listLeads, tripOptions, type LeadFilters } from "@/lib/admin/leadsStore";
import { outboxStatus } from "@/lib/mail/outbox";
import { sendOutboxNowAction } from "../leadActions";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const isUuid = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : undefined);

/**
 * "כל הפניות": one shared list of every lead from every source, trip and status — general requests,
 * notify requests and the waiting lists. Both admins see everything, including the other's leads.
 */
export default async function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  const { t, admin } = await adminContext();
  const sp = await searchParams;
  const filters: LeadFilters = {
    q: one(sp.q),
    tripId: isUuid(one(sp.tripId)),
    departureId: isUuid(one(sp.departureId)),
    kind: LEAD_KINDS.find((k) => k === one(sp.kind)),
    status: LEAD_STATUSES.find((k) => k === one(sp.status)),
    assignee: one(sp.assignee) === "none" ? "none" : isUuid(one(sp.assignee)),
  };
  const [rows, trips, admins, mail] = await Promise.all([listLeads(filters), tripOptions(), listAdminsForAssign(), outboxStatus()]);
  const filtered = Object.values(filters).some(Boolean);
  const L = t.leads;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">{L.title}</h1>
        <Link href="/admin/leads/new" className="rounded-md bg-action px-4 py-2 text-white">
          {L.add}
        </Link>
      </div>
      <Notice t={t} sp={sp} />

      {(mail.pending > 0 || mail.failed > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded bg-amber-50 p-3 text-sm text-amber-900" role="status">
          <span>
            {t.mail.pending}: {mail.pending}
            {mail.failed > 0 && ` · ${t.mail.failed}: ${mail.failed}`}
          </span>
          {mail.provider ? (
            <form action={sendOutboxNowAction}>
              <input type="hidden" name="back" value="/admin/leads" />
              <button className="rounded border border-amber-900/30 px-2 py-1">{t.mail.sendNow}</button>
            </form>
          ) : (
            <span>{t.mail.noProvider}</span>
          )}
        </div>
      )}

      <form method="get" className="grid gap-3 rounded-lg border border-divider bg-white/60 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1 text-sm sm:col-span-2 lg:col-span-3">
          <span className="font-medium">{L.search}</span>
          <input name="q" type="search" defaultValue={filters.q} className={inputCls} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{L.trip}</span>
          <select name="tripId" defaultValue={filters.tripId ?? ""} className={inputCls}>
            <option value="">{L.any}</option>
            {trips.map((tr) => (
              <option key={tr.id} value={tr.id} lang="ru">
                {tr.title}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{L.departure}</span>
          <select name="departureId" defaultValue={filters.departureId ?? ""} className={inputCls}>
            <option value="">{L.any}</option>
            {trips.map((tr) => (
              <optgroup key={tr.id} label={tr.title}>
                {tr.departures.map((d) => (
                  <option key={d.id} value={d.id}>
                    {dateRange(d.start_date, d.end_date)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{L.kind}</span>
          <select name="kind" defaultValue={filters.kind ?? ""} className={inputCls}>
            <option value="">{L.any}</option>
            {LEAD_KINDS.map((k) => (
              <option key={k} value={k}>
                {L.kinds[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{L.status}</span>
          <select name="status" defaultValue={filters.status ?? ""} className={inputCls}>
            <option value="">{L.any}</option>
            {LEAD_STATUSES.map((k) => (
              <option key={k} value={k}>
                {L.statuses[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{L.assignee}</span>
          <select name="assignee" defaultValue={filters.assignee ?? ""} className={inputCls}>
            <option value="">{L.any}</option>
            <option value="none">{L.none}</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-3">
          <button className="rounded-md bg-action px-4 py-2 text-sm text-white">{L.filter}</button>
          {filtered && (
            <Link href="/admin/leads" className="text-sm text-action underline underline-offset-4">
              {L.clear}
            </Link>
          )}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="text-ink/70">{L.empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-divider bg-white/60">
          <table className="w-full text-sm">
            <thead className="border-b border-divider text-start text-ink/70">
              <tr>
                <th className="p-2 text-start font-medium">{L.name}</th>
                <th className="p-2 text-start font-medium">{L.kind}</th>
                <th className="p-2 text-start font-medium">{L.trip}</th>
                <th className="p-2 text-start font-medium">{L.status}</th>
                <th className="p-2 text-start font-medium">{L.received}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {rows.map((l) => (
                <tr key={l.id} className={l.status === "new" ? "bg-accent/5" : ""}>
                  <td className="p-2">
                    <Link href={`/admin/leads/${l.id}`} className="font-medium text-action hover:underline">
                      <bdi>{l.full_name}</bdi>
                    </Link>
                    <div className="text-xs text-ink/70" dir="ltr">
                      {l.phone}
                    </div>
                  </td>
                  <td className="p-2">
                    {L.kinds[l.kind]}
                    {l.source !== "site_form" && <div className="text-xs text-ink/70">{L.sources[l.source]}</div>}
                    {l.waits_this && <div className="text-xs text-accent">{L.waitsThis}</div>}
                    {l.waits_next && <div className="text-xs text-accent">{L.waitsNext}</div>}
                  </td>
                  <td className="p-2">
                    {l.trip_title ? <bdi lang="ru">{l.trip_title}</bdi> : <span className="text-ink/50">{L.noTrip}</span>}
                    {l.start_date && (
                      <div className="text-xs text-ink/70" dir="ltr">
                        {dateRange(l.start_date, l.end_date)}
                        {l.party_size ? ` · ×${l.party_size}` : ""}
                      </div>
                    )}
                  </td>
                  <td className="p-2">
                    <span className={l.status === "new" ? "font-semibold text-accent" : l.status === "done" ? "text-ink/60" : ""}>
                      {L.statuses[l.status]}
                    </span>
                    <div className="text-xs text-ink/70">{l.assignee_name ?? L.none}</div>
                  </td>
                  <td className="whitespace-nowrap p-2 text-xs text-ink/70">{fmtDateTime(l.created_at, admin.uiLocale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
