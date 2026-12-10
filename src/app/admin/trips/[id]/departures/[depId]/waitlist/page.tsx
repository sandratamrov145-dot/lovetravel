import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import Notice from "@/components/admin/Notice";
import { inputCls } from "@/components/admin/fields";
import { adminContext } from "@/lib/admin/context";
import { dateRange, defaultHoldExpiry, fmtDateTime } from "@/lib/admin/format";
import { departurePeople } from "@/lib/admin/leadsStore";
import { waitlistPath } from "@/lib/inventory/store";
import {
  adjustSeatsAction,
  changeRegistrationAction,
  holdAction,
  markOfferedAction,
  registerAction,
  removeWaitAction,
} from "../../../../../leadActions";

/**
 * Waiting list and registrations of one departure (spec "טיפול בממתינים כשמתפנים מקומות"):
 * waiters in joining order with the places they asked for; "offered" with who and when;
 * holds with expiry; closing a registration from the list; removal; registrations with
 * reduce/cancel; and a manual balance correction. Every seat command is idempotent.
 */
export default async function WaitlistPage({ params, searchParams }: PageProps<"/admin/trips/[id]/departures/[depId]/waitlist">) {
  const { t, admin } = await adminContext();
  const { id, depId } = await params;
  const sp = await searchParams;
  const data = /^[0-9a-f-]{36}$/.test(depId) ? await departurePeople(id, depId) : null;
  if (!data) notFound();
  const { dep, title, waiting, registrations, held } = data;
  const W = t.wait;
  const back = waitlistPath(id, depId);
  const full = dep.registration_state === "full";
  const defaultExpiry = defaultHoldExpiry();
  const btn = "rounded border border-divider px-3 py-1 text-xs hover:bg-white";
  const hidden = (name: string, value: string) => <input type="hidden" name={name} value={value} />;

  return (
    <div className="space-y-6">
      <Link href={`/admin/trips/${id}/departures/${depId}`} className="text-sm text-action hover:underline">
        {t.common.back}
      </Link>
      <div>
        <h2 className="text-2xl font-semibold">{W.title}</h2>
        <p className="text-sm text-ink/70">
          <bdi lang="ru">{title}</bdi> · <bdi dir="ltr">{dateRange(dep.start_date, dep.end_date)}</bdi>
        </p>
      </div>
      <Notice t={t} sp={sp} extra={{ repeated: W.repeated }} />

      <section className="grid gap-4 rounded-lg border border-divider bg-white/60 p-4 sm:grid-cols-3">
        <div>
          <p className="text-sm text-ink/70">{W.available}</p>
          <p className="text-3xl font-semibold" data-testid="available">
            {dep.available ?? t.common.unknown}
          </p>
        </div>
        <div>
          <p className="text-sm text-ink/70">{W.held}</p>
          <p className="text-3xl font-semibold">{held}</p>
        </div>
        <div>
          <p className="text-sm text-ink/70">{W.state}</p>
          <p className={`text-xl font-semibold ${full ? "text-red-800" : "text-accent"}`}>{full ? t.deps.full : t.deps.open}</p>
        </div>
        {full && <p className="text-sm text-ink/80 sm:col-span-3">{W.closedNote}</p>}
        <form action={adjustSeatsAction} className="flex flex-wrap items-end gap-2 sm:col-span-3">
          {hidden("departureId", dep.id)}
          {hidden("requestId", randomUUID())}
          {hidden("back", back)}
          <label className="grid gap-1 text-sm">
            <span className="font-medium">{W.adjust}</span>
            <input name="target" type="number" min={0} required defaultValue={dep.available ?? ""} className={`${inputCls} w-28`} />
          </label>
          <button className="rounded border border-divider px-3 py-2 text-sm hover:bg-white">{t.common.save}</button>
          <span className="text-xs text-ink/60">{W.adjustHint}</span>
        </form>
      </section>

      <section className="rounded-lg border border-divider bg-white/60 p-4">
        <h3 className="mb-3 text-lg font-semibold">{W.waiting}</h3>
        {waiting.length === 0 ? (
          <p className="text-sm text-ink/70">{W.empty}</p>
        ) : (
          <ol className="space-y-3">
            {waiting.map((w, i) => (
              <li key={w.id} className="rounded border border-divider bg-white p-3 text-sm" data-testid="waiter">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-ink/60">{i + 1}.</span>
                  <Link href={`/admin/leads/${w.lead_id}`} className="font-semibold text-action hover:underline">
                    <bdi>{w.full_name}</bdi>
                  </Link>
                  <span dir="ltr">{w.phone}</span>
                  <span>
                    {W.places}: <strong>{w.party_size}</strong>
                  </span>
                  <span className="text-ink/70">
                    {W.joined}: {fmtDateTime(w.joined_at, admin.uiLocale)}
                  </span>
                  {w.also_next && <span className="text-xs text-accent">{W.alsoNext}</span>}
                </div>
                {(w.offered_at || w.hold_quantity) && (
                  <div className="mt-1 flex flex-wrap gap-x-4 text-accent">
                    {w.offered_at && (
                      <span>
                        {W.offered}: {w.offered_by_name}, {fmtDateTime(w.offered_at, admin.uiLocale)}
                      </span>
                    )}
                    {w.hold_quantity && w.hold_expires && (
                      <span>
                        {W.holdActive}: {w.hold_quantity} {W.until} {fmtDateTime(w.hold_expires, admin.uiLocale)}
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <form action={markOfferedAction}>
                    {hidden("waitRequestId", w.id)}
                    {hidden("back", back)}
                    <button className={btn}>{W.markOffered}</button>
                  </form>
                  {!w.hold_quantity && (
                    <form action={holdAction} className="flex flex-wrap items-end gap-2">
                      {hidden("waitRequestId", w.id)}
                      {hidden("requestId", randomUUID())}
                      {hidden("back", back)}
                      <label className="grid gap-0.5 text-xs">
                        {W.holdQty}
                        <input name="quantity" type="number" min={1} required defaultValue={Math.min(w.party_size, Math.max(dep.available ?? 1, 1))} className={`${inputCls} w-20 py-1`} />
                      </label>
                      <label className="grid gap-0.5 text-xs">
                        {W.holdUntil}
                        <input name="expiresAt" type="datetime-local" required defaultValue={defaultExpiry} className={`${inputCls} py-1`} />
                      </label>
                      <button className={btn}>{W.hold}</button>
                    </form>
                  )}
                  <form action={registerAction} className="flex items-end gap-2">
                    {hidden("leadId", w.lead_id)}
                    {hidden("departureId", dep.id)}
                    {hidden("requestId", randomUUID())}
                    {hidden("back", back)}
                    <label className="grid gap-0.5 text-xs">
                      {t.leads.travelers}
                      <input name="travelers" type="number" min={1} required defaultValue={w.hold_quantity ?? w.party_size} className={`${inputCls} w-20 py-1`} />
                    </label>
                    <button className="rounded bg-action px-3 py-1 text-xs text-white">{W.register}</button>
                  </form>
                  <form action={removeWaitAction} className="ms-auto flex items-center gap-2">
                    {hidden("waitRequestId", w.id)}
                    {hidden("requestId", randomUUID())}
                    {hidden("back", back)}
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" name="confirm" required /> {W.removeConfirm}
                    </label>
                    <button className={`${btn} text-red-800`}>{W.remove}</button>
                  </form>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-lg border border-divider bg-white/60 p-4">
        <h3 className="mb-3 text-lg font-semibold">{W.registered}</h3>
        {registrations.length === 0 ? (
          <p className="text-sm text-ink/70">{W.noRegistrations}</p>
        ) : (
          <ul className="divide-y divide-divider text-sm">
            {registrations.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-2" data-testid="registration">
                <Link href={`/admin/leads/${r.lead_id}`} className="font-medium text-action hover:underline">
                  <bdi>{r.full_name}</bdi>
                </Link>
                <span>
                  {t.leads.travelers}: <strong>{r.travelers}</strong>
                </span>
                <span className="text-ink/70">
                  {fmtDateTime(r.created_at, admin.uiLocale)} {r.created_by_name}
                </span>
                {r.travelers > 0 && (
                  <form action={changeRegistrationAction} className="ms-auto flex items-center gap-2">
                    {hidden("registrationId", r.id)}
                    {hidden("requestId", randomUUID())}
                    {hidden("back", back)}
                    <label className="sr-only" htmlFor={`reg-${r.id}`}>
                      {t.leads.travelers}
                    </label>
                    <input id={`reg-${r.id}`} name="travelers" type="number" min={0} max={r.travelers} defaultValue={r.travelers} title={W.changeHint} className={`${inputCls} w-20 py-1`} />
                    <button className={btn}>{W.change}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink/60">{W.changeHint}</p>
      </section>
    </div>
  );
}
