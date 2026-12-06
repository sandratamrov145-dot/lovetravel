import "server-only";
import { requireAdmin } from "./auth";
import { errorMessage } from "./errors";
import { adminDictionaries, type AdminDictionary } from "./i18n";

/** Session + dictionary for an admin page. Redirects to login when there is no session. */
export async function adminContext() {
  const admin = await requireAdmin();
  return { admin, t: adminDictionaries[admin.uiLocale] };
}

/** Message for an optional `?error=` code. */
export const errorText = (t: AdminDictionary, code: string | undefined | null): string | null =>
  code ? errorMessage(t, code) : null;
