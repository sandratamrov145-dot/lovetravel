"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

export interface MegaMenuEntry {
  label: string;
  href: string;
  children: { label: string; href: string }[];
}

/**
 * Wide category menu (spec "קטגוריות וניווט"): opens on mouse hover, on tap and from the keyboard
 * (Enter/Space/ArrowDown). Escape closes it and returns focus to the button that opened it.
 * Sub-categories on top; related articles below a divider arrive with the blog (step 5).
 */
export default function MegaMenu({ entry, allLabel }: { entry: MegaMenuEntry; allLabel: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLLIElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };
  useEffect(() => cancelClose, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <li
      ref={root}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return; // touch opens on tap only
        cancelClose();
        setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        closeTimer.current = setTimeout(() => setOpen(false), 150);
      }}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => root.current?.querySelector<HTMLAnchorElement>(`[id="${id}"] a`)?.focus());
          }
        }}
        className="inline-flex items-center gap-1 py-2 hover:text-action aria-expanded:text-action"
      >
        {entry.label}
        <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className={`transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      <div
        id={id}
        hidden={!open}
        className="absolute inset-x-0 top-full z-30 border-y border-divider bg-page shadow-md"
      >
        <div className="mx-auto max-w-6xl px-4 py-6">
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
            {entry.children.map((c) => (
              <li key={c.href}>
                <Link href={c.href} onClick={() => setOpen(false)} className="block py-1.5 text-lg hover:text-action">
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-divider pt-4">
            <Link href={entry.href} onClick={() => setOpen(false)} className="font-medium text-action underline-offset-4 hover:underline">
              {allLabel}
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}
