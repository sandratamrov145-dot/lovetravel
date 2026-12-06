import type { VisiblePrice } from "@/lib/domain/resolve";
import { formatMoney } from "@/lib/domain/format";
import type { Dictionary, Locale } from "@/lib/i18n";

/** Shows only the prices the admins chose to publish, each with a clear label, in the departure's currency. */
export default function PriceList({ prices, locale, t, large = false }: { prices: VisiblePrice[]; locale: Locale; t: Dictionary; large?: boolean }) {
  if (prices.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1">
      {prices.map((p) => (
        <div key={p.kind}>
          <dt className="text-xs text-ink/70">{p.kind === "single" ? t.trips.pricePerPerson : t.trips.pricePerCouple}</dt>
          <dd className={`font-semibold ${large ? "text-2xl" : "text-lg"}`}>{formatMoney(p.amount, p.currency, locale)}</dd>
        </div>
      ))}
    </dl>
  );
}
