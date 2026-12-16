-- Logo and favicon storage rules (migration 0002). Safe to run in the Supabase SQL editor after the migration: it all
-- happens in one transaction that is rolled back. Success prints "ALL BRANDING TESTS PASSED".
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@lnffl.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'member@lnffl.test');
insert into members (email, name, franchise_id, role) values
  ('admin@lnffl.test', 'Test Admin', '0008', 'admin'),
  ('member@lnffl.test', 'Test Member', '0001', 'member');

do $$ begin
  if not exists (select 1 from storage.buckets where id = 'branding' and public and file_size_limit = 1048576) then
    raise exception 'FAIL bucket: branding is missing, not public or has the wrong size limit'; end if;
  if (select allowed_mime_types from storage.buckets where id = 'branding') @> array['image/svg+xml'] then
    raise exception 'FAIL bucket: SVG uploads allowed'; end if;
end $$;

-- ===== signed out =====
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('branding', 'logo'); raise exception 'FAIL anon: uploaded a logo';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== member (not admin) =====
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000b1","email":"member@lnffl.test"}', true);
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('branding', 'logo'); raise exception 'FAIL member: uploaded a logo';
  exception when insufficient_privilege then null; end;
  begin insert into settings (key, value) values ('branding', '{"logo":1}') on conflict (key) do update set value = excluded.value;
    raise exception 'FAIL member: changed the branding setting';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ===== admin =====
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1","email":"admin@lnffl.test"}', true);
do $$ begin
  insert into storage.objects (bucket_id, name) values ('branding', 'logo');
  update storage.objects set name = 'logo' where bucket_id = 'branding' and name = 'logo';
  if not found then raise exception 'FAIL admin: cannot replace the logo'; end if;
  begin insert into storage.objects (bucket_id, name) values ('other', 'x'); raise exception 'FAIL admin: wrote outside the branding bucket';
  exception when insufficient_privilege then null; end;
  insert into settings (key, value) values ('branding', '{"logo":1}') on conflict (key) do update set value = excluded.value;
end $$;
reset role;

-- removing: Supabase only lets its Storage API delete files (it refuses SQL deletes, even here), so check the rule
-- the Storage API applies instead: admins only, branding bucket only
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'DELETE'
      and roles = array['authenticated']::name[] and qual like '%''branding''%' and qual like '%is_admin()%') then
    raise exception 'FAIL admin: no admin-only rule for removing branding images'; end if;
end $$;

do $$ begin raise notice 'ALL BRANDING TESTS PASSED'; end $$;
select 'ALL BRANDING TESTS PASSED' as result;
rollback;
