// Background job, called on a schedule (e.g. every 5 minutes by the host's cron):
// releases holds whose time is up and sends queued emails. Seat commands also check hold
// expiry against server time on their own, so a late run never lets an expired hold count.
// Protected by CRON_SECRET: `Authorization: Bearer <CRON_SECRET>`.

import { timingSafeEqual } from "node:crypto";
import { hasDatabase } from "@/lib/db";
import { expireAllDueHolds } from "@/lib/inventory/store";
import { processOutbox } from "@/lib/mail/outbox";

export const dynamic = "force-dynamic";

const authorized = (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  if (!hasDatabase()) return Response.json({ skipped: "no database" });
  const expiredDepartures = await expireAllDueHolds();
  const mail = await processOutbox(100);
  return Response.json({ expiredDepartures, mail });
}
