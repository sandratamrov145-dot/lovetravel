import type { AdminDictionary } from "@/lib/admin/i18n";
import { errorMessage } from "@/lib/admin/errors";
import { StatusBanner } from "./fields";

/** Banner for ?msg=saved / ?error=<code> after a form action. */
export default function Notice({ t, sp, extra = {} }: { t: AdminDictionary; sp: Record<string, string | string[] | undefined>; extra?: Record<string, string> }) {
  if (typeof sp.error === "string") return <StatusBanner kind="error">{errorMessage(t, sp.error)}</StatusBanner>;
  if (typeof sp.msg === "string") return <StatusBanner kind="ok">{extra[sp.msg] ?? t.common.saved}</StatusBanner>;
  return null;
}
