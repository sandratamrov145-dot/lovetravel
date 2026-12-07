import { SORT_KEYS, type PriceKind, type SortKey } from "@/lib/domain/catalog";
import type { Dictionary } from "@/lib/i18n";

/**
 * Visitor sort for a catalog/category page. Changes only this visitor's view (URL parameters).
 * The price comparison kind applies to price sorting only.
 */
export default function SortControls({
  t,
  sort,
  priceKind,
  action,
}: {
  t: Dictionary;
  sort: SortKey;
  priceKind: PriceKind;
  action: string;
}) {
  const c = t.catalog;
  const select = "rounded-md border border-divider bg-white px-2 py-1.5 text-sm";
  return (
    <form action={action} method="get" className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">
        <span>{c.sortLabel}</span>
        <select name="sort" defaultValue={sort} className={select}>
          {SORT_KEYS.map((k) => (
            <option key={k} value={k}>
              {c.sort[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        <span>{c.priceKind}</span>
        <select name="price" defaultValue={priceKind} className={select}>
          <option value="single">{c.single}</option>
          <option value="couple">{c.couple}</option>
        </select>
      </label>
      <button className="rounded-md border border-action px-3 py-1.5 text-sm text-action hover:bg-white">{c.apply}</button>
    </form>
  );
}
