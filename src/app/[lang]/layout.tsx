import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Playfair_Display, Rubik } from "next/font/google";
import "../globals.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { loadSiteStructure, visibleCategories } from "@/lib/data/repository";
import { BRAND_NAME, getDictionary, isLocale, localeDir, locales } from "@/lib/i18n";

// Rubik covers Latin, Cyrillic and Hebrew; Playfair is used for Latin/Cyrillic headings,
// Hebrew headings fall back to Rubik glyph-by-glyph.
const body = Rubik({ subsets: ["latin", "cyrillic", "hebrew"], variable: "--font-body", display: "swap" });
const heading = Playfair_Display({ subsets: ["latin", "cyrillic"], variable: "--font-heading", display: "swap" });

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return {
    title: { default: BRAND_NAME, template: `%s | ${BRAND_NAME}` },
    description: getDictionary(lang).meta.description,
    alternates: {
      languages: Object.fromEntries(locales.map((l) => [l, `/${l}`])),
    },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const categories = visibleCategories((await loadSiteStructure()).categories);

  // lang and dir are set on the initial HTML document (spec §2), not patched on the client.
  return (
    <html lang={lang} dir={localeDir(lang)} className={`${body.variable} ${heading.variable}`}>
      <body className="flex min-h-screen flex-col">
        <a href="#main" className="skip-link">
          {t.nav.skip}
        </a>
        <SiteHeader locale={lang} t={t} categories={categories} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter locale={lang} t={t} />
      </body>
    </html>
  );
}
