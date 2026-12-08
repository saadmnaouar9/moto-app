-- Phase 7: manual expenses, the 'accessories' category, and a stricter document vault.

-- ---------- expenses ----------
alter table public.expenses drop constraint expenses_category_check;
alter table public.expenses add constraint expenses_category_check check (category in
  ('fuel','maintenance','repair','insurance','registration','equipment','accessories','other'));

-- Fuel / maintenance expenses exist only as mirrors of their records, so a hand-typed one could never be a duplicate-free
-- entry. Manual expenses must also be a real (positive) amount. Mirrored rows keep the old rules (zero-cost fills exist).
alter table public.expenses add constraint expense_manual_rules
  check (source_table is not null or (category not in ('fuel','maintenance') and amount > 0));

-- Users cannot create, edit or delete a mirrored expense directly: it follows its source record. The sync triggers and
-- cascades run one trigger level deeper (pg_trigger_depth() > 1) and admin sessions have no auth.uid(), so both are unaffected.
create or replace function public.guard_expense() returns trigger
language plpgsql set search_path = public as $$
begin
  -- trigger-driven changes (depth > 1) and server-side/admin maintenance (no end user) pass through
  if pg_trigger_depth() > 1 or auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.source_table is not null then raise exception 'expense_automatic'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.source_table is not null then raise exception 'expense_automatic'; end if;
  if new.source_table is not null then raise exception 'expense_automatic'; end if;
  if new.spent_on > current_date + 1 then raise exception 'expense_future_date'; end if;
  return new;
end $$;
create trigger guard_expense before insert or update or delete on public.expenses
  for each row execute function public.guard_expense();

-- ---------- document categories ----------
insert into public.document_categories (user_id, key, label_fr, label_en, label_ar, has_expiry, sort_order)
select null, v.key, v.fr, v.en, v.ar, v.has_expiry, v.sort_order from (values
  ('purchase', 'Document d’achat', 'Purchase document', 'وثيقة الشراء', false, 50),
  ('maintenance_invoice', 'Facture d’entretien', 'Maintenance invoice', 'فاتورة صيانة', false, 60)
) as v(key, fr, en, ar, has_expiry, sort_order)
where not exists (select 1 from public.document_categories c where c.user_id is null and c.key = v.key);

-- ---------- documents ----------
alter table public.documents alter column mime_type set not null, alter column size_bytes set not null;
-- One stored file belongs to one document (deleting a document must never delete another one's file).
create unique index documents_file_path_uq on public.documents (file_path);

-- A document may only use a system category or one of the owner's own (the FK alone would accept someone else's).
create or replace function public.check_document() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.document_categories c where c.id = new.category_id and (c.user_id is null or c.user_id = new.user_id)) then
    raise exception 'document_category_forbidden';
  end if;
  return new;
end $$;
create trigger check_document before insert or update of category_id, user_id on public.documents
  for each row execute function public.check_document();
