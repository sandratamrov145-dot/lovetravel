import LeadForm from "@/components/forms/LeadForm";
import type { Departure } from "@/lib/domain/types";
import { publicAvailability, type ResolvedTrip } from "@/lib/domain/resolve";
import { formatDateRange } from "@/lib/domain/format";
import { getDictionary, type Locale } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";

export interface ContactDetails {
  whatsapp: string | null;
  email: string | null;
}

/**
 * The trip page's action area for the selected departure (spec "מסלול אחד ומספר מועדי יציאה"):
 * - open departure: WhatsApp / email to Evelina with the trip and dates in the message, and a short form;
 * - full departure (or all full): the waiting-list form, attached to the trip and the chosen departure;
 * - trip in planning: "notify me when registration opens".
 * Only a form submission creates a lead; the direct links open a message the traveler sends.
 */
export default function TripContact({
  lang,
  r,
  upcoming,
  contact,
  preview,
}: {
  lang: Locale;
  r: ResolvedTrip;
  upcoming: Departure[];
  contact: ContactDetails;
  preview?: boolean;
}) {
  const t = getDictionary(lang);
  const dep = r.departure;
  const fullOptions = upcoming
    .filter((d) => publicAvailability(d).state === "full")
    .map((d) => ({ id: d.id, label: formatDateRange(d.startDate, d.endDate, lang) }));
  const box = "mt-8 scroll-mt-24 rounded-lg border border-divider bg-white/60 p-5";

  if (!dep) {
    return (
      <section id="notify" className={box} aria-labelledby="notify-title">
        <h2 id="notify-title" className="mb-3 text-xl font-semibold">
          {t.forms.notifyOpenTitle}
        </h2>
        <LeadForm lang={lang} labels={t.forms} kind="notify_open" tripId={r.tripId} showChannel disabled={preview} />
      </section>
    );
  }

  if (dep.availability.state === "full") {
    return (
      <section id="waitlist" className={box} aria-labelledby="waitlist-title">
        <h2 id="waitlist-title" className="text-xl font-semibold">
          {t.forms.waitlistTitle}
        </h2>
        <p className="mb-4 mt-1 text-sm text-ink/80">{t.forms.waitlistIntro}</p>
        <LeadForm
          lang={lang}
          labels={t.forms}
          kind="waitlist"
          tripId={r.tripId}
          departureOptions={fullOptions}
          defaultDepartureId={dep.id}
          showChannel
          disabled={preview}
        />
      </section>
    );
  }

  const dates = formatDateRange(dep.startDate, dep.endDate, lang);
  const text = t.trips.contactMessage(r.title, dates, `${siteUrl()}/${lang}/trips/${r.slug}?departure=${dep.id}`);
  return (
    <section id="contact" className={box} aria-labelledby="contact-title">
      <h2 id="contact-title" className="mb-3 text-xl font-semibold">
        {t.trips.talkToEvelina}
      </h2>
      {(contact.whatsapp || contact.email) && (
        <div className="mb-5 flex flex-wrap gap-3">
          {contact.whatsapp && (
            <a
              href={`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noopener noreferrer"
              data-channel="whatsapp"
              className="rounded-md bg-action px-5 py-2.5 text-white hover:bg-action/90"
            >
              {t.forms.whatsapp}
            </a>
          )}
          {contact.email && (
            <a
              href={`mailto:${contact.email}?subject=${encodeURIComponent(r.title)}&body=${encodeURIComponent(text)}`}
              data-channel="email"
              className="rounded-md border border-action px-5 py-2.5 text-action hover:bg-action/5"
            >
              {t.forms.emailLink}
            </a>
          )}
        </div>
      )}
      <details open={!contact.whatsapp && !contact.email}>
        <summary className="cursor-pointer font-medium">{t.forms.orLeaveDetails}</summary>
        <div className="mt-4">
          <LeadForm
            lang={lang}
            labels={t.forms}
            kind="contact"
            tripId={r.tripId}
            departureId={dep.id}
            showChannel
            showMessage
            disabled={preview}
          />
        </div>
      </details>
    </section>
  );
}
