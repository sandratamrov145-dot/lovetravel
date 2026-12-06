// Postgres connection. Works with a local Postgres and with Supabase (use the
// Supabase "connection string" as DATABASE_URL). When DATABASE_URL is not set, the
// public site falls back to the synthetic test data and the admin area is unavailable.

import "server-only";
import postgres from "postgres";

declare global {
  var __ltSql: postgres.Sql | undefined;
}

export const hasDatabase = () => !!process.env.DATABASE_URL;

export function db(): postgres.Sql {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
  // Reuse one pool across hot reloads in development.
  globalThis.__ltSql ??= postgres(process.env.DATABASE_URL, {
    max: 5,
    prepare: false, // required by Supabase's transaction pooler
    types: {
      // Keep `date` as "YYYY-MM-DD" strings: itinerary dates are local calendar dates.
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
      // Flight times are wall-clock times at the airport ("timestamp" without zone) → "YYYY-MM-DDTHH:mm".
      localTime: {
        to: 1114,
        from: [1114],
        serialize: (x: string) => x,
        parse: (x: string) => x.slice(0, 16).replace(" ", "T"),
      },
    },
  });
  return globalThis.__ltSql;
}
