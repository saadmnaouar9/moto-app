-- Phase 4: maintenance module.
-- * service types match the app's categories (adds brake fluid, spark plug, repair; "inspection" becomes "general_service")
-- * records gain provider, next-due mileage/date (optional) and a receipt path that must live in the owner's folder
-- * a record can only point at a reminder of the SAME motorcycle
-- * repairs are mirrored into expenses as category 'repair' (everything else stays 'maintenance')

alter table public.maintenance_schedules drop constraint maintenance_schedules_service_type_check;
alter table public.maintenance_records drop constraint maintenance_records_service_type_check;
update public.maintenance_schedules set service_type = 'general_service' where service_type = 'inspection';
update public.maintenance_records set service_type = 'general_service' where service_type = 'inspection';

alter table public.maintenance_schedules add constraint maintenance_schedules_service_type_check check (service_type in
  ('oil_change','oil_filter','air_filter','brake_pads','brake_fluid','tires','chain','battery','spark_plug','general_service','repair','custom'));
alter table public.maintenance_records add constraint maintenance_records_service_type_check check (service_type in
  ('oil_change','oil_filter','air_filter','brake_pads','brake_fluid','tires','chain','battery','spark_plug','general_service','repair','custom'));

alter table public.maintenance_records
  add column provider text check (provider is null or char_length(provider) between 1 and 100),
  add column next_due_mileage integer check (next_due_mileage is null or next_due_mileage >= 0),
  add column next_due_on date,
  add constraint maintenance_next_mileage_after check (next_due_mileage is null or next_due_mileage > mileage),
  add constraint maintenance_next_date_after check (next_due_on is null or next_due_on > performed_on),
  add constraint maintenance_receipt_in_owner_folder check (receipt_path is null or receipt_path like user_id::text || '/%');

-- Same-motorcycle guarantee for the record -> reminder link (the user_id link already exists).
alter table public.maintenance_schedules add constraint maintenance_schedules_id_moto_uq unique (id, motorcycle_id);
alter table public.maintenance_records
  add constraint maintenance_records_schedule_same_moto
  foreign key (schedule_id, motorcycle_id) references public.maintenance_schedules (id, motorcycle_id) on delete set null (schedule_id);

create or replace function public.sync_expense_from_maintenance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.expenses where source_table = 'maintenance_records' and source_id = old.id;
    return old;
  end if;
  if new.cost > 0 then
    insert into public.expenses (user_id, motorcycle_id, category, amount, spent_on, description, source_table, source_id)
    values (new.user_id, new.motorcycle_id, case when new.service_type = 'repair' then 'repair' else 'maintenance' end,
            new.cost, new.performed_on, new.title, 'maintenance_records', new.id)
    on conflict (source_table, source_id) where source_id is not null
    do update set amount = excluded.amount, spent_on = excluded.spent_on, category = excluded.category,
                  motorcycle_id = excluded.motorcycle_id, description = excluded.description;
  else
    delete from public.expenses where source_table = 'maintenance_records' and source_id = new.id;
  end if;
  return new;
end $$;
