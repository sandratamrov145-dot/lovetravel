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
- Pages read data only through `src/lib/data/repository.ts`: Postgres when `DATABASE_URL` is set, else synthetic TEST data (`sample.ts`).
- Trip text lives in the Russian `TripDoc` (`release.source`); he/en in `translation_segment` keyed by source hash.
  Editing touches only the draft release; publishing flips `content_entity.published_release_id` for all 3 languages at once.
  Departure dates/prices/seats/flights are operational and live immediately.
- Admin: `src/app/admin` (own root layout, he/ru UI per admin), writes via `src/app/admin/actions.ts` → `src/lib/admin/store.ts`.
  Every action calls `requireAdmin()` and validates with zod. Dev login cookie for now; Supabase Auth later.
- Every visitor-facing string must eventually be CMS-editable; `src/lib/i18n/dictionaries/*` are fallbacks.

- Catalog/search logic is pure and tested: `src/lib/domain/catalog.ts` (category order: pinned, then per-category manual
  order; visitor sort overrides pins; missing price sorts last; FX only for ordering) and `src/lib/domain/search.ts`
  (destination match in any language incl. aliases + descendants; full match = both dates in window and seats for the
  whole party, NULL seats = not enough; else alternatives: shifted dates, then nearby destinations by distance).
  Site structure (categories, destinations, thresholds, FX, suggestions) loads via `loadSiteStructure()`.
  Catalog admin: `src/app/admin/catalogActions.ts` → `src/lib/admin/catalogStore.ts`.

- Leads & inventory (spec §5–6): seat rules are pure in `src/lib/domain/inventory.ts`; DB commands in
  `src/lib/inventory/store.ts` lock the departure row, are idempotent by `request_id` (forms carry a fresh UUID),
  expire due holds against server time, and queue ONE `seats_freed` alert when seats free up on a full departure
  with waiters. Public forms → `src/app/[lang]/leadActions.ts` (validation `src/lib/leads/validate.ts`, honeypot,
  rate limit). Email goes through the `outbox` table only (`src/lib/mail/`), never inline with the save.
  Admin: `src/app/admin/leadActions.ts` → `src/lib/admin/leadsStore.ts`. Tests on a real DB: `TEST_DATABASE_URL`.

## Commands
`npm run dev` · `npm test` · `npm run build` · `npx eslint src`
Schema: `supabase/migrations/`. Local DB + seed: `DATABASE_URL=… scripts/db-reset-local.sh`.
Env: `DATABASE_URL`, `GOOGLE_TRANSLATE_API_KEY` (preferred) or `ANTHROPIC_API_KEY`; neither → manual translation;
`TRANSLATOR=mock` for tests; `ADMIN_SESSION_SECRET`, `ADMIN_DEV_LOGIN`; `RESEND_API_KEY` + `MAIL_FROM` (else mail waits
in the outbox), `MAIL=mock` for tests; `SITE_URL`; `CRON_SECRET` for `/api/cron`; `TEST_DATABASE_URL` for DB tests.
