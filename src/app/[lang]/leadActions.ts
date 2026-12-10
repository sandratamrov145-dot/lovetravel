"use server";

// Public form submission (spec "טפסים וניהול פניות", §6 POST /api/leads).
// Validates on the server, checks that the trip/departure are published and belong together,
// saves one lead (+ waiting-list intents + email jobs), and returns the on-screen confirmation
// in the form's language.

import { after } from "next/server";
import { headers } from "next/headers";
import { hasDatabase } from "@/lib/db";
import { loadCatalog } from "@/lib/data/repository";
import { resolveTrip, upcomingDepartures } from "@/lib/domain/resolve";
import { formatDateRange } from "@/lib/domain/format";
import { isLocale, type Locale } from "@/lib/i18n";
import { confirmPayload, saveLead } from "@/lib/leads/store";
import { createRateLimiter, validateLead, type FieldError } from "@/lib/leads/validate";
import { travelerConfirmLines } from "@/lib/mail/templates";

export type LeadFormState =
  | null
  | { status: "ok"; lines: string[]; emailSent: boolean }
  | {
      status: "error";
      errors: Partial<Record<string, FieldError>>;
      formError?: "rateLimited" | "generic" | "check";
      /** What the visitor typed, so the form keeps it after an error. */
      values: Record<string, string>;
    };

const KEEP = ["fullName", "phone", "email", "preferredChannel", "message", "partySize", "departureId", "wantsThisDeparture", "wantsNextDeparture"];

// 5 submissions per 10 minutes per address (LEAD_RATE_LIMIT overrides, e.g. for test runs).
const allow = createRateLimiter(Number(process.env.LEAD_RATE_LIMIT) || 5, 10 * 60_000);

export async function submitLead(_prev: LeadFormState, form: FormData): Promise<LeadFormState> {
  const raw = Object.fromEntries(form.entries());
  const values = Object.fromEntries(KEEP.filter((k) => typeof raw[k] === "string").map((k) => [k, String(raw[k]).slice(0, 4000)]));
  // Honeypot: a hidden field people never fill. Pretend success, store nothing.
  if (typeof raw.website === "string" && raw.website.trim()) return { status: "ok", lines: [], emailSent: false };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  if (!allow(ip)) return { status: "error", errors: {}, formError: "rateLimited", values };

  const lang: Locale = typeof raw.lang === "string" && isLocale(raw.lang) ? raw.lang : "en";
  const v = validateLead(raw);
  if (!v.ok) return { status: "error", errors: v.errors, formError: "check", values };
  const lead = v.lead;

  // The trip must be published; a departure must be an upcoming one of that same trip.
  let tripTitle: string | null = null;
  let dates: string | null = null;
  if (lead.tripId) {
    const entry = (await loadCatalog()).find((e) => e.trip.id === lead.tripId);
    if (!entry) {
      lead.tripId = null;
      lead.departureId = null;
    } else {
      const dep = lead.departureId ? upcomingDepartures(entry.departures).find((d) => d.id === lead.departureId) ?? null : null;
      if (lead.departureId && !dep) {
        if (lead.kind === "waitlist" && lead.wantsThisDeparture) {
          return { status: "error", errors: { departureId: "chooseDeparture" }, formError: "check", values };
        }
        lead.departureId = null;
      }
      const r = resolveTrip(entry.trip, dep, entry.hotels, lang);
      tripTitle = r.title;
      dates = dep ? formatDateRange(dep.startDate, dep.endDate, lang) : null;
    }
  }
  if ((lead.kind === "waitlist" || lead.kind === "notify_open") && !lead.tripId) {
    return { status: "error", errors: {}, formError: "generic", values };
  }

  try {
    await saveLead(lead, { locale: lang, tripTitle, dates });
  } catch (e) {
    console.error("lead save failed", e);
    return { status: "error", errors: {}, formError: "generic", values };
  }

  if (hasDatabase()) {
    after(async () => {
      const { processOutbox } = await import("@/lib/mail/outbox");
      await processOutbox().catch((e) => console.error("outbox", e));
    });
  }

  return {
    status: "ok",
    lines: travelerConfirmLines(confirmPayload(lead, { locale: lang, tripTitle, dates }), lang),
    emailSent: !!lead.email,
  };
}
