import Notice from "@/components/admin/Notice";
import { adminContext } from "@/lib/admin/context";
import type { AdminDictionary, AdminLocale } from "@/lib/admin/i18n";
import { loadSiteStructure } from "@/lib/content/store";
import type { Destination } from "@/lib/domain/types";
import { deleteDestinationAction, saveDestinationAction } from "../catalogActions";

const input = "w-full rounded border border-divider bg-white px-3 py-2 text-sm";

function DestinationForm({ t, loc, d, all }: { t: AdminDictionary; loc: AdminLocale; d?: Destination; all: Destination[] }) {
  return (
    <form action={saveDestinationAction} className="grid gap-3 md:grid-cols-3">
      {d && <input type="hidden" name="id" value={d.id} />}
      <label className="grid gap-1 text-sm">
        {t.cat.nameHe}
        <input name="name_he" required dir="rtl" defaultValue={d?.name.he} className={input} />
      </label>
      <label className="grid gap-1 text-sm">
        {t.cat.nameRu}
        <input name="name_ru" required dir="ltr" defaultValue={d?.name.ru} className={input} />
      </label>
      <label className="grid gap-1 text-sm">
        {t.cat.nameEn}
        <input name="name_en" required dir="ltr" defaultValue={d?.name.en} className={input} />
      </label>
      <label className="grid gap-1 text-sm">
        {t.dest.kind}
        <select name="kind" defaultValue={d?.kind ?? "city"} className={input}>
          {(["country", "region", "city"] as const).map((k) => (
            <option key={k} value={k}>
              {t.dest.kinds[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        {t.dest.parent}
        <select name="parentId" defaultValue={d?.parentId ?? ""} className={input}>
          <option value="">—</option>
          {all
            .filter((x) => x.id !== d?.id)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name[loc]}
              </option>
            ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-sm">
          {t.dest.lat}
          <input name="lat" type="number" step="any" min={-90} max={90} dir="ltr" defaultValue={d?.lat ?? ""} className={input} />
        </label>
        <label className="grid gap-1 text-sm">
          {t.dest.lng}
          <input name="lng" type="number" step="any" min={-180} max={180} dir="ltr" defaultValue={d?.lng ?? ""} className={input} />
        </label>
      </div>
      <label className="grid gap-1 text-sm md:col-span-3">
        {t.dest.aliases}
        <input name="aliases" dir="auto" defaultValue={d?.aliases.join(", ")} className={input} />
      </label>
      <label className="grid gap-1 text-sm md:col-span-3">
        {t.dest.keywords}
        <input name="keywords" dir="auto" defaultValue={d?.keywords.join(", ")} className={input} />
      </label>
      <p className="text-xs text-ink/60 md:col-span-2">{t.dest.coordsHint}</p>
      <div className="md:text-end">
        <button className="rounded-md bg-action px-4 py-2 text-sm text-white">{d ? t.common.save : t.common.add}</button>
      </div>
    </form>
  );
}

export default async function DestinationsPage({ searchParams }: PageProps<"/admin/destinations">) {
  const { admin, t } = await adminContext();
  const sp = await searchParams;
  const { destinations } = await loadSiteStructure();
  const loc = admin.uiLocale;
  // Tree order: each destination under its parent.
  const ordered: { d: Destination; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    destinations
      .filter((d) => d.parentId === parentId)
      .sort((a, b) => a.name[loc].localeCompare(b.name[loc], loc))
      .forEach((d) => {
        ordered.push({ d, depth });
        walk(d.id, depth + 1);
      });
  };
  walk(null, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{t.dest.title}</h1>
      <p className="text-sm text-ink/70">{t.dest.hint}</p>
      <Notice t={t} sp={sp} />
      <ul className="space-y-2">
        {ordered.map(({ d, depth }) => (
          <li key={d.id} style={{ marginInlineStart: `${depth * 1.5}rem` }}>
            <details className="rounded-lg border border-divider bg-white/60">
              <summary className="flex cursor-pointer flex-wrap items-center gap-3 p-3 text-sm">
                <span className="font-medium">{d.name[loc]}</span>
                <span className="text-ink/60">{t.dest.kinds[d.kind]}</span>
                <span className="text-xs text-ink/50">
                  {d.name.en} · {d.name.ru} · {d.name.he}
                </span>
                {d.lat === null && <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-900">{t.dest.lat}?</span>}
              </summary>
              <div className="space-y-3 border-t border-divider p-3">
                <DestinationForm t={t} loc={loc} d={d} all={destinations} />
                <form action={deleteDestinationAction}>
                  <input type="hidden" name="id" value={d.id} />
                  <button className="rounded border border-red-300 px-3 py-1 text-xs text-red-800 hover:bg-red-50">{t.dest.delete}</button>
                </form>
              </div>
            </details>
          </li>
        ))}
      </ul>
      <section className="rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="mb-3 text-lg font-semibold">{t.dest.new}</h2>
        <DestinationForm t={t} loc={loc} all={destinations} />
      </section>
    </div>
  );
}
