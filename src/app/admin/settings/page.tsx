import MoveButtons from "@/components/admin/MoveButtons";
import Notice from "@/components/admin/Notice";
import { getSearchAdminSettings } from "@/lib/admin/catalogStore";
import { adminContext } from "@/lib/admin/context";
import { listAdminTrips } from "@/lib/admin/store";
import { loadSiteStructure } from "@/lib/content/store";
import { db } from "@/lib/db";
import { saveRateAction, saveSearchSettingsAction, suggestionAction } from "../catalogActions";
import { saveContactSettingsAction } from "../leadActions";

export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  const { admin, t } = await adminContext();
  const sp = await searchParams;
  const [s, site, trips, [contact]] = await Promise.all([
    getSearchAdminSettings(),
    loadSiteStructure(),
    listAdminTrips(),
    db()<{ notify_primary_email: string | null; notify_extra_email: string | null; whatsapp_number: string | null; contact_email: string | null }[]>`
      select notify_primary_email, notify_extra_email, whatsapp_number, contact_email from site_settings`,
  ]);
  const loc = admin.uiLocale;
  const input = "rounded border border-divider bg-white px-3 py-2 text-sm";
  const destName = new Map(site.destinations.map((d) => [d.id, d.name[loc]]));
  const tripName = new Map(trips.map((tr) => [tr.id, tr.title || tr.slug]));

  const suggestions = ({
    title,
    area,
    items,
    options,
    names,
  }: {
    title: string;
    area: "search_destinations" | "search_trips";
    items: { id: string; ref_id: string }[];
    options: { id: string; label: string }[];
    names: Map<string, string>;
  }) => (
    <section className="space-y-2 rounded-lg border border-divider bg-white/60 p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ol className="space-y-1">
        {items.map((it, i) => (
          <li key={it.id}>
            <form action={suggestionAction} className="flex items-center gap-2 text-sm">
              <input type="hidden" name="id" value={it.id} />
              <MoveButtons t={t} name="op" up="up" down="down" first={i === 0} last={i === items.length - 1} />
              <span className="flex-1">{names.get(it.ref_id) ?? "?"}</span>
              <button name="op" value="remove" className="rounded border border-divider px-2 py-1 text-xs hover:bg-white">
                {t.common.remove}
              </button>
            </form>
          </li>
        ))}
      </ol>
      <form action={suggestionAction} className="flex gap-2">
        <input type="hidden" name="op" value="add" />
        <input type="hidden" name="area" value={area} />
        <select name="refId" required defaultValue="" className={`${input} flex-1`}>
          <option value="" disabled>
            {t.settings.choose}
          </option>
          {options
            .filter((o) => !items.some((it) => it.ref_id === o.id))
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
        </select>
        <button className="rounded-md border border-action px-3 py-2 text-sm text-action hover:bg-white">{t.common.add}</button>
      </form>
    </section>
  );

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{t.settings.title}</h1>
      <Notice t={t} sp={sp} />

      <section className="max-w-2xl space-y-3 rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="text-lg font-semibold">{t.settings.contactTitle}</h2>
        <p className="text-sm text-ink/70">{t.settings.notifyHint}</p>
        <form action={saveContactSettingsAction} className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["notifyPrimary", t.settings.notifyPrimary, contact?.notify_primary_email, "email"],
              ["notifyExtra", t.settings.notifyExtra, contact?.notify_extra_email, "email"],
              ["whatsapp", t.settings.whatsapp, contact?.whatsapp_number, "tel"],
              ["contactEmail", t.settings.contactEmail, contact?.contact_email, "email"],
            ] as const
          ).map(([name, label, value, type]) => (
            <label key={name} className="grid gap-1 text-sm">
              {label}
              <input name={name} type={type} dir="ltr" defaultValue={value ?? ""} className={input} />
            </label>
          ))}
          <div className="sm:col-span-2">
            <button className="rounded-md bg-action px-4 py-2 text-sm text-white">{t.common.save}</button>
          </div>
        </form>
      </section>

      <h2 className="pt-2 text-2xl font-semibold">{t.settings.searchTitle}</h2>

      <section className="max-w-2xl space-y-3 rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="text-lg font-semibold">{t.settings.thresholds}</h2>
        <p className="text-sm text-ink/70">{t.settings.thresholdsHint}</p>
        <form action={saveSearchSettingsAction} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            {t.settings.maxKm}
            <input name="maxDistanceKm" type="number" min={0} max={20000} dir="ltr" defaultValue={s.maxDistanceKm ?? ""} className={input} />
          </label>
          <label className="grid gap-1 text-sm">
            {t.settings.maxWeeks}
            <input name="maxWeekShift" type="number" min={0} max={52} dir="ltr" defaultValue={s.maxWeekShift ?? ""} className={input} />
          </label>
          <button className="rounded-md bg-action px-4 py-2 text-sm text-white">{t.common.save}</button>
        </form>
      </section>

      <section className="max-w-2xl space-y-3 rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="text-lg font-semibold">{t.settings.rates}</h2>
        <p className="text-sm text-ink/70">{t.settings.ratesHint}</p>
        {(["USD", "EUR"] as const).map((cur) => {
          const r = s.rates.find((x) => x.currency === cur);
          return (
            <form key={cur} action={saveRateAction} className="flex flex-wrap items-center gap-3 text-sm">
              <input type="hidden" name="currency" value={cur} />
              <label className="flex items-center gap-2" dir="ltr">
                1 {cur} =
                <input name="toIls" type="number" step="0.0001" min="0.0001" required defaultValue={r ? Number(r.to_ils) : ""} className={`${input} w-28`} />
                ILS
              </label>
              <span className="text-xs text-ink/60">{r ? t.settings.rateDate(r.rate_date) : t.settings.noRate}</span>
              <button className="rounded border border-divider px-3 py-1 text-xs hover:bg-white">{t.common.save}</button>
            </form>
          );
        })}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {suggestions({
          title: t.settings.suggestedDest,
          area: "search_destinations",
          items: s.suggestions.destinations,
          options: site.destinations.map((d) => ({ id: d.id, label: d.name[loc] })),
          names: destName,
        })}
        {suggestions({
          title: t.settings.recommendedTrips,
          area: "search_trips",
          items: s.suggestions.trips,
          options: trips.map((tr) => ({ id: tr.id, label: tr.title || tr.slug })),
          names: tripName,
        })}
      </div>
    </div>
  );
}
