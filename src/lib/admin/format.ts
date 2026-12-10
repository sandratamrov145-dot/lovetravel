// Admin date/time display. Times are shown in the business time zone (Asia/Jerusalem).

import type { AdminLocale } from "./i18n";

export const BUSINESS_TZ = "Asia/Jerusalem";

export const fmtDateTime = (d: Date | string, locale: AdminLocale) =>
  new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "ru-RU", {
    timeZone: BUSINESS_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));

/** "YYYY-MM-DDTHH:mm" wall-clock time in the business zone, for datetime-local inputs. */
export function localInputValue(d: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export const dateRange = (start: string | null, end: string | null) => (start && end ? `${start} → ${end}` : start ?? "—");

/** Default expiry offered for a seat hold: 48 hours from now, as a business-zone input value. */
export const defaultHoldExpiry = () => localInputValue(new Date(Date.now() + 48 * 3600_000));
