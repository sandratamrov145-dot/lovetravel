import { adminContext } from "@/lib/admin/context";
import { loadHotels } from "@/lib/content/store";
import { createHotelAction } from "../actions";

export default async function HotelsPage() {
  const { t } = await adminContext();
  const hotels = await loadHotels();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">{t.hotels.title}</h1>
      <p className="text-sm text-ink/70">{t.hotels.hint}</p>
      <ul className="divide-y divide-divider rounded-lg border border-divider bg-white/60">
        {hotels.map((h) => (
          <li key={h.id} className="flex items-center justify-between gap-4 p-3 text-sm">
            <span dir="auto">{h.name}</span>
            <span className="text-ink/70" dir="ltr">
              {h.rating ? `★ ${h.rating.score}/${h.rating.scale} · ${h.rating.source}` : t.hotels.noRating}
            </span>
          </li>
        ))}
      </ul>
      <form action={createHotelAction} className="flex max-w-xl gap-2">
        <input name="name" required dir="auto" placeholder={t.hotels.name} aria-label={t.hotels.name} className="flex-1 rounded border border-divider bg-white px-3 py-2 text-sm" />
        <button className="rounded-md bg-action px-4 py-2 text-sm text-white">{t.common.add}</button>
      </form>
    </div>
  );
}
