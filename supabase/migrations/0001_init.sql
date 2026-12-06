-- Love Travel — initial schema (spec §3 logical model, §5 inventory rules).
-- Localized text is stored as jsonb {"en": "...", "ru": "...", "he": "..."}.
-- Itinerary dates are `date` (local), system times are `timestamptz`.
-- Prices are integer minor units with a currency code.

create extension if not exists "pgcrypto";

-- ───────────── enums ─────────────
create type currency_code as enum ('ILS', 'USD', 'EUR');
create type walking_level as enum ('easy', 'moderate', 'challenging');
create type trip_status as enum ('planning', 'active');
create type registration_state as enum ('open', 'full');
create type flight_direction as enum ('outbound', 'return');
create type locale_code as enum ('en', 'ru', 'he');
create type admin_locale as enum ('he', 'ru');
create type lead_kind as enum ('contact', 'waitlist', 'notify_open', 'notify_match', 'next_departure', 'manual');
create type lead_source as enum ('site_form', 'whatsapp', 'facebook', 'phone', 'email', 'other');
create type lead_status as enum ('new', 'in_progress', 'done');
create type contact_channel as enum ('whatsapp', 'phone', 'email');
create type hold_status as enum ('active', 'converted', 'released', 'expired');
create type release_state as enum ('draft', 'in_review', 'approved', 'scheduled', 'published', 'superseded');
create type rating_source as enum ('google', 'tripadvisor', 'booking');

-- ───────────── admins & settings ─────────────
-- Two admins with identical permissions (Sandra, Evelina). Linked to Supabase Auth users.
create table admin (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  ui_locale admin_locale not null default 'he',
  created_at timestamptz not null default now()
);

create table site_settings (
  id boolean primary key default true check (id), -- single row
  notify_primary_email text,           -- Evelina
  notify_extra_email text,             -- optional copy recipient
  whatsapp_number text,
  contact_email text,
  search_max_distance_km integer check (search_max_distance_km > 0),
  search_max_week_shift integer check (search_max_week_shift >= 0),
  business_time_zone text not null default 'Asia/Jerusalem',
  updated_at timestamptz not null default now()
);
insert into site_settings default values;

create table exchange_rate (
  rate_date date not null,
  currency currency_code not null,
  to_ils numeric(12, 6) not null check (to_ils > 0), -- used for sorting only
  primary key (rate_date, currency)
);

-- ───────────── destinations & categories ─────────────
create table destination (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references destination (id),
  kind text not null default 'city',             -- city / country / region
  name jsonb not null,                           -- display name per locale
  aliases text[] not null default '{}',          -- names in he/ru/en for matching ("פריז", "Париж", "Paris")
  keywords text[] not null default '{}',
  lat double precision,
  lng double precision
);
create index destination_aliases_idx on destination using gin (aliases);

create table category (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references category (id),
  slug text not null unique,
  name jsonb not null,
  sort_order integer not null default 0,
  visible boolean not null default true
);

-- ───────────── hotels ─────────────
create table hotel (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  image_asset_id uuid,
  evelina_note jsonb,
  rating_provider rating_source,
  rating_external_id text,      -- e.g. Google Place ID
  rating_score numeric(4, 2),
  rating_scale numeric(4, 2),
  rating_reviews_url text,
  rating_fetched_at timestamptz
);

-- ───────────── trips (itinerary) ─────────────
create table trip (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,           -- the URL never changes, even after departures end
  status trip_status not null default 'planning',
  hero_asset_id uuid,
  walking_level walking_level not null default 'moderate',
  flights_included boolean,            -- null = not stated yet
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
  -- All localized fields (title, summary, description, season estimate, guide language,
  -- group size, walking note, included/extras, payment terms) live in the release content.
);

create table trip_destination (
  trip_id uuid not null references trip (id) on delete cascade,
  destination_id uuid not null references destination (id),
  primary key (trip_id, destination_id)
);

create table trip_category (
  trip_id uuid not null references trip (id) on delete cascade,
  category_id uuid not null references category (id) on delete cascade,
  sort_order integer not null default 0,   -- manual order per category
  pinned boolean not null default false,   -- pin per category
  primary key (trip_id, category_id)
);

create table trip_day (
  id uuid primary key default gen_random_uuid(), -- stable id referenced by overrides
  trip_id uuid not null references trip (id) on delete cascade,
  sort_order integer not null
);

create table trip_stay (
  id uuid primary key default gen_random_uuid(), -- stable id referenced by overrides
  trip_id uuid not null references trip (id) on delete cascade,
  sort_order integer not null,
  hotel_id uuid not null references hotel (id),
  nights integer not null check (nights > 0)
);

-- ───────────── departures ─────────────
create table departure (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip (id) on delete cascade,
  published boolean not null default false,
  start_date date,
  end_date date,
  registration_state registration_state not null default 'open',
  currency currency_code not null default 'ILS',
  price_single integer check (price_single >= 0),
  price_couple integer check (price_couple >= 0),
  show_price_single boolean not null default true,
  show_price_couple boolean not null default false,
  available integer check (available >= 0), -- NULL = unknown, not zero
  show_available boolean not null default false,
  version integer not null default 1,        -- optimistic concurrency for inventory actions
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date),
  -- a published departure needs its dates
  check (not published or (start_date is not null and end_date is not null))
);
create index departure_trip_idx on departure (trip_id, start_date);

-- Saving 0 seats marks the departure full automatically (spec "מסלול אחד ומספר מועדי יציאה").
-- Freed seats on a full departure do NOT reopen it — only a manual reopen does.
create function departure_auto_full() returns trigger language plpgsql as $$
begin
  if new.available = 0 then
    new.registration_state := 'full';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger departure_auto_full before insert or update on departure
  for each row execute function departure_auto_full();

-- Overrides per departure, by stable id. Missing column = inherit; hidden = explicit hide.
create table departure_day_override (
  departure_id uuid not null references departure (id) on delete cascade,
  day_id uuid not null references trip_day (id) on delete cascade,
  hidden boolean not null default false,
  primary key (departure_id, day_id)
  -- localized replacement text lives in release content keyed by (departure_id, day_id)
);

create table departure_stay_override (
  departure_id uuid not null references departure (id) on delete cascade,
  stay_id uuid not null references trip_stay (id) on delete cascade,
  hotel_id uuid references hotel (id),
  nights integer check (nights > 0),
  hidden boolean not null default false,
  primary key (departure_id, stay_id)
);

create table flight_segment (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references departure (id) on delete cascade,
  direction flight_direction not null,
  sort_order integer not null,
  airline text,
  flight_number text,
  from_airport text not null,
  to_airport text not null,
  depart_local timestamp,   -- wall-clock at the departure airport
  depart_tz text not null,
  arrive_local timestamp,   -- wall-clock at the arrival airport
  arrive_tz text not null
);

-- Every override row must belong to the same trip as its departure (spec §3).
create function check_override_same_trip() returns trigger language plpgsql as $$
declare dep_trip uuid; item_trip uuid;
begin
  select trip_id into dep_trip from departure where id = new.departure_id;
  if tg_table_name = 'departure_day_override' then
    select trip_id into item_trip from trip_day where id = new.day_id;
  else
    select trip_id into item_trip from trip_stay where id = new.stay_id;
  end if;
  if dep_trip is distinct from item_trip then
    raise exception 'override item belongs to a different trip';
  end if;
  return new;
end $$;
create trigger day_override_same_trip before insert or update on departure_day_override
  for each row execute function check_override_same_trip();
create trigger stay_override_same_trip before insert or update on departure_stay_override
  for each row execute function check_override_same_trip();

-- ───────────── content releases & translation ─────────────
-- Content is edited in Russian, auto-translated to he/en per segment, reviewed and
-- published as ONE release for all three languages. The previous release keeps serving
-- until the new one is approved (spec "שפות ותהליך הפרסום").
create table content_entity (
  id uuid primary key default gen_random_uuid(),
  kind text not null,            -- trip / article / page / home / menu / footer / ui_strings / album ...
  ref_id uuid,                   -- e.g. trip.id
  published_release_id uuid,     -- single pointer for all three languages
  unique (kind, ref_id)
);

create table release (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references content_entity (id) on delete cascade,
  state release_state not null default 'draft',
  version integer not null default 1,
  scheduled_at timestamptz,      -- articles only; shown to the admin with its time zone
  published_at timestamptz,      -- the real publish moment (shown on articles)
  created_by uuid references admin (id),
  created_at timestamptz not null default now()
);
alter table content_entity add constraint content_entity_published_fk
  foreign key (published_release_id) references release (id);

create table translation_segment (
  release_id uuid not null references release (id) on delete cascade,
  segment_key text not null,     -- stable key, e.g. "day:{uuid}:body" or "dep:{uuid}:note"
  locale locale_code not null,
  source_hash text not null,     -- hash of the Russian source this text was made from
  text text not null default '',
  machine_text text,             -- last machine translation, kept for comparison
  manually_edited boolean not null default false,
  approved boolean not null default false,
  primary key (release_id, segment_key, locale)
);

create table glossary_term (
  id uuid primary key default gen_random_uuid(),
  en text not null,
  ru text not null,
  he text not null,
  note text
);
-- The brand is always written "Love Travel" in every language.
insert into glossary_term (en, ru, he, note) values ('Love Travel', 'Love Travel', 'Love Travel', 'brand — never translate');

-- ───────────── media, gallery, blog, home ─────────────
create table asset (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null,    -- Supabase Storage, not the database
  media_type text not null check (media_type in ('image', 'video')),
  mime text not null,
  width integer,
  height integer,
  processing_state text not null default 'ready',
  created_at timestamptz not null default now()
);

create table album (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references departure (id),
  slug text not null unique,
  cover_asset_id uuid references asset (id),
  pinned boolean not null default false,
  published_at timestamptz
);

create table album_item (
  album_id uuid not null references album (id) on delete cascade,
  asset_id uuid not null references asset (id),
  sort_order integer not null,
  primary key (album_id, asset_id)
);

create table article (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  hero_asset_id uuid references asset (id),
  featured boolean not null default false,
  cta_mode text not null default 'auto' check (cta_mode in ('auto', 'hidden', 'custom')),
  cta_url text
);

create table article_destination (
  article_id uuid references article (id) on delete cascade,
  destination_id uuid references destination (id),
  primary key (article_id, destination_id)
);

create table topic (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name jsonb not null
);

create table article_topic (
  article_id uuid references article (id) on delete cascade,
  topic_id uuid references topic (id),
  primary key (article_id, topic_id)
);

create table recommendation (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trip (id),
  author_name text not null,
  featured_on text[] not null default '{}'  -- 'album' | 'trip' | 'home'
);

-- Home sections, menus and curated lists: area + order + visibility + target.
create table display_item (
  id uuid primary key default gen_random_uuid(),
  area text not null,        -- home_section / mega_menu / category_articles / search_destinations / search_trips / footer ...
  parent_key text,           -- e.g. category id for mega menu entries
  item_type text not null,   -- hero / upcoming_trips / search / evelina / album / articles / whatsapp / link / trip / article / video ...
  ref_id uuid,
  link_url text,
  sort_order integer not null default 0,
  visible boolean not null default true,
  settings jsonb not null default '{}'
);

-- ───────────── leads, waitlist, inventory ─────────────
create table lead (
  id uuid primary key default gen_random_uuid(),
  kind lead_kind not null,
  source lead_source not null default 'site_form',
  locale locale_code not null,
  full_name text not null,
  phone text not null,
  email text,
  preferred_channel contact_channel,
  message text,
  trip_id uuid references trip (id),
  departure_id uuid references departure (id),
  party_size integer check (party_size >= 1),
  search_snapshot jsonb,              -- original search for "notify me" requests
  status lead_status not null default 'new',
  assignee_id uuid references admin (id),
  internal_note text,                 -- visible to admins only
  created_at timestamptz not null default now(),
  -- email is required only when the visitor chose email as the reply channel
  check (preferred_channel is distinct from 'email' or email is not null)
);
create index lead_list_idx on lead (created_at desc);

-- Waitlist intents: "a place on this departure" and "the next departure" are stored separately.
create table wait_request (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references lead (id) on delete cascade,
  departure_id uuid references departure (id), -- null = next departure of the trip
  trip_id uuid not null references trip (id),
  party_size integer not null check (party_size >= 1),
  wants_this_departure boolean not null,
  joined_at timestamptz not null default now(),
  offered_by uuid references admin (id),
  offered_at timestamptz,
  removed_at timestamptz                         -- removed from the list; lead is kept
);

create table hold (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references departure (id),
  wait_request_id uuid references wait_request (id),
  quantity integer not null check (quantity > 0),
  expires_at timestamptz not null,
  status hold_status not null default 'active',
  created_by uuid references admin (id),
  created_at timestamptz not null default now()
);

create table registration (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references departure (id),
  lead_id uuid not null references lead (id),
  travelers integer not null check (travelers >= 0), -- reduced on partial cancellation
  created_by uuid references admin (id),
  created_at timestamptz not null default now()
);

-- Audit of every seat change. request_id makes each command idempotent:
-- repeating the same registration/cancellation/hold never changes the balance twice.
create table inventory_change (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references departure (id),
  request_id text not null unique,
  action text not null,         -- register / hold / convert / release / expire / reduce / cancel / adjust / close / reopen
  delta integer not null,       -- signed change of `available`
  registration_id uuid references registration (id),
  hold_id uuid references hold (id),
  admin_id uuid references admin (id),
  created_at timestamptz not null default now()
);

-- ───────────── outbox & analytics ─────────────
create table outbox (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,   -- one job per recipient × message type × event
  kind text not null,
  recipient text not null,
  payload jsonb not null,
  attempts integer not null default 0,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

-- Public usage events: no personal data, contact details or admin notes.
create table usage_event (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('page_view', 'contact_click')),
  visitor_id text not null,          -- anonymous browser id
  locale locale_code not null,
  path text not null,
  trip_id uuid,
  departure_id uuid,
  channel text,                      -- whatsapp / email for contact_click
  occurred_at timestamptz not null default now()
);
create index usage_event_time_idx on usage_event (occurred_at);

-- ───────────── row level security ─────────────
-- Public visitors never read tables directly; the site reads published content through
-- server code with the service key. Admins (rows in `admin`) get full access.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy admin_all on %I for all to authenticated using (exists (select 1 from admin a where a.id = auth.uid())) with check (exists (select 1 from admin a where a.id = auth.uid()))',
      t);
  end loop;
end $$;
