-- New-user bootstrap, mileage tracking and expense mirroring.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''));
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Odometer never moves backwards through the app: current_mileage = max(known readings).
create or replace function public.bump_mileage() returns trigger
language plpgsql set search_path = '' as $$
declare reading integer;
begin
  -- Read the column by name via jsonb: plpgsql cannot reference a field the record type lacks.
  reading := (to_jsonb(new) ->> case tg_table_name
    when 'fuel_records' then 'odometer'
    when 'maintenance_records' then 'mileage'
    when 'trips' then 'end_odometer'
  end)::integer;
  update public.motorcycles
     set current_mileage = greatest(current_mileage, reading)
   where id = new.motorcycle_id and user_id = new.user_id;
  return new;
end $$;

create trigger bump_mileage after insert or update of odometer on public.fuel_records
  for each row execute function public.bump_mileage();
create trigger bump_mileage after insert or update of mileage on public.maintenance_records
  for each row execute function public.bump_mileage();
create trigger bump_mileage after insert or update of end_odometer on public.trips
  for each row execute function public.bump_mileage();

-- Fuel / maintenance costs appear in expenses automatically, so charts query one table.
create or replace function public.sync_expense_from_fuel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.expenses where source_table = 'fuel_records' and source_id = old.id;
    return old;
  end if;
  insert into public.expenses (user_id, motorcycle_id, category, amount, spent_on, description, source_table, source_id)
  values (new.user_id, new.motorcycle_id, 'fuel', new.total_price, new.filled_on, new.station, 'fuel_records', new.id)
  on conflict (source_table, source_id) where source_id is not null
  do update set amount = excluded.amount, spent_on = excluded.spent_on,
                motorcycle_id = excluded.motorcycle_id, description = excluded.description;
  return new;
end $$;

create or replace function public.sync_expense_from_maintenance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.expenses where source_table = 'maintenance_records' and source_id = old.id;
    return old;
  end if;
  if new.cost > 0 then
    insert into public.expenses (user_id, motorcycle_id, category, amount, spent_on, description, source_table, source_id)
    values (new.user_id, new.motorcycle_id, 'maintenance', new.cost, new.performed_on, new.title, 'maintenance_records', new.id)
    on conflict (source_table, source_id) where source_id is not null
    do update set amount = excluded.amount, spent_on = excluded.spent_on,
                  motorcycle_id = excluded.motorcycle_id, description = excluded.description;
  else
    delete from public.expenses where source_table = 'maintenance_records' and source_id = new.id;
  end if;
  return new;
end $$;

create trigger sync_expense after insert or update or delete on public.fuel_records
  for each row execute function public.sync_expense_from_fuel();
create trigger sync_expense after insert or update or delete on public.maintenance_records
  for each row execute function public.sync_expense_from_maintenance();

-- System document categories (configurable: users may add their own; nothing legal is hardcoded).
insert into public.document_categories (user_id, key, label_fr, label_en, label_ar, has_expiry, sort_order) values
  (null, 'registration', 'Carte grise', 'Vehicle registration', 'بطاقة التسجيل', false, 10),
  (null, 'insurance', 'Assurance', 'Insurance', 'التأمين', true, 20),
  (null, 'technical_inspection', 'Contrôle technique', 'Technical inspection', 'الفحص التقني', true, 30),
  (null, 'driving_license', 'Permis de conduire', 'Driving licence', 'رخصة السياقة', true, 40),
  (null, 'other', 'Autre', 'Other', 'أخرى', false, 99);
