#!/usr/bin/env bash
# Recreate a LOCAL development database with the schema and the TEST data.
# Never run this against Supabase or production.
# Usage: scripts/db-reset-local.sh [database-name]   (default: love_travel)
set -euo pipefail
DB="${1:-love_travel}"
cd "$(dirname "$0")/.."

dropdb --if-exists "$DB"
createdb "$DB"

# Minimal stand-ins for what Supabase provides (auth schema, auth.uid(), authenticated role).
psql -q -v ON_ERROR_STOP=1 "$DB" <<'SQL'
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql as 'select null::uuid';
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
SQL

for f in supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 "$DB" -f "$f"
done

DATABASE_URL="${DATABASE_URL:-postgres:///$DB}" npx tsx scripts/seed.ts
echo "Local database '$DB' is ready."
