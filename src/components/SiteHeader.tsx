import Link from "next/link";
import { BRAND_NAME, type Dictionary, type Locale } from "@/lib/i18n";
import type { Category } from "@/lib/domain/types";
import LanguageSwitcher from "./LanguageSwitcher";
import MegaMenu from "./MegaMenu";
import MobileMenu from "./MobileMenu";

/** Logo is a replaceable asset (spec §2). Until the official file arrives, the brand name is shown as text. */
export default function SiteHeader({ locale, t, categories }: { locale: Locale; t: Dictionary; categories: Category[] }) {
  const p = (path: string) => `/${locale}${path}`;
  // Top-level categories open a wide menu with their sub-categories (order and visibility from the CMS).
  const menus = categories
    .filter((c) => !c.parentId)
    .map((c) => ({
      label: c.name[locale],
      href: p(`/regions/${c.slug}`),
      children: categories.filter((x) => x.parentId === c.id).map((x) => ({ label: x.name[locale], href: p(`/regions/${x.slug}`) })),
    }));
  const items = [
    { href: p("/trips"), label: t.nav.trips },
    { href: p("/blog"), label: t.nav.blog },
    { href: p("/gallery"), label: t.nav.gallery },
    { href: p("/about"), label: t.nav.about },
    { href: p("/contact"), label: t.nav.contact },
  ];

  return (
    <header className="relative border-b border-divider">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href={p("")} className="font-display text-2xl font-semibold tracking-tight" lang="en" dir="ltr">
          {BRAND_NAME}
        </Link>

        <nav aria-label={t.nav.menu} className="hidden lg:block">
          <ul className="flex items-center gap-5">
            {menus.map((m) =>
              m.children.length ? (
                <MegaMenu key={m.href} entry={m} allLabel={t.catalog.allIn(m.label)} />
              ) : (
                <li key={m.href}>
                  <Link href={m.href} className="hover:text-action">
                    {m.label}
                  </Link>
                </li>
              ),
            )}
            {items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} className="hover:text-action">
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link href={p("/search")} className="rounded p-2 hover:bg-divider/50">
            <span className="sr-only">{t.nav.search}</span>
            <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </Link>
          <div className="hidden sm:block">
            <LanguageSwitcher current={locale} label={t.nav.language} />
          </div>
          <MobileMenu
            items={[...menus.flatMap((m) => [{ href: m.href, label: m.label }, ...m.children.map((c) => ({ ...c, nested: true }))]), ...items]}
            openLabel={t.nav.menu}
            closeLabel={t.nav.close}
          />
        </div>
      </div>
      <div className="border-t border-divider px-4 py-2 sm:hidden">
        <LanguageSwitcher current={locale} label={t.nav.language} />
      </div>
    </header>
  );
}
