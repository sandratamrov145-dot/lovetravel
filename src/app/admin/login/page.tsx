import { redirect } from "next/navigation";
import { connection } from "next/server";
import { devLoginAllowed, getAdmin } from "@/lib/admin/auth";
import { adminDictionaries } from "@/lib/admin/i18n";
import { listAdmins } from "@/lib/admin/store";
import { hasDatabase } from "@/lib/db";
import { devLogin } from "../actions";

export default async function LoginPage() {
  await connection(); // per-request: depends on the session and the environment
  const t = adminDictionaries.he;
  if (!hasDatabase()) return <p>{t.login.noDb}</p>;
  if (await getAdmin()) redirect("/admin/trips");
  if (!devLoginAllowed()) return <p>{t.login.notConfigured}</p>;
  const admins = await listAdmins();

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-2 text-2xl font-semibold">{t.login.title}</h1>
      <p className="mb-6 text-sm text-ink/70">{t.login.devNote}</p>
      <form action={devLogin} className="flex flex-col gap-3">
        {admins.map((a) => (
          <button key={a.id} name="adminId" value={a.id} className="rounded-md bg-action px-4 py-3 text-white hover:bg-action/90">
            {t.login.as(a.display_name)}
          </button>
        ))}
      </form>
    </div>
  );
}
