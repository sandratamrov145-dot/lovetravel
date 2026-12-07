import Link from "next/link";
import { notFound } from "next/navigation";
import MoveButtons from "@/components/admin/MoveButtons";
import Notice from "@/components/admin/Notice";
import { listCategoryTrips } from "@/lib/admin/catalogStore";
import { adminContext } from "@/lib/admin/context";
import { listAdminTrips } from "@/lib/admin/store";
import { loadSiteStructure } from "@/lib/content/store";
import { categoryTripAction, deleteCategoryAction, updateCategoryAction } from "../../catalogActions";

export default async function CategoryAdminPage({ params, searchParams }: PageProps<"/admin/categories/[id]">) {
  const { admin, t } = await adminContext();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { categories } = await loadSiteStructure();
  const category = categories.find((c) => c.id === id);
  if (!category) notFound();
  const [inCategory, allTrips] = await Promise.all([listCategoryTrips(id), listAdminTrips()]);
  const loc = admin.uiLocale;
  const input = "rounded border border-divider bg-white px-3 py-2 text-sm";
  const notIn = allTrips.filter((tr) => !inCategory.some((x) => x.trip_id === tr.id));
  const tripForm = (tripId: string) => (
    <>
      <input type="hidden" name="categoryId" value={id} />
      <input type="hidden" name="tripId" value={tripId} />
    </>
  );

  return (
    <div className="space-y-6">
      <Link href="/admin/categories" className="text-sm text-action hover:underline">
        {t.common.back}
      </Link>
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-3xl font-semibold">{category.name[loc]}</h1>
        <a href={`/${loc}/regions/${category.slug}`} target="_blank" className="text-sm text-action hover:underline">
          {t.cat.view} ↗
        </a>
      </div>
      <Notice t={t} sp={sp} />

      <form action={updateCategoryAction} className="grid max-w-3xl gap-3 rounded-lg border border-divider bg-white/60 p-4 md:grid-cols-3">
        <input type="hidden" name="id" value={id} />
        <label className="grid gap-1 text-sm">
          {t.cat.nameHe}
          <input name="name_he" required dir="rtl" defaultValue={category.name.he} className={input} />
        </label>
        <label className="grid gap-1 text-sm">
          {t.cat.nameRu}
          <input name="name_ru" required dir="ltr" defaultValue={category.name.ru} className={input} />
        </label>
        <label className="grid gap-1 text-sm">
          {t.cat.nameEn}
          <input name="name_en" required dir="ltr" defaultValue={category.name.en} className={input} />
        </label>
        <label className="grid gap-1 text-sm">
          {t.cat.parent}
          <select name="parentId" defaultValue={category.parentId ?? ""} className={input}>
            <option value="">{t.cat.none}</option>
            {categories
              .filter((c) => c.id !== id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name[loc]}
                </option>
              ))}
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="visible" defaultChecked={category.visible} />
          {t.cat.visible}
        </label>
        <div className="self-end text-xs text-ink/60" dir="ltr">
          /{category.slug}
        </div>
        <div>
          <button className="rounded-md bg-action px-4 py-2 text-white">{t.common.save}</button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t.cat.trips}</h2>
        <p className="text-sm text-ink/70">{t.cat.tripsHint}</p>
        {inCategory.length === 0 ? (
          <p className="text-sm text-ink/60">{t.cat.noTrips}</p>
        ) : (
          <ul className="divide-y divide-divider rounded-lg border border-divider bg-white/60">
            {inCategory.map((row, i) => {
              const prev = inCategory[i - 1];
              const next = inCategory[i + 1];
              return (
                <li key={row.trip_id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                  <form action={categoryTripAction}>
                    {tripForm(row.trip_id)}
                    <MoveButtons
                      t={t}
                      name="op"
                      up="up"
                      down="down"
                      first={!prev || prev.pinned !== row.pinned}
                      last={!next || next.pinned !== row.pinned}
                    />
                  </form>
                  <Link href={`/admin/trips/${row.trip_id}`} className="font-medium text-action hover:underline" lang="ru">
                    {row.title || row.slug}
                  </Link>
                  {row.pinned && <span className="rounded bg-accent/15 px-2 py-0.5 text-xs text-accent">📌 {t.cat.pinned}</span>}
                  <form action={categoryTripAction} className="ms-auto flex gap-2">
                    {tripForm(row.trip_id)}
                    <button name="op" value={row.pinned ? "unpin" : "pin"} className="rounded border border-divider px-2 py-1 text-xs hover:bg-white">
                      {row.pinned ? t.cat.unpin : t.cat.pin}
                    </button>
                    <button name="op" value="remove" className="rounded border border-divider px-2 py-1 text-xs hover:bg-white">
                      {t.common.remove}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        {notIn.length > 0 && (
          <form action={categoryTripAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="categoryId" value={id} />
            <input type="hidden" name="op" value="add" />
            <label className="grid gap-1 text-sm">
              {t.cat.addTrip}
              <select name="tripId" required className={input} defaultValue="">
                <option value="" disabled>
                  {t.cat.chooseTrip}
                </option>
                {notIn.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.title || tr.slug}
                  </option>
                ))}
              </select>
            </label>
            <button className="rounded-md border border-action px-3 py-2 text-sm text-action hover:bg-white">{t.common.add}</button>
          </form>
        )}
      </section>

      <form action={deleteCategoryAction} className="flex flex-wrap items-center gap-3 border-t border-divider pt-4">
        <input type="hidden" name="id" value={id} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="confirm" required />
          {t.cat.confirmDelete}
        </label>
        <button className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50">{t.cat.delete}</button>
      </form>
    </div>
  );
}
