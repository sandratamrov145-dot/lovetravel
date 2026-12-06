import Link from "next/link";
import { adminContext } from "@/lib/admin/context";
import { listDepartures } from "@/lib/admin/store";
import { locales, type Locale } from "@/lib/i18n";

const langNames: Record<Locale, string> = { en: "English", ru: "Русский", he: "עברית" };

export default async function PreviewPage({ params, searchParams }: PageProps<"/admin/trips/[id]/preview">) {
  const { t } = await adminContext();
  const { id } = await params;
  const sp = await searchParams;
  const lang: Locale = locales.includes(sp.lang as Locale) ? (sp.lang as Locale) : "he";
  const device = sp.device === "desktop" ? "desktop" : "mobile";
  const deps = (await listDepartures(id)).filter((d) => d.start_date && d.end_date);
  const departure = deps.some((d) => d.id === sp.departure) ? (sp.departure as string) : "";
  const src = `/${lang}/preview/trips/${id}${departure ? `?departure=${departure}` : ""}`;
  const link = (patch: Record<string, string>) =>
    `?${new URLSearchParams({ lang, device, ...(departure ? { departure } : {}), ...patch })}`;
  const pill = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${active ? "border-action bg-action text-white" : "border-divider hover:bg-white"}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-ink/70">{t.preview.language}:</span>
          {locales.map((l) => (
            <Link key={l} href={link({ lang: l })} className={pill(l === lang)} lang={l}>
              {langNames[l]}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-ink/70">{t.preview.device}:</span>
          <Link href={link({ device: "mobile" })} className={pill(device === "mobile")}>
            {t.preview.mobile}
          </Link>
          <Link href={link({ device: "desktop" })} className={pill(device === "desktop")}>
            {t.preview.desktop}
          </Link>
        </div>
        {deps.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink/70">{t.preview.departure}:</span>
            {deps.map((d) => (
              <Link key={d.id} href={link({ departure: d.id })} className={pill(d.id === departure)} dir="ltr">
                {d.start_date}
                {!d.published && " ✎"}
              </Link>
            ))}
          </div>
        )}
        <a href={src} target="_blank" rel="noreferrer" className="ms-auto text-sm text-action hover:underline">
          {t.preview.open} ↗
        </a>
      </div>
      <div className="flex justify-center rounded-lg border border-divider bg-ink/5 p-4">
        <iframe
          key={src + device}
          src={src}
          title={t.preview.title}
          className="rounded-md border border-divider bg-page shadow"
          style={device === "mobile" ? { width: 390, height: 780 } : { width: "100%", height: 820 }}
        />
      </div>
    </div>
  );
}
