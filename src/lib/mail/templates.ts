// Email texts (pure). Admin alerts go out in the recipient admin's interface language (he/ru);
// traveler confirmations in the language of the form they sent.
// TODO(CMS): these defaults become editable texts like every other visitor-facing string.

import type { Locale } from "@/lib/i18n/config";

export type LeadKind = "contact" | "waitlist" | "notify_open" | "notify_match" | "next_departure" | "manual";

export interface LeadAlertPayload {
  leadId: string;
  kind: LeadKind;
  fullName: string;
  phone: string;
  email: string | null;
  preferredChannel: "whatsapp" | "phone" | "email" | null;
  locale: Locale;
  message: string | null;
  tripTitle: string | null;
  dates: string | null; // "2027-12-04 – 2027-12-10"
  partySize: number | null;
  wantsThisDeparture: boolean;
  wantsNextDeparture: boolean;
  search: { destination?: string; from?: string; to?: string; party?: number } | null;
  adminUrl: string;
}

export interface TravelerConfirmPayload {
  kind: LeadKind;
  fullName: string;
  tripTitle: string | null;
  dates: string | null;
  partySize: number | null;
  wantsThisDeparture: boolean;
  wantsNextDeparture: boolean;
}

export interface SeatsFreedPayload {
  tripTitle: string;
  dates: string;
  freed: number;
  waiters: number;
  adminUrl: string;
}

export interface NewDeparturePayload {
  fullName: string;
  tripTitle: string;
  dates: string;
  tripUrl: string;
}

export type MailJob =
  | { kind: "lead_alert"; payload: LeadAlertPayload }
  | { kind: "traveler_confirm"; payload: TravelerConfirmPayload }
  | { kind: "seats_freed"; payload: SeatsFreedPayload }
  | { kind: "new_departure"; payload: NewDeparturePayload };

export interface RenderedMail {
  subject: string;
  text: string;
}

type AdminLocale = "he" | "ru";

const kindName: Record<AdminLocale, Record<LeadKind, string>> = {
  he: {
    contact: "פנייה כללית",
    waitlist: "רשימת המתנה",
    notify_open: "עדכון על פתיחת הרשמה",
    notify_match: "עדכון על טיול מתאים",
    next_departure: "עדכון על היציאה הבאה",
    manual: "הוזנה ידנית",
  },
  ru: {
    contact: "Общий запрос",
    waitlist: "Лист ожидания",
    notify_open: "Уведомить об открытии записи",
    notify_match: "Уведомить о подходящем туре",
    next_departure: "Уведомить о следующем выезде",
    manual: "Добавлено вручную",
  },
};

const channelName: Record<AdminLocale, Record<"whatsapp" | "phone" | "email", string>> = {
  he: { whatsapp: "וואטסאפ", phone: "טלפון", email: "מייל" },
  ru: { whatsapp: "WhatsApp", phone: "телефон", email: "e-mail" },
};

function leadAlert(p: LeadAlertPayload, l: AdminLocale): RenderedMail {
  const he = l === "he";
  const lines = [
    `${he ? "סוג" : "Тип"}: ${kindName[l][p.kind]}`,
    `${he ? "שם" : "Имя"}: ${p.fullName}`,
    `${he ? "טלפון" : "Телефон"}: ${p.phone}`,
    p.email ? `${he ? "מייל" : "E-mail"}: ${p.email}` : null,
    p.preferredChannel ? `${he ? "לחזור דרך" : "Ответить через"}: ${channelName[l][p.preferredChannel]}` : null,
    `${he ? "שפת הטופס" : "Язык формы"}: ${p.locale}`,
    p.tripTitle ? `${he ? "טיול" : "Тур"}: ${p.tripTitle}` : null,
    p.dates ? `${he ? "מועד" : "Выезд"}: ${p.dates}` : null,
    p.partySize ? `${he ? "מספר מטיילים" : "Путешественников"}: ${p.partySize}` : null,
    p.wantsThisDeparture ? (he ? "מבקש/ת מקום שיתפנה במועד הזה" : "Ждёт место на этот выезд") : null,
    p.wantsNextDeparture ? (he ? "מבקש/ת עדכון על היציאה הבאה" : "Просит сообщить о следующем выезде") : null,
    p.search
      ? `${he ? "חיפוש" : "Поиск"}: ${[p.search.destination, p.search.from && p.search.to ? `${p.search.from} – ${p.search.to}` : p.search.from ?? p.search.to, p.search.party ? `×${p.search.party}` : null]
          .filter(Boolean)
          .join(" · ")}`
      : null,
    p.message ? `\n${p.message}\n` : null,
    p.adminUrl,
  ];
  const subject = he
    ? `פנייה חדשה: ${kindName.he[p.kind]} · ${p.fullName}${p.tripTitle ? ` · ${p.tripTitle}` : ""}`
    : `Новый запрос: ${kindName.ru[p.kind]} · ${p.fullName}${p.tripTitle ? ` · ${p.tripTitle}` : ""}`;
  return { subject, text: lines.filter((x) => x !== null).join("\n") };
}

function seatsFreed(p: SeatsFreedPayload, l: AdminLocale): RenderedMail {
  return l === "he"
    ? {
        subject: `התפנו ${p.freed} מקומות: ${p.tripTitle} · ${p.dates}`,
        text: `במועד ${p.dates} של ${p.tripTitle} התפנו ${p.freed} מקומות. המועד עדיין סגור לציבור, ויש ${p.waiters} ממתינים שביקשו אותו.\n\nרשימת הממתינים: ${p.adminUrl}`,
      }
    : {
        subject: `Освободилось мест: ${p.freed} · ${p.tripTitle} · ${p.dates}`,
        text: `На выезде ${p.dates} тура «${p.tripTitle}» освободилось мест: ${p.freed}. Выезд по-прежнему закрыт для сайта; ожидающих этот выезд: ${p.waiters}.\n\nЛист ожидания: ${p.adminUrl}`,
      };
}

const confirmTexts: Record<
  Locale,
  {
    subject: string;
    hello: (name: string) => string;
    received: string;
    trip: string;
    dates: string;
    places: (n: number) => string;
    thisDeparture: string;
    nextDeparture: string;
    notifyOpen: string;
    notifyMatch: string;
    contact: string;
    signoff: string;
  }
> = {
  en: {
    subject: "We received your request · Love Travel",
    hello: (n) => `Hello ${n},`,
    received: "Thank you! Evelina received your request:",
    trip: "Trip",
    dates: "Departure",
    places: (n) => `Places requested: ${n}`,
    thisDeparture: "A place on this departure if one opens up.",
    nextDeparture: "An update when the next departure is published (the date is not set yet).",
    notifyOpen: "An update when registration opens.",
    notifyMatch: "An update when a matching trip is published.",
    contact: "Evelina will get back to you soon.",
    signoff: "Love Travel",
  },
  ru: {
    subject: "Мы получили вашу заявку · Love Travel",
    hello: (n) => `Здравствуйте, ${n}!`,
    received: "Спасибо! Эвелина получила вашу заявку:",
    trip: "Тур",
    dates: "Выезд",
    places: (n) => `Мест: ${n}`,
    thisDeparture: "Место на этот выезд, если оно освободится.",
    nextDeparture: "Сообщение, когда появится следующий выезд (дата пока не назначена).",
    notifyOpen: "Сообщение, когда откроется запись.",
    notifyMatch: "Сообщение, когда появится подходящий тур.",
    contact: "Эвелина скоро свяжется с вами.",
    signoff: "Love Travel",
  },
  he: {
    subject: "קיבלנו את הבקשה שלך · Love Travel",
    hello: (n) => `שלום ${n},`,
    received: "תודה! אבלינה קיבלה את הבקשה:",
    trip: "טיול",
    dates: "מועד",
    places: (n) => `מספר מקומות: ${n}`,
    thisDeparture: "מקום שיתפנה במועד הזה.",
    nextDeparture: "עדכון כשתפורסם היציאה הבאה (התאריך עוד לא נקבע).",
    notifyOpen: "עדכון כשההרשמה תיפתח.",
    notifyMatch: "עדכון כשיתפרסם טיול מתאים.",
    contact: "אבלינה תחזור אליך בהקדם.",
    signoff: "Love Travel",
  },
};

export function travelerConfirmLines(p: TravelerConfirmPayload, locale: Locale): string[] {
  const t = confirmTexts[locale];
  return [
    p.tripTitle ? `${t.trip}: ${p.tripTitle}` : null,
    p.dates ? `${t.dates}: ${p.dates}` : null,
    p.partySize ? t.places(p.partySize) : null,
    p.wantsThisDeparture ? t.thisDeparture : null,
    p.wantsNextDeparture ? t.nextDeparture : null,
    p.kind === "notify_open" ? t.notifyOpen : null,
    p.kind === "notify_match" ? t.notifyMatch : null,
  ].filter((x): x is string => x !== null);
}

function travelerConfirm(p: TravelerConfirmPayload, locale: Locale): RenderedMail {
  const t = confirmTexts[locale];
  return {
    subject: t.subject,
    text: [t.hello(p.fullName), "", t.received, ...travelerConfirmLines(p, locale), "", t.contact, "", t.signoff].join("\n"),
  };
}

const newDepartureTexts: Record<Locale, (p: NewDeparturePayload) => RenderedMail> = {
  en: (p) => ({
    subject: `New departure: ${p.tripTitle} · ${p.dates}`,
    text: `Hello ${p.fullName},\n\nYou asked to hear about new dates for ${p.tripTitle}. A new departure is open: ${p.dates}.\n\n${p.tripUrl}\n\nLove Travel`,
  }),
  ru: (p) => ({
    subject: `Новый выезд: ${p.tripTitle} · ${p.dates}`,
    text: `Здравствуйте, ${p.fullName}!\n\nВы просили сообщить о новых датах тура «${p.tripTitle}». Открыт новый выезд: ${p.dates}.\n\n${p.tripUrl}\n\nLove Travel`,
  }),
  he: (p) => ({
    subject: `מועד חדש: ${p.tripTitle} · ${p.dates}`,
    text: `שלום ${p.fullName},\n\nביקשת לשמוע על מועדים חדשים לטיול ${p.tripTitle}. נפתח מועד חדש: ${p.dates}.\n\n${p.tripUrl}\n\nLove Travel`,
  }),
};

export function renderMail(job: MailJob, locale: Locale): RenderedMail {
  const adminLocale: AdminLocale = locale === "ru" ? "ru" : "he";
  switch (job.kind) {
    case "lead_alert":
      return leadAlert(job.payload, adminLocale);
    case "seats_freed":
      return seatsFreed(job.payload, adminLocale);
    case "traveler_confirm":
      return travelerConfirm(job.payload, locale);
    case "new_departure":
      return newDepartureTexts[locale](job.payload);
  }
}
