"use client";

import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, localeNames, locales, type Locale } from "@/lib/i18n/config";

/** Persist the explicit choice for one year. Only the switcher calls this. */
function savePreferredLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Switches to the parallel page in another language, keeping the path and the query
 * (so a selected ?departure= stays selected). Only an explicit choice here updates
 * the saved preference cookie (spec "שפות ותהליך הפרסום").
 */
export default function LanguageSwitcher({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const rest = pathname.replace(/^\/(en|ru|he)(?=\/|$)/, "");

  const choose = (e: React.MouseEvent<HTMLAnchorElement>, locale: Locale) => {
    e.preventDefault();
    savePreferredLocale(locale);
    router.push(`/${locale}${rest}${window.location.search}`);
  };

  return (
    <nav aria-label={label}>
      <ul className="flex items-center gap-1 text-sm">
        {locales.map((l) => (
          <li key={l}>
            <a
              href={`/${l}${rest}`}
              hrefLang={l}
              lang={l}
              aria-current={l === current ? "true" : undefined}
              onClick={(e) => choose(e, l)}
              className={`rounded px-2 py-1 ${
                l === current ? "bg-action text-white" : "text-ink hover:bg-divider/50"
              }`}
            >
              {localeNames[l]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
