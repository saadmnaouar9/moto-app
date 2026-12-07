-- Private buckets. Nothing is public: the app reads files through short-lived signed URLs.
-- Object path convention: '<user_id>/<filename>' — policies enforce the first folder = auth.uid().

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('motorcycle-photos', 'motorcycle-photos', false, 5242880, array['image/jpeg','image/png','image/webp']),
  ('receipts', 'receipts', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
  ('documents', 'documents', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "own files select" on storage.objects for select to authenticated
  using (bucket_id in ('motorcycle-photos','receipts','documents') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('motorcycle-photos','receipts','documents') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files update" on storage.objects for update to authenticated
  using (bucket_id in ('motorcycle-photos','receipts','documents') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('motorcycle-photos','receipts','documents') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own files delete" on storage.objects for delete to authenticated
  using (bucket_id in ('motorcycle-photos','receipts','documents') and (storage.foldername(name))[1] = (select auth.uid())::text);
