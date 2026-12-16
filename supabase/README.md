# Supabase (LNFFL project)

Set-up, once, in the LNFFL Supabase project (not The Legs Open's):

1. SQL editor: run `migrations/0001_init.sql`.
2. SQL editor: run `tests/rls_test.sql`. The result must be `ALL RLS TESTS PASSED` (it rolls itself back).
   Don't run `tests/local_shim.sql` there: it's only for the local tests.
   Then the same for `migrations/0002_branding.sql` (logo and favicon storage) and `tests/branding_test.sql`
   (`ALL BRANDING TESTS PASSED`).
3. Authentication > Hooks: enable **Before User Created** → Postgres function `public.before_user_created`.
4. Authentication > Sign In / Providers > Email: keep "Enable email provider" on; magic links are used.
5. Add yourself as admin (SQL editor):
   `insert into members (email, name, franchise_id, role) values ('<your email>', '<your name>', '<your franchise id>', 'admin');`
   Everyone else is added from the site's Admin page.

Local tests run the same `rls_test.sql` on PGlite: `node --test tests/rls.test.mjs`.
