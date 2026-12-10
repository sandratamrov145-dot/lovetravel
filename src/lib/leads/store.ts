// Saving a public form submission as a lead. The lead, its waiting-list intents and the email
// jobs are written in one transaction; delivery happens afterwards (outbox), so a mail failure
// never loses or duplicates a lead.

import "server-only";
import { db, hasDatabase } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { adminTripTitle } from "@/lib/inventory/store";
import { adminRecipients, enqueue } from "@/lib/mail/outbox";
import { siteUrl } from "@/lib/site";
import type { LeadAlertPayload, TravelerConfirmPayload } from "@/lib/mail/templates";
import type { LeadInput } from "./validate";

export interface LeadContext {
  locale: Locale;
  /** Trip title and dates in the form's language, for the traveler's confirmation. */
  tripTitle: string | null;
  dates: string | null;
}

// Without a database (local preview with TEST data) submissions are kept in memory only.
declare global {
  var __ltMemoryLeads: (LeadInput & { id: string; locale: Locale; createdAt: string })[] | undefined;
}

export function confirmPayload(lead: LeadInput, ctx: LeadContext): TravelerConfirmPayload {
  return {
    kind: lead.kind,
    fullName: lead.fullName,
    tripTitle: ctx.tripTitle,
    dates: ctx.dates,
    partySize: lead.partySize,
    wantsThisDeparture: lead.wantsThisDeparture,
    wantsNextDeparture: lead.wantsNextDeparture,
  };
}

export async function saveLead(lead: LeadInput, ctx: LeadContext): Promise<string> {
  if (!hasDatabase()) {
    const id = crypto.randomUUID();
    globalThis.__ltMemoryLeads ??= [];
    globalThis.__ltMemoryLeads.push({ ...lead, id, locale: ctx.locale, createdAt: new Date().toISOString() });
    console.info(`[leads:memory] ${lead.kind} from ${lead.fullName} (no DATABASE_URL: not stored)`);
    return id;
  }

  return db().begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      insert into lead (kind, source, locale, full_name, phone, email, preferred_channel, message, trip_id, departure_id,
                        party_size, search_snapshot)
      values (${lead.kind}, 'site_form', ${ctx.locale}, ${lead.fullName}, ${lead.phone}, ${lead.email}, ${lead.preferredChannel},
              ${lead.message}, ${lead.tripId}, ${lead.departureId}, ${lead.partySize},
              ${lead.search ? tx.json(lead.search) : null})
      returning id`;

    // "A place on this departure" and "the next departure" are stored as separate intents.
    if (lead.kind === "waitlist" && lead.tripId && lead.partySize) {
      if (lead.wantsThisDeparture && lead.departureId) {
        await tx`insert into wait_request (lead_id, departure_id, trip_id, party_size, wants_this_departure)
                 values (${row.id}, ${lead.departureId}, ${lead.tripId}, ${lead.partySize}, true)`;
      }
      if (lead.wantsNextDeparture) {
        await tx`insert into wait_request (lead_id, departure_id, trip_id, party_size, wants_this_departure)
                 values (${row.id}, null, ${lead.tripId}, ${lead.partySize}, false)`;
      }
    }

    let adminDates: string | null = null;
    if (lead.departureId) {
      const [d] = await tx<{ start_date: string | null; end_date: string | null }[]>`
        select start_date, end_date from departure where id = ${lead.departureId}`;
      if (d?.start_date) adminDates = `${d.start_date} – ${d.end_date}`;
    }
    const alert: LeadAlertPayload = {
      leadId: row.id,
      kind: lead.kind,
      fullName: lead.fullName,
      phone: lead.phone,
      email: lead.email,
      preferredChannel: lead.preferredChannel,
      locale: ctx.locale,
      message: lead.message,
      tripTitle: lead.tripId ? await adminTripTitle(tx, lead.tripId) : null,
      dates: adminDates,
      partySize: lead.partySize,
      wantsThisDeparture: lead.wantsThisDeparture,
      wantsNextDeparture: lead.wantsNextDeparture,
      search: lead.search,
      adminUrl: `${siteUrl()}/admin/leads/${row.id}`,
    };
    for (const r of await adminRecipients(tx)) {
      await enqueue(tx, { kind: "lead_alert", payload: alert }, r.email, r.locale, `lead_alert:${row.id}:${r.email.toLowerCase()}`);
    }
    if (lead.email) {
      await enqueue(tx, { kind: "traveler_confirm", payload: confirmPayload(lead, ctx) }, lead.email, ctx.locale, `traveler_confirm:${row.id}`);
    }
    return row.id;
  });
}

/** Public contact details for WhatsApp/email links (spec: "במועד פתוח יוצעו וואטסאפ ומייל לאבלינה"). */
export async function loadContactDetails(): Promise<{ whatsapp: string | null; email: string | null }> {
  if (!hasDatabase()) {
    const { contact } = await import("@/lib/data/sample");
    return { whatsapp: contact.whatsapp, email: contact.email };
  }
  const [row] = await db()<{ whatsapp_number: string | null; contact_email: string | null }[]>`
    select whatsapp_number, contact_email from site_settings`;
  return { whatsapp: row?.whatsapp_number?.replace(/\D/g, "") || null, email: row?.contact_email || null };
}
