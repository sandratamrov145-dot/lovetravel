// Loads the synthetic TEST data (src/lib/data/sample.ts) into the database as published
// content, plus two admin accounts. For local development and the acceptance-test environment.
// Usage: DATABASE_URL=... npx tsx scripts/seed.ts

import { createHash } from "node:crypto";
import postgres from "postgres";
import { categories, contact as sampleContact, departures, destinations, fxToIls, hotels, searchSettings, searchSuggestions, tripCategories, trips } from "../src/lib/data/sample";
import { extractSegments, hashText, type TripDoc } from "../src/lib/content/tripDoc";
import type { Localized } from "../src/lib/domain/types";

const sql = postgres(process.env.DATABASE_URL!, { prepare: false, onnotice: () => {} });

/** Stable UUID derived from a readable test id, so re-running the seed gives the same ids. */
const uid = (name: string) => {
  const h = createHash("sha1").update(`love-travel:${name}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const ru = (l: Localized | null | undefined) => l?.ru ?? "";

async function main() {
  await sql.begin(async (tx) => {
    // Admins (local only: Supabase creates auth.users through sign-up).
    for (const a of [
      { key: "sandra", name: "Sandra", email: "sandra@example.test", locale: "he" },
      { key: "evelina", name: "Evelina", email: "evelina@example.test", locale: "ru" },
    ]) {
      const id = uid(`admin-${a.key}`);
      await tx`insert into auth.users (id) values (${id}) on conflict do nothing`;
      await tx`insert into admin (id, display_name, email, ui_locale) values (${id}, ${a.name}, ${a.email}, ${a.locale})
               on conflict (id) do nothing`;
    }

    for (const c of categories) {
      await tx`insert into category (id, parent_id, slug, name, sort_order, visible) values (
        ${uid(c.id)}, ${c.parentId ? uid(c.parentId) : null}, ${c.slug}, ${tx.json(c.name)}, ${c.order}, ${c.visible})`;
    }

    for (const d of destinations) {
      await tx`insert into destination (id, parent_id, kind, name, aliases, keywords, lat, lng) values (
        ${uid(d.id)}, ${d.parentId ? uid(d.parentId) : null}, ${d.kind}, ${tx.json(d.name)}, ${d.aliases}, ${d.keywords}, ${d.lat}, ${d.lng})`;
    }

    // TEST contact details (example.test / a 050-000 number never reach real people).
    await tx`insert into site_settings (id, search_max_distance_km, search_max_week_shift, notify_primary_email, whatsapp_number, contact_email)
             values (true, ${searchSettings.maxDistanceKm}, ${searchSettings.maxWeekShift}, 'evelina@example.test', ${sampleContact.whatsapp}, ${sampleContact.email})
             on conflict (id) do update set search_max_distance_km = excluded.search_max_distance_km,
               search_max_week_shift = excluded.search_max_week_shift, notify_primary_email = excluded.notify_primary_email,
               whatsapp_number = excluded.whatsapp_number, contact_email = excluded.contact_email`;
    for (const cur of ["USD", "EUR"] as const) {
      await tx`insert into exchange_rate (rate_date, currency, to_ils) values (current_date, ${cur}, ${fxToIls[cur]!})`;
    }
    for (const [i, id] of searchSuggestions.destinationIds.entries()) {
      await tx`insert into display_item (area, item_type, ref_id, sort_order) values ('search_destinations', 'destination', ${uid(id)}, ${i + 1})`;
    }
    for (const [i, id] of searchSuggestions.tripIds.entries()) {
      await tx`insert into display_item (area, item_type, ref_id, sort_order) values ('search_trips', 'trip', ${uid(id)}, ${i + 1})`;
    }

    for (const h of hotels) {
      await tx`insert into hotel (id, name, evelina_note, rating_provider, rating_score, rating_scale, rating_reviews_url)
        values (${uid(h.id)}, ${h.name}, ${h.evelinaNote ? tx.json(h.evelinaNote) : null}, ${h.rating?.source ?? null},
                ${h.rating?.score ?? null}, ${h.rating?.scale ?? null}, ${h.rating?.reviewsUrl ?? null})`;
    }

    for (const t of trips) {
      const tripId = uid(t.id);
      await tx`insert into trip (id, slug, status, walking_level, flights_included)
               values (${tripId}, ${t.slug}, ${t.status}, ${t.walkingLevel}, ${t.flightsIncluded})`;
      for (const destId of t.destinationIds) {
        await tx`insert into trip_destination (trip_id, destination_id) values (${tripId}, ${uid(destId)})`;
      }
      for (const tc of tripCategories.filter((x) => x.tripId === t.id)) {
        await tx`insert into trip_category (trip_id, category_id, sort_order, pinned)
                 values (${tripId}, ${uid(tc.categoryId)}, ${tc.order}, ${tc.pinned})`;
      }

      const tripDeps = departures.filter((d) => d.tripId === t.id);
      const doc: TripDoc = {
        title: ru(t.title),
        summary: ru(t.summary),
        description: ru(t.description),
        seasonEstimate: ru(t.seasonEstimate),
        guideLanguage: ru(t.guideLanguage),
        groupSize: ru(t.groupSize),
        walkingNote: ru(t.walkingNote),
        paymentTerms: ru(t.paymentTerms),
        included: t.included.map((l, i) => ({ id: `inc${i + 1}`, text: l.ru })),
        extras: t.extras.map((l, i) => ({ id: `ext${i + 1}`, text: l.ru })),
        heroImageUrl: t.heroImageUrl,
        walkingLevel: t.walkingLevel,
        flightsIncluded: t.flightsIncluded,
        days: t.days.map((d) => ({ id: d.id, destination: d.destination.ru, highlight: d.highlight.ru, body: d.body.ru })),
        stays: t.stays.map((s) => ({ id: s.id, hotelId: uid(s.hotelId), town: s.town.ru, nights: s.nights })),
        departures: Object.fromEntries(
          tripDeps.map((d) => [
            uid(d.id),
            {
              note: d.note ? d.note.ru : undefined,
              baggage: {
                outbound: d.baggage.outbound?.ru,
                return: d.baggage.return?.ru,
              },
              dayOverrides: d.dayOverrides.map((o) => ({
                dayId: o.dayId,
                destination: o.destination?.ru,
                highlight: o.highlight?.ru,
                body: o.body?.ru,
                hidden: o.hidden,
              })),
              stayOverrides: d.stayOverrides.map((o) => ({
                stayId: o.stayId,
                hotelId: o.hotelId ? uid(o.hotelId) : undefined,
                town: o.town?.ru,
                nights: o.nights,
                hidden: o.hidden,
              })),
            },
          ]),
        ),
      };

      // Find the he/en text of every segment from the localized sample data.
      const localized = new Map<string, Localized>();
      const put = (key: string, l: Localized | null | undefined) => l && localized.set(key, l);
      for (const k of ["title", "summary", "description", "seasonEstimate", "guideLanguage", "groupSize", "walkingNote", "paymentTerms"] as const)
        put(k, t[k] as Localized | null);
      t.included.forEach((l, i) => put(`included.inc${i + 1}`, l));
      t.extras.forEach((l, i) => put(`extras.ext${i + 1}`, l));
      t.days.forEach((d) => {
        put(`day.${d.id}.destination`, d.destination);
        put(`day.${d.id}.highlight`, d.highlight);
        put(`day.${d.id}.body`, d.body);
      });
      t.stays.forEach((s) => put(`stay.${s.id}.town`, s.town));
      for (const d of tripDeps) {
        const p = `dep.${uid(d.id)}`;
        put(`${p}.note`, d.note);
        put(`${p}.baggage.outbound`, d.baggage.outbound);
        put(`${p}.baggage.return`, d.baggage.return);
        d.dayOverrides.forEach((o) => {
          put(`${p}.day.${o.dayId}.destination`, o.destination);
          put(`${p}.day.${o.dayId}.highlight`, o.highlight);
          put(`${p}.day.${o.dayId}.body`, o.body);
        });
        d.stayOverrides.forEach((o) => put(`${p}.stay.${o.stayId}.town`, o.town));
      }

      const [entity] = await tx<{ id: string }[]>`insert into content_entity (kind, ref_id) values ('trip', ${tripId}) returning id`;
      const [release] = await tx<{ id: string }[]>`
        insert into release (entity_id, state, version, source, published_at)
        values (${entity.id}, 'published', 1, ${tx.json(JSON.parse(JSON.stringify(doc)))}, now()) returning id`;
      for (const seg of extractSegments(doc)) {
        const l = localized.get(seg.key);
        for (const locale of ["he", "en"] as const) {
          await tx`insert into translation_segment (release_id, segment_key, locale, source_hash, text, approved)
                   values (${release.id}, ${seg.key}, ${locale}, ${hashText(seg.ru)}, ${l?.[locale] ?? seg.ru}, true)`;
        }
      }
      await tx`update content_entity set published_release_id = ${release.id} where id = ${entity.id}`;

      for (const d of tripDeps) {
        const depId = uid(d.id);
        await tx`insert into departure (id, trip_id, published, start_date, end_date, registration_state, currency,
                   price_single, price_couple, show_price_single, show_price_couple, available, show_available)
                 values (${depId}, ${tripId}, ${d.published}, ${d.startDate}, ${d.endDate}, ${d.registrationState}, ${d.currency},
                   ${d.priceSingle}, ${d.priceCouple}, ${d.showPriceSingle}, ${d.showPriceCouple}, ${d.available}, ${d.showAvailable})`;
        for (const f of d.flights) {
          await tx`insert into flight_segment (departure_id, direction, sort_order, airline, flight_number, from_airport, to_airport,
                     depart_local, depart_tz, arrive_local, arrive_tz)
                   values (${depId}, ${f.direction}, ${f.order}, ${f.airline ?? null}, ${f.flightNumber ?? null}, ${f.fromAirport},
                     ${f.toAirport}, ${f.departLocal ?? null}, ${f.departTz}, ${f.arriveLocal ?? null}, ${f.arriveTz})`;
        }
      }
    }
  });
  console.log("Seeded TEST data.");
  await sql.end();
}

main().catch(async (err) => {
  console.error(err);
  await sql.end();
  process.exit(1);
});
