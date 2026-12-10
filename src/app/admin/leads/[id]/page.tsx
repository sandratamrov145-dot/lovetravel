import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import Notice from "@/components/admin/Notice";
import { inputCls } from "@/components/admin/fields";
import { adminContext } from "@/lib/admin/context";
import { dateRange, fmtDateTime } from "@/lib/admin/format";
import { getLead, LEAD_STATUSES, listAdminsForAssign, tripOptions } from "@/lib/admin/leadsStore";
import { waitlistPath } from "@/lib/inventory/store";
import { changeRegistrationAction, registerAction, updateLeadAction } from "../../leadActions";

/** A phone number as a wa.me id: digits only, a local Israeli 0… number gets the 972 prefix. */
const waId = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.startsWith("0") ? `972${d.slice(1)}` : d;
};

export default async function LeadPage({ params, searchParams }: PageProps<"/admin/leads/[id]">) {
  const { t, admin } = await adminContext();
  const { id } = await params;
  const sp = await searchParams;
  const data = /^[0-9a-f-]{36}$/.test(id) ? await getLead(id) : null;
  if (!data) notFound();
  const { lead, waits, registrations } = data;
  const [admins, trips] = await Promise.all([listAdminsForAssign(), tripOptions()]);
  const L = t.leads;
  const tripDeps = trips.find((tr) => tr.id === lead.trip_id)?.departures ?? [];
  const allDeps = lead.trip_id ? tripDeps : trips.flatMap((tr) => tr.departures.map((d) => ({ ...d, title: tr.title })));
  const back = `/admin/leads/${id}`;
  const snapshot = lead.search_snapshot as { destination?: string; from?: string; to?: string; party?: number } | null;

  const row = (label: string, value: React.ReactNode) =>
    value === null || value === undefined || value === "" ? null : (
      <div className="grid grid-cols-[10rem_1fr] gap-2 py-1">
        <dt className="text-ink/70">{label}</dt>
        <dd>{value}</dd>
      </div>
    );

  return (
    <div className="space-y-6">
      <Link href="/admin/leads" className="text-sm text-action hover:underline">
        {t.common.back}
      </Link>
      <h1 className="text-3xl font-semibold">
        <bdi>{lead.full_name}</bdi>
      </h1>
      <Notice t={t} sp={sp} extra={{ repeated: t.wait.repeated }} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-divider bg-white/60 p-4">
          <h2 className="mb-2 text-lg font-semibold">{L.details}</h2>
          <dl className="text-sm">
            {row(L.kind, L.kinds[lead.kind])}
            {row(L.source, L.sources[lead.source])}
            {row(L.received, fmtDateTime(lead.created_at, admin.uiLocale))}
            {row(
              L.phone,
              <span className="flex flex-wrap gap-3">
                <a href={`tel:${lead.phone}`} dir="ltr" className="text-action underline">
                  {lead.phone}
                </a>
                <a href={`https://wa.me/${waId(lead.phone)}`} target="_blank" rel="noopener noreferrer" className="text-action underline">
                  {L.waLink}
                </a>
              </span>,
            )}
            {row(
              L.email,
              lead.email && (
                <a href={`mailto:${lead.email}`} dir="ltr" className="text-action underline">
                  {lead.email}
                </a>
              ),
            )}
            {row(L.channel, lead.preferred_channel && L.channels[lead.preferred_channel as "whatsapp" | "phone" | "email"])}
            {row(L.locale, lead.locale)}
            {row(L.trip, lead.trip_title && <bdi lang="ru">{lead.trip_title}</bdi>)}
            {row(L.departure, lead.start_date && <bdi dir="ltr">{dateRange(lead.start_date, lead.end_date)}</bdi>)}
            {row(L.party, lead.party_size)}
            {row(
              L.searchSnapshot,
              snapshot && <bdi>{[snapshot.destination, snapshot.from && snapshot.to ? `${snapshot.from} → ${snapshot.to}` : snapshot.from ?? snapshot.to, snapshot.party && `×${snapshot.party}`].filter(Boolean).join(" · ")}</bdi>,
            )}
          </dl>
          {lead.message && <p className="mt-3 whitespace-pre-wrap rounded bg-page p-3 text-sm" dir="auto">{lead.message}</p>}
        </section>

        <section className="rounded-lg border border-divider bg-white/60 p-4">
          <h2 className="mb-2 text-lg font-semibold">{L.treatment}</h2>
          <form action={updateLeadAction} className="grid gap-3 text-sm">
            <input type="hidden" name="id" value={lead.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="font-medium">{L.status}</span>
                <select name="status" defaultValue={lead.status} className={inputCls}>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {L.statuses[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="font-medium">{L.assignee}</span>
                <select name="assigneeId" defaultValue={lead.assignee_id ?? ""} className={inputCls}>
                  <option value="">{L.none}</option>
                  {admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.display_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="grid gap-1">
              <span className="font-medium">{L.note}</span>
              <textarea name="note" rows={4} defaultValue={lead.internal_note ?? ""} className={inputCls} dir="auto" />
            </label>
            <div>
              <button className="rounded-md bg-action px-4 py-2 text-white">{t.common.save}</button>
            </div>
          </form>
        </section>
      </div>

      {waits.length > 0 && (
        <section className="rounded-lg border border-divider bg-white/60 p-4">
          <h2 className="mb-2 text-lg font-semibold">{L.waitRequests}</h2>
          <ul className="divide-y divide-divider text-sm">
            {waits.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 py-2">
                <span className="font-medium">{w.wants_this_departure ? L.waitsThis : L.waitsNext}</span>
                {w.departure_id && <bdi dir="ltr">{dateRange(w.start_date, w.end_date)}</bdi>}
                <span>
                  {t.wait.places}: {w.party_size}
                </span>
                <span className="text-ink/70">{fmtDateTime(w.joined_at, admin.uiLocale)}</span>
                {w.offered_at && (
                  <span className="text-accent">
                    {t.wait.offered}: {w.offered_by_name}, {fmtDateTime(w.offered_at, admin.uiLocale)}
                  </span>
                )}
                {w.hold_quantity && w.hold_expires && (
                  <span className="text-accent">
                    {t.wait.holdActive}: {w.hold_quantity} {t.wait.until} {fmtDateTime(w.hold_expires, admin.uiLocale)}
                  </span>
                )}
                {w.removed_at && <span className="text-ink/60">{L.removed}</span>}
                {w.departure_id && !w.removed_at && (
                  <Link href={waitlistPath(w.trip_id, w.departure_id)} className="ms-auto text-action underline underline-offset-4">
                    {L.toWaitlist}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="mb-2 text-lg font-semibold">{L.registrations}</h2>
        {registrations.length > 0 && (
          <ul className="mb-4 divide-y divide-divider text-sm">
            {registrations.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-2">
                <bdi dir="ltr">{dateRange(r.start_date, r.end_date)}</bdi>
                <span>
                  {L.travelers}: <strong>{r.travelers}</strong>
                </span>
                <span className="text-ink/70">
                  {fmtDateTime(r.created_at, admin.uiLocale)} {r.created_by_name}
                </span>
                {r.travelers > 0 && (
                  <form action={changeRegistrationAction} className="ms-auto flex items-center gap-2">
                    <input type="hidden" name="registrationId" value={r.id} />
                    <input type="hidden" name="requestId" value={randomUUID()} />
                    <input type="hidden" name="back" value={back} />
                    <label className="sr-only" htmlFor={`trav-${r.id}`}>
                      {L.travelers}
                    </label>
                    <input id={`trav-${r.id}`} name="travelers" type="number" min={0} max={r.travelers} defaultValue={r.travelers} className={`${inputCls} w-20`} title={t.wait.changeHint} />
                    <button className="rounded border border-divider px-3 py-1 hover:bg-white">{t.wait.change}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {allDeps.length > 0 && (
          <form action={registerAction} className="grid gap-3 rounded bg-page p-3 text-sm sm:grid-cols-[1fr_8rem_auto] sm:items-end">
            <input type="hidden" name="leadId" value={lead.id} />
            <input type="hidden" name="requestId" value={randomUUID()} />
            <input type="hidden" name="back" value={back} />
            <p className="text-ink/70 sm:col-span-3">{L.registerHint}</p>
            <label className="grid gap-1">
              <span className="font-medium">{L.departure}</span>
              <select name="departureId" defaultValue={lead.departure_id ?? ""} required className={inputCls}>
                <option value="" disabled>
                  —
                </option>
                {allDeps.map((d) => (
                  <option key={d.id} value={d.id}>
                    {"title" in d ? `${d.title} · ` : ""}
                    {dateRange(d.start_date, d.end_date)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="font-medium">{L.travelers}</span>
              <input name="travelers" type="number" min={1} required defaultValue={lead.party_size ?? 1} className={inputCls} />
            </label>
            <button className="rounded-md bg-action px-4 py-2 text-white">{L.confirm}</button>
          </form>
        )}
      </section>
    </div>
  );
}
