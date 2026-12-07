-- MotoCare core schema.
-- Conventions: every user-owned row has user_id -> auth.users; every child row references its
-- motorcycle through a COMPOSITE foreign key (motorcycle_id, user_id) so a row can never be
-- attached to another user's motorcycle, even if RLS were misconfigured.

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- profiles & preferences ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  language text not null default 'fr' check (language in ('fr', 'ar', 'en')),
  currency text not null default 'MAD' check (currency ~ '^[A-Z]{3}$'),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  notify_maintenance boolean not null default true,
  notify_documents boolean not null default true,
  notify_custom boolean not null default true,
  reminder_lead_days integer not null default 7 check (reminder_lead_days between 0 and 90),
  reminder_lead_km integer not null default 300 check (reminder_lead_km between 0 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- motorcycles ----------
create table public.motorcycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  brand text not null check (char_length(brand) between 1 and 60),
  model text not null check (char_length(model) between 1 and 80),
  year integer check (year between 1900 and 2100),
  engine_cc integer check (engine_cc between 1 and 3000),
  registration_number text check (registration_number is null or char_length(registration_number) between 1 and 30),
  current_mileage integer not null default 0 check (current_mileage >= 0),
  purchase_date date,
  tank_capacity_l numeric(5, 2) check (tank_capacity_l > 0 and tank_capacity_l <= 99),
  avg_consumption_l100 numeric(5, 2) check (avg_consumption_l100 > 0 and avg_consumption_l100 <= 99),
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index motorcycles_user_idx on public.motorcycles (user_id, created_at desc);
create unique index motorcycles_user_registration_uq on public.motorcycles (user_id, lower(registration_number))
  where registration_number is not null;

-- ---------- maintenance ----------
create table public.maintenance_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid not null,
  service_type text not null check (service_type in
    ('oil_change','oil_filter','air_filter','brake_pads','tires','chain','battery','inspection','custom')),
  title text not null check (char_length(title) between 1 and 100),
  interval_km integer check (interval_km > 0),
  interval_days integer check (interval_days > 0),
  last_done_mileage integer check (last_done_mileage >= 0),
  last_done_on date,
  next_due_mileage integer check (next_due_mileage >= 0),
  next_due_on date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_has_interval check (interval_km is not null or interval_days is not null),
  unique (id, user_id),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);
create index maintenance_schedules_moto_idx on public.maintenance_schedules (motorcycle_id, is_active);
create index maintenance_schedules_due_idx on public.maintenance_schedules (user_id, next_due_on) where is_active;

create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid not null,
  schedule_id uuid,
  service_type text not null check (service_type in
    ('oil_change','oil_filter','air_filter','brake_pads','tires','chain','battery','inspection','custom')),
  title text not null check (char_length(title) between 1 and 100),
  performed_on date not null,
  mileage integer not null check (mileage >= 0),
  cost numeric(10, 2) not null default 0 check (cost >= 0),
  notes text check (char_length(notes) <= 2000),
  receipt_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade,
  foreign key (schedule_id, user_id) references public.maintenance_schedules (id, user_id) on delete set null (schedule_id)
);
create index maintenance_records_moto_idx on public.maintenance_records (motorcycle_id, performed_on desc);
create index maintenance_records_user_idx on public.maintenance_records (user_id, performed_on desc);

-- ---------- fuel ----------
create table public.fuel_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid not null,
  filled_on date not null,
  odometer integer not null check (odometer >= 0),
  liters numeric(7, 2) not null check (liters > 0 and liters <= 999),
  total_price numeric(10, 2) not null check (total_price >= 0),
  price_per_liter numeric(8, 3) generated always as (round(total_price / nullif(liters, 0), 3)) stored,
  is_full_tank boolean not null default true,
  station text check (char_length(station) <= 80),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);
create index fuel_records_moto_idx on public.fuel_records (motorcycle_id, odometer desc);
create index fuel_records_user_date_idx on public.fuel_records (user_id, filled_on desc);

-- ---------- trips ----------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid not null,
  title text not null check (char_length(title) between 1 and 100),
  destination text check (char_length(destination) <= 120),
  started_on date not null,
  start_odometer integer not null check (start_odometer >= 0),
  end_odometer integer not null check (end_odometer >= 0),
  distance_km integer generated always as (end_odometer - start_odometer) stored,
  tracked_with_gps boolean not null default false,
  gps_distance_km numeric(8, 2) check (gps_distance_km >= 0),
  notes text check (char_length(notes) <= 2000),
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trip_odometer_order check (end_odometer >= start_odometer),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);
create index trips_moto_idx on public.trips (motorcycle_id, started_on desc);
create index trips_favorites_idx on public.trips (user_id) where is_favorite;

-- ---------- expenses ----------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid,
  category text not null check (category in
    ('fuel','maintenance','repair','insurance','registration','equipment','other')),
  amount numeric(10, 2) not null check (amount >= 0),
  spent_on date not null,
  description text check (char_length(description) <= 200),
  -- Rows mirrored from fuel_records / maintenance_records by triggers (never double-entered).
  source_table text check (source_table in ('fuel_records', 'maintenance_records')),
  source_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expense_source_pair check ((source_table is null) = (source_id is null)),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);
create unique index expenses_source_uq on public.expenses (source_table, source_id) where source_id is not null;
create index expenses_user_date_idx on public.expenses (user_id, spent_on desc);
create index expenses_user_category_idx on public.expenses (user_id, category, spent_on desc);

-- ---------- documents ----------
-- Categories are data, not code: system rows (user_id null) plus user-defined ones.
create table public.document_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]{2,40}$'),
  label_fr text not null,
  label_en text not null,
  label_ar text not null,
  has_expiry boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);
create unique index document_categories_key_uq on public.document_categories (coalesce(user_id::text, 'system'), key);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid,
  category_id uuid not null references public.document_categories (id) on delete restrict,
  title text not null check (char_length(title) between 1 and 100),
  -- Object path inside the PRIVATE 'documents' bucket: '<user_id>/<file>'. Never a public URL.
  file_path text not null check (file_path like user_id::text || '/%'),
  mime_type text check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer check (size_bytes between 1 and 10485760),
  issued_on date,
  expires_on date,
  reminder_days_before integer not null default 30 check (reminder_days_before between 0 and 365),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint document_dates_order check (expires_on is null or issued_on is null or expires_on >= issued_on),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);
create index documents_user_expiry_idx on public.documents (user_id, expires_on);
create index documents_moto_idx on public.documents (motorcycle_id);

-- ---------- notifications (reminder records; delivery is local via expo-notifications) ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  motorcycle_id uuid,
  kind text not null check (kind in ('maintenance_due', 'document_expiry', 'custom')),
  title text not null check (char_length(title) between 1 and 120),
  body text check (char_length(body) <= 500),
  due_at timestamptz not null,
  source_table text check (source_table in ('maintenance_schedules', 'documents')),
  source_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);
create index notifications_user_due_idx on public.notifications (user_id, due_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ---------- updated_at triggers ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','motorcycles','maintenance_schedules',
    'maintenance_records','fuel_records','trips','expenses','documents']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
