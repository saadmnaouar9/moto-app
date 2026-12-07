-- Optional free-text notes on a motorcycle (Phase 3). Additive only; existing RLS policies already cover the column.
alter table public.motorcycles
  add column notes text check (notes is null or char_length(notes) <= 1000);
