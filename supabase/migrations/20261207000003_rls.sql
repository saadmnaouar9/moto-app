-- Row Level Security: a user can only ever see and change their own rows.
-- (select auth.uid()) is wrapped so Postgres evaluates it once per statement, not per row.

alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- profiles are created by the handle_new_user trigger; deletion cascades from auth.users.

alter table public.user_preferences enable row level security;
create policy prefs_select on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy prefs_insert on public.user_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy prefs_update on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['motorcycles','maintenance_schedules','maintenance_records','fuel_records',
    'trips','expenses','documents','notifications']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete', t);
  end loop;
end $$;

-- Categories: everyone signed in can read system rows; users manage only their own.
alter table public.document_categories enable row level security;
create policy doc_cat_select on public.document_categories for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy doc_cat_insert on public.document_categories for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy doc_cat_update on public.document_categories for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy doc_cat_delete on public.document_categories for delete to authenticated
  using (user_id = (select auth.uid()));
