"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SEGMENTS = ["", "/departures", "/catalog", "/translations", "/preview"];

export default function TripTabs({ base, labels }: { base: string; labels: string[] }) {
  const pathname = usePathname();
  const active = SEGMENTS.reduce((best, seg, i) => (pathname.startsWith(base + seg) && seg.length >= SEGMENTS[best].length ? i : best), 0);
  return (
    <nav className="flex flex-wrap gap-1 border-b border-divider">
      {SEGMENTS.map((seg, i) => (
        <Link
          key={seg}
          href={base + seg}
          aria-current={i === active ? "page" : undefined}
          className={`-mb-px rounded-t border px-4 py-2 text-sm ${
            i === active ? "border-divider border-b-page bg-page font-medium" : "border-transparent text-ink/70 hover:text-action"
          }`}
        >
          {labels[i]}
        </Link>
      ))}
    </nav>
  );
}
