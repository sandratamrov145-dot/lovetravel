"use client";

// Small form building blocks shared by the admin editors.

import type { ReactNode } from "react";

export const inputCls = "w-full rounded border border-divider bg-white px-3 py-2 text-sm";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink/60">{hint}</span>}
    </label>
  );
}

/** A Russian source-text input. Direction follows the text so mixed content stays readable. */
export function RuText({
  value,
  onChange,
  rows,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return rows ? (
    <textarea
      lang="ru"
      dir="auto"
      rows={rows}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={inputCls}
    />
  ) : (
    <input lang="ru" dir="auto" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />
  );
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-lg border border-divider bg-white/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

export function SmallButton({ children, onClick, disabled, label }: { children: ReactNode; onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded border border-divider px-2 py-1 text-xs hover:bg-white disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function StatusBanner({ kind, children }: { kind: "ok" | "error" | "info"; children: ReactNode }) {
  const cls = kind === "ok" ? "bg-green-50 text-green-900" : kind === "error" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900";
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`rounded p-3 text-sm ${cls}`}>
      {children}
    </p>
  );
}

/** Move an item within a list (for reordering days, stays and list items). */
export function move<T>(list: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
