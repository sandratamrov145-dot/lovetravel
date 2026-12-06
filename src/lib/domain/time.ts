// Date helpers. Itinerary dates are local calendar dates; flight times are local
// wall-clock times at each airport. Connection gaps are computed on absolute instants.

const MS_DAY = 86_400_000;

/** Parse "YYYY-MM-DD" as a calendar date (UTC midnight, used only for arithmetic). */
export const dateToUtcMs = (d: string): number => {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
};

export const daysBetween = (from: string, to: string): number =>
  Math.round((dateToUtcMs(to) - dateToUtcMs(from)) / MS_DAY);

/** Today's local date in the business time zone (spec suggests Asia/Jerusalem). */
export const todayInZone = (tz = "Asia/Jerusalem", now = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Offset (ms) of `tz` from UTC at the given instant. */
const tzOffsetMs = (instant: number, tz: string): number => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - instant;
};

/** Convert a local wall-clock "YYYY-MM-DDTHH:mm" in an IANA zone to an absolute UTC ms instant. */
export const zonedLocalToInstant = (local: string, tz: string): number => {
  const [date, time = "00:00"] = local.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let instant = guess - tzOffsetMs(guess, tz);
  // Second pass corrects for DST transitions between guess and result.
  instant = guess - tzOffsetMs(instant, tz);
  return instant;
};
