import type { Metadata } from "next";
import { notFound } from "next/navigation";
import LeadForm from "@/components/forms/LeadForm";
import { getTripEntryBySlug } from "@/lib/data/repository";
import { resolveTrip } from "@/lib/domain/resolve";
import { formatDateRange } from "@/lib/domain/format";
import { getDictionary, isLocale } from "@/lib/i18n";
import { loadContactDetails } from "@/lib/leads/store";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function generateMetadata({ params }: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { title: getDictionary(lang).forms.contactTitle };
}

/**
 * General contact form (message + preferred reply channel), and the "notify me" forms:
 *  ?kind=notify_match&destination=…&from=…&to=…&party=…  (search without results: the search is attached)
 *  ?kind=notify_open&trip={slug}                          (trip in planning)
 */
export default async function ContactPage({ params, searchParams }: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);
  const sp = await searchParams;
  const kindParam = one(sp.kind);
  const contact = await loadContactDetails();

  let kind: "contact" | "notify_match" | "notify_open" = "contact";
  let title = t.forms.contactTitle;
  let tripId: string | undefined;
  let tripTitle: string | null = null;
  let search: { destination?: string; from?: string; to?: string; party?: number } | undefined;

  if (kindParam === "notify_match") {
    kind = "notify_match";
    title = t.forms.notifyMatchTitle;
    const party = Number(one(sp.party));
    search = {
      destination: one(sp.destination).slice(0, 120) || undefined,
      from: DATE_RE.test(one(sp.from)) ? one(sp.from) : undefined,
      to: DATE_RE.test(one(sp.to)) ? one(sp.to) : undefined,
      party: Number.isInteger(party) && party > 0 && party < 100 ? party : undefined,
    };
  } else if (kindParam === "notify_open") {
    const entry = await getTripEntryBySlug(one(sp.trip));
    if (entry) {
      kind = "notify_open";
      title = t.forms.notifyOpenTitle;
      tripId = entry.trip.id;
      tripTitle = resolveTrip(entry.trip, null, entry.hotels, lang).title;
    }
  }

  const searchSummary = search
    ? [
        search.destination,
        search.from || search.to ? formatDateRange(search.from ?? search.to!, search.to ?? search.from!, lang) : null,
        search.party ? `${t.search.party}: ${search.party}` : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-4xl font-semibold">{title}</h1>
      {tripTitle && <p className="mt-2 text-lg">{tripTitle}</p>}
      {kind === "contact" && <p className="mt-2 text-ink/80">{t.forms.contactIntro}</p>}
      {searchSummary.length > 0 && (
        <p className="mt-3 rounded bg-accent/10 p-3 text-sm">
          <span className="font-medium">{t.forms.yourSearch}:</span> {searchSummary.join(" · ")}
        </p>
      )}

      {kind === "contact" && (contact.whatsapp || contact.email) && (
        <div className="mt-6 flex flex-wrap gap-3">
          {contact.whatsapp && (
            <a
              href={`https://wa.me/${contact.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              data-channel="whatsapp"
              className="rounded-md border border-action px-4 py-2 text-action hover:bg-action/5"
            >
              {t.forms.whatsapp}
            </a>
          )}
          {contact.email && (
            <a href={`mailto:${contact.email}`} data-channel="email" className="rounded-md border border-action px-4 py-2 text-action hover:bg-action/5">
              {t.forms.emailLink}
            </a>
          )}
        </div>
      )}

      <div className="mt-8">
        <LeadForm lang={lang} labels={t.forms} kind={kind} tripId={tripId} search={search} showChannel showMessage={kind === "contact"} />
      </div>
    </div>
  );
}
