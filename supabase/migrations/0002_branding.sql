-- Logo and favicon, uploaded from the site's Admin page. The images are public (every visitor's browser loads them);
-- only admins can upload, replace or remove them. settings.branding holds each image's version, so a new upload
-- shows straight away: {"logo": <ms>|null, "favicon": <ms>|null}. Run once in the SQL editor, after 0001.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- reading needs no policy (the bucket is public); select is for an admin's replace (upsert) to find the old file
create policy branding_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'branding' and public.is_admin());
create policy branding_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_admin());
create policy branding_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.is_admin()) with check (bucket_id = 'branding' and public.is_admin());
create policy branding_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.is_admin());

insert into public.settings (key, value) values ('branding', '{"logo": null, "favicon": null}') on conflict (key) do nothing;
