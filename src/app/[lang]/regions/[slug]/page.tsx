import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CardGrid from "@/components/catalog/CardGrid";
import SortControls from "@/components/catalog/SortControls";
import { loadCatalog, loadSiteStructure, visibleCategories } from "@/lib/data/repository";
import { categoryOrder, parsePriceKind, parseSort, sortCards } from "@/lib/domain/catalog";
import { getDictionary, isLocale, locales } from "@/lib/i18n";

type Props = PageProps<"/[lang]/regions/[slug]">;

async function load(props: Props) {
  const { lang, slug } = await props.params;
  if (!isLocale(lang)) notFound();
  const site = await loadSiteStructure();
  const visible = visibleCategories(site.categories);
  const category = visible.find((c) => c.slug === slug);
  if (!category) notFound();
  return { lang, site, visible, category };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, category } = await load(props);
  return {
    title: category.name[lang],
    alternates: {
      canonical: `/${lang}/regions/${category.slug}`,
      languages: Object.fromEntries(locales.map((l) => [l, `/${l}/regions/${category.slug}`])),
    },
  };
}

// Category page: the trips the admins assigned to this category, pinned first and then
// in this category's manual order, unless the visitor picks a sort.
export default async function CategoryPage(props: Props) {
  const { lang, site, visible, category } = await load(props);
  const sp = await props.searchParams;
  const t = getDictionary(lang);
  const catalog = await loadCatalog();
  const sort = parseSort(sp.sort);
  const priceKind = parsePriceKind(sp.price);
  const ordered = categoryOrder(
    catalog.map((e) => ({ ...e, tripId: e.trip.id })),
    site.tripCategories,
    category.id,
  );
  const entries = sortCards(ordered, sort, priceKind, site.fxToIls);
  const children = visible.filter((c) => c.parentId === category.id);
  const parent = visible.find((c) => c.id === category.parentId);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div>
        {parent && (
          <Link href={`/${lang}/regions/${parent.slug}`} className="text-sm text-action hover:underline">
            {parent.name[lang]}
          </Link>
        )}
        <h1 className="font-display text-4xl font-semibold">{category.name[lang]}</h1>
      </div>
      {children.length > 0 && (
        <nav aria-label={t.catalog.subcategories}>
          <ul className="flex flex-wrap gap-2">
            {children.map((c) => (
              <li key={c.id}>
                <Link href={`/${lang}/regions/${c.slug}`} className="inline-block rounded-full border border-divider bg-white/70 px-4 py-1.5 text-sm hover:border-action hover:text-action">
                  {c.name[lang]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <SortControls t={t} sort={sort} priceKind={priceKind} action={`/${lang}/regions/${category.slug}`} />
      <CardGrid entries={entries} locale={lang} t={t} />
    </div>
  );
}
