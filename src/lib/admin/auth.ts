// Admin identity. Both admins have identical permissions (spec "עבודה בממשק הניהול").
//
// Current state: a development login (pick an admin) with an HMAC-signed session cookie.
// It is disabled in production unless ADMIN_DEV_LOGIN=1 is set explicitly.
// TODO(step 2b): replace with Supabase Auth (email + password) once the Supabase project exists.

import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, hasDatabase } from "@/lib/db";
import type { AdminLocale } from "./i18n";

export const ADMIN_COOKIE = "lt_admin";

export interface Admin {
  id: string;
  displayName: string;
  email: string;
  uiLocale: AdminLocale;
}

export const devLoginAllowed = () => process.env.NODE_ENV !== "production" || process.env.ADMIN_DEV_LOGIN === "1";

const secret = () => {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("ADMIN_SESSION_SECRET is required in production");
  return "dev-only-secret";
};

const sign = (id: string) => createHmac("sha256", secret()).update(id).digest("hex");

export const sessionValue = (adminId: string) => `${adminId}.${sign(adminId)}`;

function verify(value: string | undefined): string | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 0) return null;
  const id = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(id));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

export async function getAdmin(): Promise<Admin | null> {
  // Read the cookie first: this makes every admin page per-request, never prerendered at build time.
  const id = verify((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!hasDatabase()) return null;
  if (!id) return null;
  const [row] = await db()<{ id: string; display_name: string; email: string; ui_locale: AdminLocale }[]>`
    select id, display_name, email, ui_locale from admin where id = ${id}`;
  return row ? { id: row.id, displayName: row.display_name, email: row.email, uiLocale: row.ui_locale } : null;
}

/** Use at the top of every admin page and every admin server action. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
