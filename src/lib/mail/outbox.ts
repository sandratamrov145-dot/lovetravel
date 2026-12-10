// Outbox: saving a lead/inventory change and delivering email are separate (spec §6).
// Jobs are written in the same transaction as the change they report; one job per
// recipient × message type × event (dedupe_key), so a retry never sends twice or creates a lead.

import "server-only";
import type postgres from "postgres";
import { db } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import { renderMail, type MailJob } from "./templates";

type Sql = postgres.Sql | postgres.TransactionSql;

export const MAX_ATTEMPTS = 8;

export async function enqueue(tx: Sql, job: MailJob, recipient: string, locale: Locale, dedupeKey: string) {
  await tx`
    insert into outbox (dedupe_key, kind, recipient, locale, payload)
    values (${dedupeKey}, ${job.kind}, ${recipient}, ${locale}, ${tx.json(JSON.parse(JSON.stringify(job.payload)))})
    on conflict (dedupe_key) do nothing`;
}

/** Evelina's address and the optional extra copy, each in the matching admin's interface language. */
export async function adminRecipients(tx: Sql): Promise<{ email: string; locale: Locale }[]> {
  const rows = await tx<{ email: string; locale: Locale | null }[]>`
    select e.email, a.ui_locale::text as locale
    from site_settings s
    cross join lateral (values (s.notify_primary_email), (s.notify_extra_email)) as e(email)
    left join admin a on lower(a.email) = lower(e.email)
    where e.email is not null and e.email <> ''`;
  const seen = new Set<string>();
  return rows
    .filter((r) => !seen.has(r.email.toLowerCase()) && seen.add(r.email.toLowerCase()))
    .map((r) => ({ email: r.email, locale: r.locale ?? "he" }));
}

// ───────── delivery ─────────

interface Provider {
  name: string;
  send(to: string, subject: string, text: string): Promise<void>;
}

/** Resend when RESEND_API_KEY is set; MAIL=mock for tests (marks sent, logs); otherwise jobs wait. */
export function mailProvider(): Provider | null {
  if (process.env.MAIL === "mock") {
    return { name: "mock", send: async (to, subject) => console.info(`[mail:mock] → ${to}: ${subject}`) };
  }
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (key && from) {
    return {
      name: "resend",
      async send(to, subject, text) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from, to: [to], subject, text }),
        });
        if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
      },
    };
  }
  return null;
}

/** Send pending jobs. Safe to run concurrently (rows are locked and skipped). Returns counts. */
export async function processOutbox(limit = 20): Promise<{ sent: number; failed: number; provider: string | null }> {
  const provider = mailProvider();
  if (!provider) return { sent: 0, failed: 0, provider: null };
  let sent = 0;
  let failed = 0;
  await db().begin(async (tx) => {
    const jobs = await tx<{ id: string; kind: MailJob["kind"]; recipient: string; locale: Locale; payload: unknown }[]>`
      select id, kind, recipient, locale, payload from outbox
      where sent_at is null and attempts < ${MAX_ATTEMPTS}
      order by created_at
      limit ${limit}
      for update skip locked`;
    for (const j of jobs) {
      try {
        const mail = renderMail({ kind: j.kind, payload: j.payload } as MailJob, j.locale);
        await provider.send(j.recipient, mail.subject, mail.text);
        await tx`update outbox set sent_at = now(), attempts = attempts + 1, last_error = null where id = ${j.id}`;
        sent++;
      } catch (e) {
        await tx`update outbox set attempts = attempts + 1, last_error = ${String(e).slice(0, 500)} where id = ${j.id}`;
        failed++;
      }
    }
  });
  return { sent, failed, provider: provider.name };
}

export async function outboxStatus() {
  const [row] = await db()<{ pending: number; failed: number }[]>`
    select count(*) filter (where sent_at is null and attempts < ${MAX_ATTEMPTS})::int as pending,
           count(*) filter (where sent_at is null and attempts >= ${MAX_ATTEMPTS})::int as failed
    from outbox`;
  return { ...row, provider: mailProvider()?.name ?? null };
}
