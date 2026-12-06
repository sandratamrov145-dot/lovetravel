// Locale configuration shared by the proxy, layouts and client components.
// Spec §2: every public route is prefixed with en | ru | he. Default is en.

export const locales = ["en", "ru", "he"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/** Cookie that stores the last language the visitor chose explicitly in the switcher. */
export const LOCALE_COOKIE = "lt_locale";

export const isLocale = (value: string | undefined | null): value is Locale =>
  !!value && (locales as readonly string[]).includes(value);

export const localeDir = (locale: Locale): "rtl" | "ltr" => (locale === "he" ? "rtl" : "ltr");

/** Language names are always shown in their own language in the switcher. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  ru: "Русский",
  he: "עברית",
};

/** Brand name — must render exactly like this in every language (spec: Love Travel). */
export const BRAND_NAME = "Love Travel";
