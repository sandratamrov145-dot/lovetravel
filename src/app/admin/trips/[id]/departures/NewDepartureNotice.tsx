import { adminContext } from "@/lib/admin/context";
import { dateRange, fmtDateTime } from "@/lib/admin/format";
import { interestedInTrip, newDeparturePreview } from "@/lib/admin/leadsStore";
import { noticeTexts } from "@/lib/admin/noticeTexts";
import type { Locale } from "@/lib/i18n/config";
import { sendNoticeAction } from "../../../leadActions";

/**
 * "כשייפתח מועד חדש": choose who among the people interested in this trip gets an update,
 * preview the message in each of their languages, and send (only to those who left an email).
 */
export default async function NewDepartureNotice({
  tripId,
  departures,
  selected,
}: {
  tripId: string;
  departures: { id: string; published: boolean; start_date: string | null; end_date: string | null }[];
  selected?: string;
}) {
  const { t, admin } = await adminContext();
  const N = t.notice;
  const people = await interestedInTrip(tripId);
  const published = departures.filter((d) => d.published && d.start_date);
  const dep = published.find((d) => d.id === selected);
  const texts = dep ? await noticeTexts(tripId, dep.id).catch(() => null) : null;
  const langs = [...new Set(people.map((p) => p.locale))] as Locale[];

  return (
    <section className="rounded-lg border border-divider bg-white/60 p-4" id="notice">
      <h2 className="text-lg font-semibold">{N.title}</h2>
      <p className="mb-3 text-sm text-ink/70">{N.intro}</p>
      {people.length === 0 ? (
        <p className="text-sm text-ink/70">{N.none}</p>
      ) : (
        <>
          <form method="get" action="#notice" className="mb-4 flex flex-wrap items-end gap-2 text-sm">
            <label className="grid gap-1">
              <span className="font-medium">{N.choose}</span>
              <select name="departureId" defaultValue={dep?.id ?? ""} className="rounded border border-divider bg-white px-3 py-2">
                <option value="">—</option>
                {published.map((d) => (
                  <option key={d.id} value={d.id}>
                    {dateRange(d.start_date, d.end_date)}
                  </option>
                ))}
              </select>
            </label>
            <button className="rounded border border-divider px-3 py-2 hover:bg-white">{N.preview}</button>
            <span className="text-xs text-ink/60">{N.onlyPublished}</span>
          </form>

          <form action={sendNoticeAction} className="space-y-4">
            <input type="hidden" name="tripId" value={tripId} />
            <input type="hidden" name="departureId" value={dep?.id ?? ""} />
            <ul className="divide-y divide-divider rounded border border-divider bg-white text-sm">
              {people.map((p) => (
                <li key={p.lead_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-2">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="leadId" value={p.lead_id} defaultChecked={!p.notified} />
                    <bdi>{p.full_name}</bdi>
                  </label>
                  <span dir="ltr" className="text-ink/70">
                    {p.email}
                  </span>
                  <span className="text-xs">{t.leads.kinds[p.reason]}</span>
                  <span className="text-xs text-ink/60">
                    {p.locale} · {fmtDateTime(p.joined_at, admin.uiLocale)}
                  </span>
                  {p.notified && <span className="text-xs text-accent">{N.notified}</span>}
                </li>
              ))}
            </ul>

            {texts && (
              <div className="grid gap-3 md:grid-cols-2">
                {langs.map((l) => {
                  const mail = newDeparturePreview({ fullName: "…", ...texts[l] }, l);
                  return (
                    <div key={l} className="rounded border border-divider bg-page p-3 text-sm" lang={l} dir={l === "he" ? "rtl" : "ltr"}>
                      <p className="text-xs uppercase text-ink/60">{l}</p>
                      <p className="font-semibold">{mail.subject}</p>
                      <p className="mt-1 whitespace-pre-wrap">{mail.text}</p>
                    </div>
                  );
                })}
              </div>
            )}
            <button disabled={!texts} className="rounded-md bg-action px-4 py-2 text-white disabled:opacity-40">
              {N.send}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
