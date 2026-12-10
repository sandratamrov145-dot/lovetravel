import Link from "next/link";
import Notice from "@/components/admin/Notice";
import { inputCls } from "@/components/admin/fields";
import { adminContext } from "@/lib/admin/context";
import { dateRange } from "@/lib/admin/format";
import { tripOptions } from "@/lib/admin/leadsStore";
import { createLeadAction } from "../../leadActions";

/**
 * "הוספת פנייה": a lead that arrived outside the site forms (WhatsApp, Facebook, phone…).
 * It can be tied to a trip, a departure, or a waiting list, and joins the shared list.
 */
export default async function NewLeadPage({ searchParams }: PageProps<"/admin/leads/new">) {
  const { t } = await adminContext();
  const sp = await searchParams;
  const trips = await tripOptions();
  const L = t.leads;
  const field = (label: string, input: React.ReactNode) => (
    <label className="grid gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {input}
    </label>
  );

  return (
    <div className="max-w-3xl space-y-5">
      <Link href="/admin/leads" className="text-sm text-action hover:underline">
        {t.common.back}
      </Link>
      <h1 className="text-3xl font-semibold">{L.newTitle}</h1>
      <Notice t={t} sp={sp} />
      <form action={createLeadAction} className="grid gap-4 rounded-lg border border-divider bg-white/60 p-4 sm:grid-cols-2">
        {field(
          L.source,
          <select name="source" required defaultValue="whatsapp" className={inputCls}>
            {(["whatsapp", "facebook", "phone", "email", "other"] as const).map((s) => (
              <option key={s} value={s}>
                {L.sources[s]}
              </option>
            ))}
          </select>,
        )}
        {field(
          L.kind,
          <select name="kind" required defaultValue="manual" className={inputCls}>
            {(["manual", "waitlist", "notify_open", "next_departure"] as const).map((k) => (
              <option key={k} value={k}>
                {L.kinds[k]}
              </option>
            ))}
          </select>,
        )}
        {field(L.name, <input name="fullName" required maxLength={120} className={inputCls} dir="auto" />)}
        {field(L.phone, <input name="phone" type="tel" required dir="ltr" className={inputCls} />)}
        {field(L.email, <input name="email" type="email" dir="ltr" className={inputCls} />)}
        {field(
          L.locale,
          <select name="locale" defaultValue="he" className={inputCls}>
            <option value="he">עברית</option>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>,
        )}
        {field(
          L.trip,
          <select name="tripId" defaultValue="" className={inputCls}>
            <option value="">{L.noTrip}</option>
            {trips.map((tr) => (
              <option key={tr.id} value={tr.id} lang="ru">
                {tr.title}
              </option>
            ))}
          </select>,
        )}
        {field(
          L.departure,
          <select name="departureId" defaultValue="" className={inputCls}>
            <option value="">—</option>
            {trips.map((tr) => (
              <optgroup key={tr.id} label={tr.title}>
                {tr.departures.map((d) => (
                  <option key={d.id} value={d.id}>
                    {dateRange(d.start_date, d.end_date)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>,
        )}
        {field(L.party, <input name="partySize" type="number" min={1} className={inputCls} />)}
        <fieldset className="grid gap-2 text-sm">
          <legend className="font-medium">{t.wait.title}</legend>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="waitThis" /> {L.waitThis}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="waitNext" /> {L.waitNext}
          </label>
        </fieldset>
        <div className="sm:col-span-2">{field(L.message, <textarea name="message" rows={4} className={inputCls} dir="auto" />)}</div>
        <div className="sm:col-span-2">
          <button className="rounded-md bg-action px-4 py-2 text-white">{t.common.save}</button>
        </div>
      </form>
    </div>
  );
}
