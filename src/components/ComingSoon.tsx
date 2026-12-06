import { getDictionary, type Locale } from "@/lib/i18n";

/** Placeholder for pages scheduled in later steps. */
export default function ComingSoon({ locale, title }: { locale: Locale; title: string }) {
  const t = getDictionary(locale);
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl font-semibold">{title}</h1>
      <p className="mt-4 text-ink/70">{t.common.comingSoon}</p>
    </div>
  );
}
