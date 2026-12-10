"use server";

// Admin actions for leads, waiting lists, registrations and notifications. Every action checks
// the admin session and validates its input. Seat commands carry a request id generated when the
// form was rendered, so a double click or a retry never changes the balance twice.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import * as leads from "@/lib/admin/leadsStore";
import { noticeTexts } from "@/lib/admin/noticeTexts";
import { ValidationError } from "@/lib/admin/store";
import { db } from "@/lib/db";
import { zonedLocalToInstant } from "@/lib/domain/time";
import { locales } from "@/lib/i18n/config";
import * as inv from "@/lib/inventory/store";
import { isPhone } from "@/lib/leads/validate";
import { processOutbox } from "@/lib/mail/outbox";

const uuid = z.string().uuid();
const optUuid = z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable());
const int = (min: number) => z.coerce.number().int().min(min).max(10_000);
const requestId = z.string().min(8).max(100);
const optText = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(max).nullable());

/** Only return to pages inside the admin area. */
const backTo = (f: FormData, fallback: string) => {
  const b = String(f.get("back") ?? "");
  return b.startsWith("/admin/") && !b.startsWith("//") ? b : fallback;
};

async function run(back: string, fn: (adminId: string) => Promise<void | { repeated?: boolean } | null>, okMsg = "saved") {
  const admin = await requireAdmin();
  let error: string | null = null;
  let msg = okMsg;
  try {
    const r = await fn(admin.id);
    if (r && r.repeated) msg = "repeated";
  } catch (err) {
    if (err instanceof ValidationError) error = err.message;
    else if (err instanceof inv.InventoryCommandError) error = err.code;
    else if (err instanceof z.ZodError) error = "invalid";
    else throw err;
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout"); // seat counts and states are live on the site
  const clean = back.replace(/([?&])(msg|error)=[^&#]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&/, "?");
  const sep = clean.includes("?") ? "&" : "?";
  redirect(`${clean}${sep}${error ? `error=${error}` : `msg=${msg}`}`);
}

// ───────── leads ─────────

export async function updateLeadAction(f: FormData) {
  const id = uuid.parse(f.get("id"));
  await run(`/admin/leads/${id}`, () =>
    leads.updateLead(id, {
      status: z.enum(leads.LEAD_STATUSES).parse(f.get("status")),
      assigneeId: optUuid.parse(f.get("assigneeId")),
      note: optText(4000).parse(f.get("note")),
    }),
  );
}

export async function createLeadAction(f: FormData) {
  const admin = await requireAdmin();
  let id: string | null = null;
  let error: string | null = null;
  try {
    const phone = z.string().trim().min(1).parse(f.get("phone"));
    if (!isPhone(phone)) throw new ValidationError("phone");
    const email = optText(200).parse(f.get("email"));
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ValidationError("email");
    const party = z.preprocess((v) => (v === "" || v == null ? null : v), int(1).nullable()).parse(f.get("partySize"));
    id = await leads.createManualLead({
      source: z.enum(["whatsapp", "facebook", "phone", "email", "other"]).parse(f.get("source")),
      kind: z.enum(["manual", "waitlist", "notify_open", "next_departure"]).parse(f.get("kind")),
      fullName: z.string().trim().min(1).max(120).parse(f.get("fullName")),
      phone,
      email,
      locale: z.enum(locales).parse(f.get("locale")),
      message: optText(4000).parse(f.get("message")),
      tripId: optUuid.parse(f.get("tripId")),
      departureId: optUuid.parse(f.get("departureId")),
      partySize: party,
      waitThis: f.get("waitThis") === "on",
      waitNext: f.get("waitNext") === "on",
      adminId: admin.id,
    });
  } catch (err) {
    if (err instanceof ValidationError) error = err.message;
    else if (err instanceof z.ZodError) error = "invalid";
    else throw err;
  }
  revalidatePath("/admin", "layout");
  redirect(id ? `/admin/leads/${id}?msg=saved` : `/admin/leads/new?error=${error}`);
}

// ───────── seats ─────────

export async function registerAction(f: FormData) {
  const leadId = uuid.parse(f.get("leadId"));
  await run(backTo(f, `/admin/leads/${leadId}`), (adminId) =>
    inv.registerTravelers({
      leadId,
      departureId: uuid.parse(f.get("departureId")),
      travelers: int(1).parse(f.get("travelers")),
      requestId: requestId.parse(f.get("requestId")),
      adminId,
    }),
  );
}

export async function markOfferedAction(f: FormData) {
  await run(backTo(f, "/admin/leads"), (adminId) => inv.markOffered(uuid.parse(f.get("waitRequestId")), adminId));
}

export async function holdAction(f: FormData) {
  await run(backTo(f, "/admin/leads"), (adminId) => {
    const local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).parse(f.get("expiresAt"));
    return inv.holdSeats({
      waitRequestId: uuid.parse(f.get("waitRequestId")),
      quantity: int(1).parse(f.get("quantity")),
      expiresAt: new Date(zonedLocalToInstant(local, "Asia/Jerusalem")),
      requestId: requestId.parse(f.get("requestId")),
      adminId,
    });
  });
}

export async function removeWaitAction(f: FormData) {
  await run(backTo(f, "/admin/leads"), async (adminId) => {
    if (f.get("confirm") !== "on") throw new ValidationError("invalid");
    return inv.removeFromWaitlist({ waitRequestId: uuid.parse(f.get("waitRequestId")), requestId: requestId.parse(f.get("requestId")), adminId });
  });
}

export async function changeRegistrationAction(f: FormData) {
  await run(backTo(f, "/admin/leads"), (adminId) =>
    inv.changeRegistration({
      registrationId: uuid.parse(f.get("registrationId")),
      travelers: int(0).parse(f.get("travelers")),
      requestId: requestId.parse(f.get("requestId")),
      adminId,
    }),
  );
}

export async function adjustSeatsAction(f: FormData) {
  await run(backTo(f, "/admin/trips"), (adminId) =>
    inv.adjustSeats({
      departureId: uuid.parse(f.get("departureId")),
      target: int(0).parse(f.get("target")),
      requestId: requestId.parse(f.get("requestId")),
      adminId,
    }),
  );
}

// ───────── notifications ─────────

export async function sendNoticeAction(f: FormData) {
  const tripId = uuid.parse(f.get("tripId"));
  await run(
    `/admin/trips/${tripId}/departures?departureId=${String(f.get("departureId") ?? "")}`,
    async () => {
      const departureId = uuid.parse(f.get("departureId"));
      const ids = f.getAll("leadId").map((v) => uuid.parse(v));
      await leads.sendNewDepartureNotice(departureId, ids, await noticeTexts(tripId, departureId));
      await processOutbox().catch(() => null);
    },
    "noticeSent",
  );
}

export async function sendOutboxNowAction(f: FormData) {
  await run(backTo(f, "/admin/leads"), async () => {
    await processOutbox(50);
  });
}

export async function saveContactSettingsAction(f: FormData) {
  await run("/admin/settings", async () => {
    const email = z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().email().max(200).nullable());
    const primary = email.parse(f.get("notifyPrimary"));
    const extra = email.parse(f.get("notifyExtra"));
    const contactEmail = email.parse(f.get("contactEmail"));
    const whatsapp = optText(30).parse(f.get("whatsapp"));
    if (whatsapp && !isPhone(whatsapp)) throw new ValidationError("phone");
    await db()`
      update site_settings set notify_primary_email = ${primary}, notify_extra_email = ${extra},
        contact_email = ${contactEmail}, whatsapp_number = ${whatsapp}, updated_at = now()`;
  });
}

