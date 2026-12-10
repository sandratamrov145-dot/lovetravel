// Public form validation (spec "טפסים וניהול פניות", §6 POST /api/leads). Pure and tested.
// Full name and phone are required. Email is optional unless the visitor chose email as the
// reply channel. The waiting-list form needs a party size and at least one request; a place on
// a specific departure needs that departure.

export const PUBLIC_KINDS = ["contact", "waitlist", "notify_open", "notify_match"] as const;
export type PublicLeadKind = (typeof PUBLIC_KINDS)[number];
export const CHANNELS = ["whatsapp", "phone", "email"] as const;
export type Channel = (typeof CHANNELS)[number];

export type FieldError =
  | "required"
  | "invalidPhone"
  | "invalidEmail"
  | "emailForChannel"
  | "invalidParty"
  | "chooseRequest"
  | "chooseDeparture"
  | "tooLong";

export interface LeadInput {
  kind: PublicLeadKind;
  fullName: string;
  phone: string;
  email: string | null;
  preferredChannel: Channel | null;
  message: string | null;
  tripId: string | null;
  departureId: string | null;
  partySize: number | null;
  wantsThisDeparture: boolean;
  wantsNextDeparture: boolean;
  search: { destination?: string; from?: string; to?: string; party?: number } | null;
}

export type Validated = { ok: true; lead: LeadInput } | { ok: false; errors: Partial<Record<string, FieldError>> };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max + 1) : "");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 7–15 digits, optional leading +, spaces/dashes/parentheses allowed. */
export const isPhone = (s: string) => /^\+?[\d\s\-().]+$/.test(s) && (s.match(/\d/g)?.length ?? 0) >= 7 && (s.match(/\d/g)?.length ?? 0) <= 15;

export function validateLead(raw: Record<string, unknown>): Validated {
  const errors: Partial<Record<string, FieldError>> = {};
  const kind = PUBLIC_KINDS.includes(raw.kind as PublicLeadKind) ? (raw.kind as PublicLeadKind) : "contact";

  const fullName = str(raw.fullName, 120);
  if (!fullName) errors.fullName = "required";
  else if (fullName.length > 120) errors.fullName = "tooLong";

  const phone = str(raw.phone, 40);
  if (!phone) errors.phone = "required";
  else if (!isPhone(phone)) errors.phone = "invalidPhone";

  const email = str(raw.email, 200) || null;
  if (email && !EMAIL_RE.test(email)) errors.email = "invalidEmail";

  const preferredChannel = CHANNELS.includes(raw.preferredChannel as Channel) ? (raw.preferredChannel as Channel) : null;
  if (preferredChannel === "email" && !email) errors.email = "emailForChannel";

  const message = str(raw.message, 4000) || null;
  if (message && message.length > 4000) errors.message = "tooLong";

  const tripId = str(raw.tripId, 100) || null;
  const departureId = str(raw.departureId, 100) || null;

  const partyRaw = str(raw.partySize, 10);
  let partySize: number | null = null;
  if (partyRaw) {
    const n = Number(partyRaw);
    if (!Number.isInteger(n) || n < 1 || n > 99) errors.partySize = "invalidParty";
    else partySize = n;
  }

  const on = (v: unknown) => v === true || v === "on" || v === "1" || v === "true";
  let wantsThisDeparture = false;
  let wantsNextDeparture = false;
  if (kind === "waitlist") {
    wantsThisDeparture = on(raw.wantsThisDeparture);
    wantsNextDeparture = on(raw.wantsNextDeparture);
    if (partySize === null && !errors.partySize) errors.partySize = "required";
    if (!wantsThisDeparture && !wantsNextDeparture) errors.request = "chooseRequest";
    if (wantsThisDeparture && !departureId) errors.departureId = "chooseDeparture";
    if (!tripId) errors.tripId = "required";
  }
  if (kind === "notify_open" && !tripId) errors.tripId = "required";

  let search: LeadInput["search"] = null;
  if (kind === "notify_match") {
    const s: NonNullable<LeadInput["search"]> = {};
    const destination = str(raw.searchDestination, 120);
    if (destination) s.destination = destination;
    const from = str(raw.searchFrom, 10);
    if (DATE_RE.test(from)) s.from = from;
    const to = str(raw.searchTo, 10);
    if (DATE_RE.test(to)) s.to = to;
    const party = Number(str(raw.searchParty, 3));
    if (Number.isInteger(party) && party > 0) s.party = party;
    search = Object.keys(s).length ? s : null;
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    lead: {
      kind,
      fullName,
      phone,
      email,
      preferredChannel,
      message,
      tripId,
      departureId: kind === "waitlist" && !wantsThisDeparture ? null : departureId,
      partySize,
      wantsThisDeparture,
      wantsNextDeparture,
      search,
    },
  };
}

// ───────── rate limit ─────────

/** Simple per-key sliding window (per server instance). Enough against accidental floods and naive bots. */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): boolean => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 10_000) hits.clear();
    return true;
  };
}
