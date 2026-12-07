import type { AdminDictionary } from "@/lib/admin/i18n";

/** ↑ ↓ submit buttons for a form that has an `op` or `dir` field. */
export default function MoveButtons({ t, name, up, down, first, last }: { t: AdminDictionary; name: string; up: string; down: string; first: boolean; last: boolean }) {
  const cls = "rounded border border-divider px-2 py-1 text-xs hover:bg-white disabled:opacity-30";
  return (
    <span className="inline-flex gap-1">
      <button name={name} value={up} disabled={first} aria-label={t.common.up} title={t.common.up} className={cls}>
        ↑
      </button>
      <button name={name} value={down} disabled={last} aria-label={t.common.down} title={t.common.down} className={cls}>
        ↓
      </button>
    </span>
  );
}
