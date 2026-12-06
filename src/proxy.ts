import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "@/lib/i18n/config";

/**
 * Spec §2 / "שפות ותהליך הפרסום":
 * - A URL with an explicit locale always wins (no redirect, cookie untouched).
 * - A URL without a locale opens in the last language the visitor chose in the switcher
 *   (cookie), otherwise English.
 * - Only the switcher writes the cookie (see LanguageSwitcher), never this proxy.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (isLocale(first)) return NextResponse.next();

  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(saved) ? saved : defaultLocale;

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  url.search = search;
  // 307 so the generic entry point is never cached as a fixed language.
  return NextResponse.redirect(url, 307);
}

export const config = {
  // Skip Next internals, API routes, the admin area and any file with an extension.
  matcher: ["/((?!_next|api|admin|.*\\..*).*)"],
};
