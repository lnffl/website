-- LOCAL TESTS ONLY (tests/rls.test.mjs, PGlite). Mimics the parts of Supabase the migration relies on.
-- Never run this on the real Supabase project: these already exist there.
create role anon nologin;
create role authenticated nologin;
create role supabase_auth_admin nologin;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated, supabase_auth_admin;
grant execute on all functions in schema auth to anon, authenticated, supabase_auth_admin;
grant usage on schema public to anon, authenticated;
-- Supabase Storage: just the two tables the branding rules use (row-level security is on for objects there too)
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner uuid, metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select on storage.buckets to anon, authenticated;
grant all on storage.objects to anon, authenticated;
-- Supabase refuses deletes from storage.objects outside its Storage API, so the branding test can't delete either
create function storage.protect_delete() returns trigger language plpgsql as $$ begin
  raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.' using errcode = '42501'; end $$;
create trigger protect_objects_delete before delete on storage.objects for each statement execute function storage.protect_delete();
