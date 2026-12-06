import Link from "next/link";
import { StatusBanner } from "@/components/admin/fields";
import { adminContext, errorText } from "@/lib/admin/context";
import { getTranslationReview } from "@/lib/admin/store";
import { publishProblems, reviewRows } from "@/lib/content/translation";
import { translationProvider } from "@/lib/content/translator";
import { TARGET_LOCALES, type TargetLocale } from "@/lib/content/tripDoc";
import { approveLocaleAction, publishAction, saveSegmentAction, translateAction } from "../../../actions";

const statusCls = {
  missing: "bg-red-50 text-red-800",
  stale: "bg-amber-50 text-amber-900",
  draft: "bg-sky-50 text-sky-900",
  approved: "bg-green-50 text-green-900",
} as const;

export default async function TranslationsPage({ params, searchParams }: PageProps<"/admin/trips/[id]/translations">) {
  const { t } = await adminContext();
  const { id } = await params;
  const sp = await searchParams;
  const locale: TargetLocale = TARGET_LOCALES.includes(sp.locale as TargetLocale) ? (sp.locale as TargetLocale) : "he";
  const showAll = sp.all === "1";
  const review = await getTranslationReview(id);
  if (!review) return <StatusBanner kind="info">{t.tr.noDraft}</StatusBanner>;

  const doc = review.working.source;
  const rows = reviewRows(doc, review.segments, locale, review.publishedDoc);
  const visible = showAll ? rows : rows.filter((r) => r.status !== "approved" || r.changedSincePublish);
  const problems = publishProblems(doc, review.segments);
  const provider = translationProvider();
  const providerName = { google: "Google Translate", claude: "Claude", mock: "mock" } as const;
  const error = errorText(t, sp.error as string | undefined);
  const qs = (extra: Record<string, string>) => `?${new URLSearchParams({ locale, ...(showAll ? { all: "1" } : {}), ...extra })}`;
  const hidden = (
    <>
      <input type="hidden" name="tripId" value={id} />
      <input type="hidden" name="locale" value={locale} />
    </>
  );

  return (
    <div className="space-y-6">
      {sp.translated !== undefined && (
        <StatusBanner kind={Number(sp.failed) > 0 ? "error" : "ok"}>
          {Number(sp.translated) > 0 ? t.tr.translated(Number(sp.translated)) : t.tr.nothing}
          {Number(sp.failed) > 0 && ` ${t.tr.failed(Number(sp.failed))}`}
        </StatusBanner>
      )}
      {sp.mock === "1" && <StatusBanner kind="info">{t.tr.mock}</StatusBanner>}
      {sp.msg === "approved" && <StatusBanner kind="ok">{t.tr.approved}</StatusBanner>}
      {sp.msg === "saved" && <StatusBanner kind="ok">{t.common.saved}</StatusBanner>}
      {sp.msg === "published" && <StatusBanner kind="ok">{t.tr.published}</StatusBanner>}
      {error && <StatusBanner kind="error">{error}</StatusBanner>}

      {!review.isDraft ? (
        <StatusBanner kind="info">{t.tr.noDraft}</StatusBanner>
      ) : (
        <section className="flex flex-wrap items-start gap-4 rounded-lg border border-divider bg-white/60 p-4">
          {provider && (
            <form action={translateAction}>
              {hidden}
              <button className="rounded-md border border-action px-4 py-2 text-sm text-action hover:bg-white">{t.tr.translate}</button>
            </form>
          )}
          <form action={publishAction} className="grid gap-2">
            {hidden}
            <input type="hidden" name="version" value={review.working.version} />
            <button disabled={problems.length > 0} className="rounded-md bg-action px-4 py-2 text-sm text-white disabled:opacity-50">
              {t.tr.publish}
            </button>
          </form>
          <p className="w-full text-xs text-ink/70">{provider ? t.tr.via(providerName[provider]) : t.tr.manualMode}</p>
          <div className="w-full text-sm">
            {problems.length === 0 ? (
              <p className="text-accent">{t.tr.ready}</p>
            ) : (
              <>
                <p className="font-medium">{t.tr.problems}</p>
                <ul className="list-inside list-disc">
                  {TARGET_LOCALES.map((l) => {
                    const n = problems.filter((p) => p.locale === l).length;
                    return n > 0 ? <li key={l}>{t.tr.problem(t.tr.locale[l], n)}</li> : null;
                  })}
                </ul>
              </>
            )}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-divider">
        {TARGET_LOCALES.map((l) => (
          <Link
            key={l}
            href={`?${new URLSearchParams({ locale: l, ...(showAll ? { all: "1" } : {}) })}`}
            aria-current={l === locale ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${l === locale ? "border-action font-medium" : "border-transparent text-ink/70"}`}
          >
            {t.tr.locale[l]}
          </Link>
        ))}
        <Link href={showAll ? `?${new URLSearchParams({ locale })}` : qs({ all: "1" })} className="ms-auto text-sm text-action hover:underline">
          {showAll ? t.tr.filter : t.tr.showAll}
        </Link>
      </div>

      {review.isDraft && (
        <form action={approveLocaleAction}>
          {hidden}
          <button className="rounded border border-divider px-3 py-1 text-sm hover:bg-white">
            {t.tr.approveAll} ({t.tr.locale[locale]})
          </button>
        </form>
      )}

      {visible.length === 0 && <p className="text-sm text-ink/70">{t.tr.allDone}</p>}
      <ul className="space-y-3">
        {visible.map((row) => (
          <li key={row.key} className="rounded-lg border border-divider bg-white/60 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <code dir="ltr" className="text-ink/50">{row.key}</code>
              <span className={`rounded px-2 py-0.5 ${statusCls[row.status]}`}>{t.tr.status[row.status]}</span>
              {row.changedSincePublish && <span className="rounded bg-amber-100 px-2 py-0.5">{t.tr.changed}</span>}
              {row.manuallyEdited && <span className="rounded bg-ink/5 px-2 py-0.5">{t.tr.manual}</span>}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <div className="mb-1 text-xs text-ink/60">{t.tr.source}</div>
                <p lang="ru" dir="ltr" className="whitespace-pre-line rounded bg-page p-2 text-sm">
                  {row.ru}
                </p>
              </div>
              <form action={saveSegmentAction} className="grid gap-1">
                {hidden}
                <input type="hidden" name="key" value={row.key} />
                <label className="text-xs text-ink/60" htmlFor={`seg-${row.key}`}>
                  {t.tr.target} · {t.tr.locale[locale]}
                </label>
                <textarea
                  id={`seg-${row.key}`}
                  name="text"
                  lang={locale}
                  dir={locale === "he" ? "rtl" : "ltr"}
                  defaultValue={row.text}
                  rows={Math.min(8, Math.max(2, Math.ceil(row.ru.length / 70)))}
                  disabled={!review.isDraft}
                  className="rounded border border-divider bg-white p-2 text-sm"
                />
                {review.isDraft && (
                  <button className="justify-self-start rounded border border-divider px-3 py-1 text-xs hover:bg-white">{t.common.save}</button>
                )}
              </form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
