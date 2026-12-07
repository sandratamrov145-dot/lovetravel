import Link from "next/link";
import { Fragment } from "react";
import MoveButtons from "@/components/admin/MoveButtons";
import Notice from "@/components/admin/Notice";
import { adminContext } from "@/lib/admin/context";
import { loadSiteStructure } from "@/lib/content/store";
import type { Category } from "@/lib/domain/types";
import { createCategoryAction, moveCategoryAction } from "../catalogActions";

export default async function CategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  const { admin, t } = await adminContext();
  const sp = await searchParams;
  const { categories, tripCategories } = await loadSiteStructure();
  const loc = admin.uiLocale;
  const children = (parentId: string | null) => categories.filter((c) => c.parentId === parentId).sort((a, b) => a.order - b.order);
  const count = (id: string) => tripCategories.filter((l) => l.categoryId === id).length;
  const input = "rounded border border-divider bg-white px-3 py-2 text-sm";

  const row = (c: Category, depth: number, first: boolean, last: boolean): React.ReactNode => (
    <Fragment key={c.id}>
      <li className="flex items-center gap-3 py-2" style={{ paddingInlineStart: `${depth * 1.5}rem` }}>
        <form action={moveCategoryAction}>
          <input type="hidden" name="id" value={c.id} />
          <MoveButtons t={t} name="dir" up="up" down="down" first={first} last={last} />
        </form>
        <Link href={`/admin/categories/${c.id}`} className="font-medium text-action hover:underline">
          {c.name[loc]}
        </Link>
        <span className="text-xs text-ink/50" dir="ltr">
          /{c.slug}
        </span>
        {!c.visible && <span className="rounded bg-ink/10 px-2 py-0.5 text-xs">{t.cat.hidden}</span>}
        <span className="ms-auto text-sm text-ink/60">
          {t.trips.title}: {count(c.id)}
        </span>
      </li>
      {children(c.id).map((k, i, arr) => row(k, depth + 1, i === 0, i === arr.length - 1))}
    </Fragment>
  );

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{t.cat.title}</h1>
      <p className="text-sm text-ink/70">{t.cat.hint}</p>
      <Notice t={t} sp={sp} extra={{ deleted: t.cat.deleted }} />
      <ul className="divide-y divide-divider rounded-lg border border-divider bg-white/60 px-3">
        {children(null).map((c, i, arr) => row(c, 0, i === 0, i === arr.length - 1))}
      </ul>

      <section className="max-w-2xl rounded-lg border border-divider bg-white/60 p-4">
        <h2 className="mb-3 text-lg font-semibold">{t.cat.new}</h2>
        <form action={createCategoryAction} className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            {t.cat.nameHe}
            <input name="name_he" required dir="rtl" lang="he" className={input} />
          </label>
          <label className="grid gap-1 text-sm">
            {t.cat.nameRu}
            <input name="name_ru" required dir="ltr" lang="ru" className={input} />
          </label>
          <label className="grid gap-1 text-sm">
            {t.cat.nameEn}
            <input name="name_en" required dir="ltr" lang="en" className={input} />
          </label>
          <label className="grid gap-1 text-sm">
            {t.cat.slug}
            <input name="slug" required dir="ltr" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="christmas" className={input} />
          </label>
          <label className="grid gap-1 text-sm">
            {t.cat.parent}
            <select name="parentId" className={input}>
              <option value="">{t.cat.none}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name[loc]}
                </option>
              ))}
            </select>
          </label>
          <div className="self-end">
            <button className="rounded-md bg-action px-4 py-2 text-white">{t.cat.create}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
