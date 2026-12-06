# Love Travel — notes for AI coding tools

@AGENTS.md

Source of truth: `docs/Love-Travel-Website-Spec.md` (product, Hebrew) and
`docs/Love-Travel-Developer-Spec.md` (technical contract + acceptance tests §8).

## Stack
Next.js 16 (App Router, `src/proxy.ts` instead of middleware) · Tailwind 4 · Supabase (Postgres, Auth, Storage) · Vitest.

## Non-negotiables from the spec
- Public routes live under `src/app/[lang]` with `en | ru | he`. Generic URL → last language chosen in the
  switcher (cookie `lt_locale`), else `en`. Only the switcher writes the cookie. `lang`/`dir` on `<html>` server-side.
- Page background is exactly `--page-bg: #FAF7F6` everywhere. Brand is always written `Love Travel` (also in he/ru).
- All departure-dependent data goes through `resolveTrip()` in `src/lib/domain/resolve.ts`
  (card, page, search, PDF, share link, contact message). Never send hidden prices or hidden seat counts to the client.
- `available = NULL` means unknown, not zero. 0 → full automatically. Freed seats on a full departure stay closed
  until an admin reopens manually (waiting list priority).
- Pages read data only through `src/lib/data/repository.ts` (currently synthetic TEST data in `sample.ts`).
- Every visitor-facing string must eventually be CMS-editable; `src/lib/i18n/dictionaries/*` are fallbacks.

## Commands
`npm run dev` · `npm test` · `npm run build` · `npx eslint src`
Schema: `supabase/migrations/`.
