import type { Metadata } from "next";
import Link from "next/link";
import { Rubik } from "next/font/google";
import "../globals.css";
import { getAdmin } from "@/lib/admin/auth";
import { adminDictionaries, adminDir } from "@/lib/admin/i18n";
import { logout, setUiLocale } from "./actions";

const font = Rubik({ subsets: ["latin", "cyrillic", "hebrew"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = { title: "Love Travel · Admin", robots: { index: false, follow: false } };

// Admin area has its own root layout. Its language is each admin's personal choice (he/ru).
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdmin();
  const locale = admin?.uiLocale ?? "he";
  const t = adminDictionaries[locale];

  return (
    <html lang={locale} dir={adminDir(locale)} className={font.variable}>
      <body className="min-h-screen">
        {admin && (
          <header className="border-b border-divider bg-white/70">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
              <Link href="/admin/trips" className="font-semibold" lang="en" dir="ltr">
                Love Travel
              </Link>
              <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {(
                  [
                    ["/admin/leads", t.nav.leads],
                    ["/admin/trips", t.nav.trips],
                    ["/admin/categories", t.nav.categories],
                    ["/admin/destinations", t.nav.destinations],
                    ["/admin/hotels", t.nav.hotels],
                    ["/admin/glossary", t.nav.glossary],
                    ["/admin/settings", t.nav.settings],
                  ] as const
                ).map(([href, label]) => (
                  <Link key={href} href={href} className="hover:text-action">
                    {label}
                  </Link>
                ))}
                <a href="/" target="_blank" className="hover:text-action">
                  {t.nav.site} ↗
                </a>
              </nav>
              <div className="ms-auto flex items-center gap-3 text-sm">
                <form action={setUiLocale} className="flex items-center gap-1" aria-label={t.uiLanguage}>
                  {(["he", "ru"] as const).map((l) => (
                    <button
                      key={l}
                      name="locale"
                      value={l}
                      aria-pressed={l === locale}
                      className={`rounded px-2 py-1 ${l === locale ? "bg-action text-white" : "hover:bg-divider/50"}`}
                    >
                      {l === "he" ? "עברית" : "Русский"}
                    </button>
                  ))}
                </form>
                <span>{admin.displayName}</span>
                <form action={logout}>
                  <button className="underline underline-offset-4">{t.nav.logout}</button>
                </form>
              </div>
            </div>
          </header>
        )}
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
