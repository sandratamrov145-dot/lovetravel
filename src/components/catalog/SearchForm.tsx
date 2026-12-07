import type { SearchQuery } from "@/lib/domain/search";
import type { Destination } from "@/lib/domain/types";
import type { Dictionary, Locale } from "@/lib/i18n";

/**
 * Search by any combination of destination, dates and travelers (spec "חיפוש טיולים").
 * A plain GET form: works without JavaScript and the URL can be shared.
 * The destination list offers names in the page language; names in the other two
 * languages are still recognized when typed.
 */
export default function SearchForm({
  locale,
  t,
  destinations,
  query = {},
  compact = false,
}: {
  locale: Locale;
  t: Dictionary;
  destinations: Destination[];
  query?: SearchQuery;
  compact?: boolean;
}) {
  const s = t.search;
  const input = "w-full rounded-md border border-divider bg-white px-3 py-2";
  const listId = `dest-list-${compact ? "c" : "f"}`;
  return (
    <form action={`/${locale}/search`} method="get" role="search" aria-label={s.title} className="rounded-lg border border-divider bg-white/70 p-4">
      <div className={`grid gap-3 ${compact ? "" : "md:grid-cols-[2fr_1fr_1fr_8rem_auto]"} items-end`}>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{s.destination}</span>
          <input
            name="destination"
            list={listId}
            defaultValue={query.destination ?? ""}
            placeholder={s.destinationPlaceholder}
            autoComplete="off"
            className={input}
          />
          <datalist id={listId}>
            {destinations.map((d) => (
              <option key={d.id} value={d.name[locale]} />
            ))}
          </datalist>
        </label>
        <div className={compact ? "grid grid-cols-2 gap-3" : "contents"}>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">{s.from}</span>
            <input type="date" name="from" defaultValue={query.from ?? ""} className={input} />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium">{s.to}</span>
            <input type="date" name="to" defaultValue={query.to ?? ""} className={input} />
          </label>
        </div>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{s.party}</span>
          <input type="number" name="party" min={1} max={50} inputMode="numeric" defaultValue={query.partySize ?? ""} className={input} />
        </label>
        <button className="rounded-md bg-action px-6 py-2 font-medium text-white hover:bg-action/90">{s.submit}</button>
      </div>
    </form>
  );
}
