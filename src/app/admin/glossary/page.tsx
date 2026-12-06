import { adminContext } from "@/lib/admin/context";
import { loadGlossary } from "@/lib/admin/store";
import { addGlossaryAction, deleteGlossaryAction } from "../actions";

export default async function GlossaryPage() {
  const { t } = await adminContext();
  const terms = await loadGlossary();
  const input = "rounded border border-divider bg-white px-3 py-2 text-sm";

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{t.glossary.title}</h1>
      <p className="text-sm text-ink/70">{t.glossary.hint}</p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-divider">
            <th className="py-2 text-start">{t.glossary.ru}</th>
            <th className="py-2 text-start">{t.glossary.he}</th>
            <th className="py-2 text-start">{t.glossary.en}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {terms.map((term) => (
            <tr key={term.id} className="border-b border-divider/60">
              <td className="py-2" lang="ru">{term.ru}</td>
              <td lang="he" dir="rtl">{term.he}</td>
              <td lang="en" dir="ltr">{term.en}</td>
              <td className="text-end">
                {term.en !== "Love Travel" && (
                  <form action={deleteGlossaryAction}>
                    <input type="hidden" name="id" value={term.id} />
                    <button className="rounded border border-divider px-2 py-1 text-xs hover:bg-white">{t.common.remove}</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={addGlossaryAction} className="grid max-w-3xl gap-2 rounded-lg border border-divider bg-white/60 p-4 md:grid-cols-[1fr_1fr_1fr_auto]">
        <input name="ru" required lang="ru" dir="auto" placeholder={t.glossary.ru} aria-label={t.glossary.ru} className={input} />
        <input name="he" required lang="he" dir="rtl" placeholder={t.glossary.he} aria-label={t.glossary.he} className={input} />
        <input name="en" required lang="en" dir="ltr" placeholder={t.glossary.en} aria-label={t.glossary.en} className={input} />
        <button className="rounded-md bg-action px-4 py-2 text-sm text-white">{t.common.add}</button>
      </form>
    </div>
  );
}
