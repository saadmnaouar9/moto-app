-- Phase 6: trips & optional foreground GPS tracking.
-- * trip type, start/end location, start/end date+time, optional recorded route (GPS) and its own GPS distance
-- * a trip never ends before it starts, never starts in the future, and its odometer range may not overlap another
--   trip of the same motorcycle (touching ranges are fine: A ends where B starts)
-- * trips do NOT create expenses (no trigger): fuel/other costs stay where the user recorded them
-- Distance stays derived from the odometer (distance_km, generated); GPS distance is stored separately.

alter table public.trips
  add column trip_type text not null default 'personal' check (trip_type in ('personal', 'commuting', 'touring', 'other')),
  add column start_location text check (start_location is null or char_length(start_location) between 1 and 120),
  add column end_location text check (end_location is null or char_length(end_location) between 1 and 120),
  add column started_time time,
  add column ended_on date,
  add column ended_time time,
  add column route jsonb check (route is null or (jsonb_typeof(route) = 'array' and jsonb_array_length(route) <= 2000)),
  add constraint trips_end_date_order check (ended_on is null or ended_on >= started_on),
  add constraint trips_end_time_order check (ended_on is null or ended_on > started_on or started_time is null or ended_time is null or ended_time >= started_time),
  add constraint trips_route_needs_gps check (route is null or tracked_with_gps);

create or replace function public.check_trip() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.started_on > current_date + 1 or coalesce(new.ended_on, new.started_on) > current_date + 1 then  -- +1: device vs server (UTC) day skew
    raise exception 'trip_future_date' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.trips t
     where t.motorcycle_id = new.motorcycle_id and t.id <> new.id
       and t.start_odometer < new.end_odometer and new.start_odometer < t.end_odometer
  ) or exists (   -- a zero-length trip strictly inside another trip's range
    select 1 from public.trips t
     where t.motorcycle_id = new.motorcycle_id and t.id <> new.id
       and new.start_odometer = new.end_odometer
       and t.start_odometer < new.start_odometer and new.start_odometer < t.end_odometer
  ) then
    raise exception 'trip_odometer_overlap' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger check_trip before insert or update of started_on, ended_on, start_odometer, end_odometer, motorcycle_id on public.trips
  for each row execute function public.check_trip();
