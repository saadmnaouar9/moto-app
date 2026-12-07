-- Phase 5: fuel module.
-- * time of the fill and an optional receipt (path must live in the owner's folder)
-- * no two fills at the same odometer for one motorcycle (duplicate entries)
-- * a fill may not be dated in the future, and odometer must agree with date order
--   (a later fill can never have a LOWER odometer than an earlier one)
-- The expense mirror (sync_expense_from_fuel) is unchanged: one fuel record = one expense, kept in step by trigger.

alter table public.fuel_records
  add column filled_time time,
  add column receipt_path text,
  add constraint fuel_receipt_in_owner_folder check (receipt_path is null or receipt_path like user_id::text || '/%');

create unique index fuel_records_moto_odometer_uq on public.fuel_records (motorcycle_id, odometer);

create or replace function public.check_fuel_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.filled_on > current_date + 1 then            -- +1: the app's day may be ahead of the server's (UTC)
    raise exception 'fuel_future_date' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.fuel_records f
     where f.motorcycle_id = new.motorcycle_id and f.id <> new.id
       and ((f.filled_on < new.filled_on and f.odometer > new.odometer)
         or (f.filled_on > new.filled_on and f.odometer < new.odometer))
  ) then
    raise exception 'fuel_odometer_inconsistent' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger check_fuel before insert or update of filled_on, odometer, motorcycle_id on public.fuel_records
  for each row execute function public.check_fuel_record();
