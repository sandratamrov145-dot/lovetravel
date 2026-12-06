"use server";

// Admin server actions. Each one checks the admin session and validates its input,
// because server actions can be called directly with a POST request.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ADMIN_COOKIE, devLoginAllowed, requireAdmin, sessionValue } from "@/lib/admin/auth";
import * as store from "@/lib/admin/store";
import { ConflictError, ValidationError } from "@/lib/admin/store";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

/** Public pages read published data; refresh them after anything that changes what visitors see. */
const refreshSite = () => revalidatePath("/", "layout");

const fail = (err: unknown): ActionResult => {
  if (err instanceof ConflictError) return { ok: false, error: "conflict" };
  if (err instanceof ValidationError) return { ok: false, error: err.message };
  if (err instanceof z.ZodError) return { ok: false, error: "invalid" };
  console.error(err);
  return { ok: false, error: "unexpected" };
};

const back = (path: string, params: Record<string, string>) => redirect(`${path}?${new URLSearchParams(params)}`);

// ───────── session ─────────

export async function devLogin(formData: FormData) {
  if (!devLoginAllowed()) throw new Error("Development login is disabled");
  const id = z.string().uuid().parse(formData.get("adminId"));
  const admins = await store.listAdmins();
  if (!admins.some((a) => a.id === id)) throw new Error("Unknown admin");
  (await cookies()).set(ADMIN_COOKIE, sessionValue(id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  redirect("/admin/trips");
}

export async function logout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}

export async function setUiLocale(formData: FormData) {
  const admin = await requireAdmin();
  await store.setAdminLocale(admin.id, z.enum(["he", "ru"]).parse(formData.get("locale")));
  revalidatePath("/admin", "layout");
}

// ───────── trips ─────────

export async function createTripAction(formData: FormData) {
  const admin = await requireAdmin();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const title = String(formData.get("title") ?? "").trim();
  let id: string;
  try {
    id = await store.createTrip(slug, title, admin.id);
  } catch (err) {
    const r = fail(err);
    back("/admin/trips", { error: r.ok ? "" : r.error });
    return;
  }
  redirect(`/admin/trips/${id}`);
}

const text = z.string().max(20000);
const TextItem = z.object({ id: z.string().min(1).max(64), text });
const TripContent = z.object({
  slug: z.string().max(120),
  status: z.enum(["planning", "active"]),
  doc: z.object({
    title: text,
    summary: text,
    description: text,
    seasonEstimate: text,
    guideLanguage: text,
    groupSize: text,
    walkingNote: text,
    paymentTerms: text,
    included: z.array(TextItem).max(100),
    extras: z.array(TextItem).max(100),
    heroImageUrl: z.string().max(2000),
    walkingLevel: z.enum(["easy", "moderate", "challenging"]),
    flightsIncluded: z.boolean().nullable(),
    days: z
      .array(z.object({ id: z.string().min(1).max(64), destination: text, highlight: text, body: text }))
      .max(120),
    stays: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          hotelId: z.string().uuid(),
          town: text,
          nights: z.number().int().min(1).max(365),
        }),
      )
      .max(60),
  }),
});

export async function saveTripContentAction(tripId: string, input: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const parsed = TripContent.parse(input);
    await store.saveTripContent(z.string().uuid().parse(tripId), parsed, admin.id);
    revalidatePath(`/admin/trips/${tripId}`, "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// ───────── departures ─────────

export async function createDepartureAction(formData: FormData) {
  await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const depId = await store.createDeparture(tripId);
  redirect(`/admin/trips/${tripId}/departures/${depId}`);
}

export async function duplicateDepartureAction(formData: FormData) {
  const admin = await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const depId = z.string().uuid().parse(formData.get("departureId"));
  const copyId = await store.duplicateDeparture(tripId, depId, admin.id);
  redirect(`/admin/trips/${tripId}/departures/${copyId}?msg=duplicated`);
}

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable();
const money = z.number().int().min(0).max(1_000_000_000).nullable();
const optText = z.string().max(20000).optional();

const DepartureSave = z.object({
  departure: z.object({
    expectedVersion: z.number().int(),
    published: z.boolean(),
    startDate: localDate,
    endDate: localDate,
    currency: z.enum(["ILS", "USD", "EUR"]),
    priceSingle: money,
    priceCouple: money,
    showPriceSingle: z.boolean(),
    showPriceCouple: z.boolean(),
    available: z.number().int().min(0).max(10000).nullable(),
    showAvailable: z.boolean(),
    flights: z
      .array(
        z.object({
          direction: z.enum(["outbound", "return"]),
          airline: z.string().max(100).nullable(),
          flightNumber: z.string().max(20).nullable(),
          fromAirport: z.string().min(2).max(5),
          toAirport: z.string().min(2).max(5),
          departLocal: localDateTime,
          departTz: z.string().min(1).max(64),
          arriveLocal: localDateTime,
          arriveTz: z.string().min(1).max(64),
        }),
      )
      .max(20),
  }),
  content: z.object({
    note: optText,
    baggage: z.object({ outbound: optText, return: optText }).optional(),
    dayOverrides: z
      .array(
        z.object({
          dayId: z.string().max(64),
          destination: optText,
          highlight: optText,
          body: optText,
          hidden: z.boolean().optional(),
        }),
      )
      .max(120)
      .optional(),
    stayOverrides: z
      .array(
        z.object({
          stayId: z.string().max(64),
          hotelId: z.string().uuid().optional(),
          town: optText,
          nights: z.number().int().min(1).max(365).optional(),
          hidden: z.boolean().optional(),
        }),
      )
      .max(60)
      .optional(),
  }),
});

export async function saveDepartureAction(tripId: string, depId: string, input: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const { departure, content } = DepartureSave.parse(input);
    z.string().uuid().parse(tripId);
    z.string().uuid().parse(depId);
    await store.saveDeparture(tripId, depId, departure, admin.id);
    await store.saveDepartureContent(tripId, depId, content, admin.id);
    refreshSite();
    revalidatePath(`/admin/trips/${tripId}`, "layout");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function setRegistrationStateAction(formData: FormData) {
  const admin = await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const depId = z.string().uuid().parse(formData.get("departureId"));
  const state = z.enum(["open", "full"]).parse(formData.get("state"));
  const path = `/admin/trips/${tripId}/departures/${depId}`;
  try {
    await store.setRegistrationState(tripId, depId, state, admin.id);
  } catch (err) {
    const r = fail(err);
    back(path, { error: r.ok ? "" : r.error });
  }
  refreshSite();
  back(path, { msg: "saved" });
}

// ───────── translation & publishing ─────────

export async function translateAction(formData: FormData) {
  const admin = await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const locale = z.enum(["he", "en"]).parse(formData.get("locale"));
  const r = await store.translateDraft(tripId, admin.id);
  back(`/admin/trips/${tripId}/translations`, {
    locale,
    translated: String(r.translated),
    failed: String(r.failed),
    ...(r.provider === "mock" ? { mock: "1" } : {}),
  });
}

export async function saveSegmentAction(formData: FormData) {
  const admin = await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const locale = z.enum(["he", "en"]).parse(formData.get("locale"));
  const key = z.string().max(200).parse(formData.get("key"));
  const value = z.string().max(20000).parse(formData.get("text"));
  await store.saveSegmentText(tripId, locale, key, value, admin.id);
  back(`/admin/trips/${tripId}/translations`, { locale, msg: "saved" });
}

export async function approveLocaleAction(formData: FormData) {
  const admin = await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const locale = z.enum(["he", "en"]).parse(formData.get("locale"));
  await store.approveLocale(tripId, locale, admin.id);
  back(`/admin/trips/${tripId}/translations`, { locale, msg: "approved" });
}

export async function publishAction(formData: FormData) {
  await requireAdmin();
  const tripId = z.string().uuid().parse(formData.get("tripId"));
  const locale = z.enum(["he", "en"]).parse(formData.get("locale"));
  const expectedVersion = z.coerce.number().int().parse(formData.get("version"));
  const path = `/admin/trips/${tripId}/translations`;
  let result: Awaited<ReturnType<typeof store.publishDraft>>;
  try {
    result = await store.publishDraft(tripId, expectedVersion);
  } catch (err) {
    const r = fail(err);
    back(path, { locale, error: r.ok ? "" : r.error });
    return;
  }
  if (!result.ok) back(path, { locale, error: "problems" });
  refreshSite();
  back(path, { locale, msg: "published" });
}

// ───────── glossary & hotels ─────────

export async function addGlossaryAction(formData: FormData) {
  await requireAdmin();
  const term = z
    .object({ ru: z.string().trim().min(1).max(200), he: z.string().trim().min(1).max(200), en: z.string().trim().min(1).max(200) })
    .parse({ ru: formData.get("ru"), he: formData.get("he"), en: formData.get("en") });
  await store.addGlossaryTerm(term);
  revalidatePath("/admin/glossary");
}

export async function deleteGlossaryAction(formData: FormData) {
  await requireAdmin();
  await store.deleteGlossaryTerm(z.string().uuid().parse(formData.get("id")));
  revalidatePath("/admin/glossary");
}

export async function createHotelAction(formData: FormData) {
  await requireAdmin();
  await store.createHotel(z.string().trim().min(1).max(200).parse(formData.get("name")));
  revalidatePath("/admin/hotels");
}
