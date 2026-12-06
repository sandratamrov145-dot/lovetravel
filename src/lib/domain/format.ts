import type { Locale } from "@/lib/i18n/config";
import type { Currency } from "./types";

const intlLocale: Record<Locale, string> = { en: "en-GB", ru: "ru-RU", he: "he-IL" };

export const formatMoney = (minor: number, currency: Currency, locale: Locale): string =>
  new Intl.NumberFormat(intlLocale[locale], {
    style: "currency",
    currency,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

const asDate = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
};

export const formatDateRange = (start: string, end: string, locale: Locale): string => {
  const fmt = new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return fmt.formatRange(asDate(start), asDate(end));
};

export const formatLocalTime = (local: string, locale: Locale): string =>
  new Intl.DateTimeFormat(intlLocale[locale], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${local}:00Z`));
