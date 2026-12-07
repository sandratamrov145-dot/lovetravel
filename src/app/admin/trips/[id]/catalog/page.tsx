import Notice from "@/components/admin/Notice";
import { getTripCatalog } from "@/lib/admin/catalogStore";
import { adminContext } from "@/lib/admin/context";
import { loadSiteStructure } from "@/lib/content/store";
import type { Category, Destination } from "@/lib/domain/types";
import { setTripCatalogAction } from "../../../catalogActions";

export default async function TripCatalogPage({ params, searchParams }: PageProps<"/admin/trips/[id]/catalog">) {
  const { admin, t } = await adminContext();
  const { id } = await params;
  const sp = await searchParams;
  const [site, current] = await Promise.all([loadSiteStructure(), getTripCatalog(id)]);
  const loc = admin.uiLocale;

  // Indented checkbox tree for categories and destinations.
  const tree = <T extends Category | Destination>(items: T[], name: string, checked: string[]) => {
    const out: { item: T; depth: number }[] = [];
    const walk = (parentId: string | null, depth: number) =>
      items
        .filter((x) => x.parentId === parentId)
        .forEach((x) => {
          out.push({ item: x, depth });
          walk(x.id, depth + 1);
        });
    walk(null, 0);
    return (
      <ul className="space-y-1">
        {out.map(({ item, depth }) => (
          <li key={item.id} style={{ paddingInlineStart: `${depth * 1.5}rem` }}>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={name} value={item.id} defaultChecked={checked.includes(item.id)} />
              {item.name[loc]}
            </label>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <form action={setTripCatalogAction} className="space-y-6">
      <input type="hidden" name="tripId" value={id} />
      <Notice t={t} sp={sp} />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border border-divider bg-white/60 p-4">
          <h2 className="mb-3 text-lg font-semibold">{t.tripCatalog.categories}</h2>
          {tree(site.categories, "categoryIds", current.categoryIds)}
        </section>
        <section className="rounded-lg border border-divider bg-white/60 p-4">
          <h2 className="mb-1 text-lg font-semibold">{t.tripCatalog.destinations}</h2>
          <p className="mb-3 text-xs text-ink/60">{t.tripCatalog.hint}</p>
          {tree(site.destinations, "destinationIds", current.destinationIds)}
        </section>
      </div>
      <button className="rounded-md bg-action px-5 py-2 text-white">{t.common.save}</button>
    </form>
  );
}
