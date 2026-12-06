import { notFound } from "next/navigation";
import ComingSoon from "@/components/ComingSoon";
import { getDictionary, isLocale } from "@/lib/i18n";

export default async function Page({ params }: PageProps<"/[lang]/gallery">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <ComingSoon locale={lang} title={getDictionary(lang).nav.gallery} />;
}
