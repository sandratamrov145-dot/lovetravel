import Link from "next/link";
import { BRAND_NAME, type Dictionary, type Locale } from "@/lib/i18n";

/** Footer on every page with a permanent link to the blog (spec "קטגוריות וניווט"). */
export default function SiteFooter({ locale, t }: { locale: Locale; t: Dictionary }) {
  return (
    <footer className="mt-16 border-t border-divider">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm">
        <span>
          © {new Date().getFullYear()}{" "}
          <span lang="en" dir="ltr">
            {BRAND_NAME}
          </span>
          . {t.footer.rights}
        </span>
        <ul className="flex gap-6">
          <li>
            <Link href={`/${locale}/blog`} className="underline-offset-4 hover:underline">
              {t.footer.blog}
            </Link>
          </li>
          <li>
            <Link href={`/${locale}/contact`} className="underline-offset-4 hover:underline">
              {t.nav.contact}
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
