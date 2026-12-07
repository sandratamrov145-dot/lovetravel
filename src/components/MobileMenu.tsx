"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

interface Item {
  href: string;
  label: string;
  nested?: boolean;
}

/** Tap-to-open menu for narrow screens. Escape closes it and returns focus to the toggle. */
export default function MobileMenu({ items, openLabel, closeLabel }: { items: Item[]; openLabel: string; closeLabel: string }) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((v) => !v)}
        className="rounded p-2"
      >
        <span className="sr-only">{open ? closeLabel : openLabel}</span>
        <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <ul id="mobile-menu" className="absolute inset-x-0 top-full z-30 max-h-[80vh] overflow-y-auto border-b border-divider bg-page px-4 py-2 shadow-sm">
          {items.map((i) => (
            <li key={i.href}>
              <Link href={i.href} onClick={() => setOpen(false)} className={i.nested ? "block py-2 ps-5 text-ink/80" : "block py-3 text-lg"}>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
