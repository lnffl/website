import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const read = p => readFileSync(new URL('../supabase/' + p, import.meta.url), 'utf8');

/* runs the same rls_test.sql the commissioner runs in the Supabase SQL editor, on a local Postgres */
test('Supabase schema: row-level security rules', async () => {
  const db = new PGlite();
  await db.exec(read('tests/local_shim.sql'));
  for (const m of ['migrations/0001_init.sql']) await db.exec(read(m));
  let res; try { res = await db.exec(read('tests/rls_test.sql')); } catch (e) { assert.fail(e.message); }
  const last = res.filter(r => r.rows?.length).pop();
  assert.equal(last?.rows[0]?.result, 'ALL RLS TESTS PASSED');
});

test('hof_inductees: 4+ ballots and 75%+ of them', async () => {
  const db = new PGlite();
  await db.exec(read('tests/local_shim.sql'));
  await db.exec(read('migrations/0001_init.sql'));
  await db.exec(`insert into auth.users values ${[1, 2, 3, 4].map(i => `('00000000-0000-0000-0000-00000000000${i}', 'm${i}@t')`).join(',')};
    insert into hof_ballots (user_id, class, picks) values
      ('00000000-0000-0000-0000-000000000001', 2026, '{p:1,p:2}'), ('00000000-0000-0000-0000-000000000002', 2026, '{p:1,p:2}'),
      ('00000000-0000-0000-0000-000000000003', 2026, '{p:1}'), ('00000000-0000-0000-0000-000000000004', 2026, '{p:1,p:2}');`);
  const r = await db.query('select class, pick, pct from hof_inductees() order by pick');
  assert.deepEqual(r.rows.map(x => [x.class, x.pick, Number(x.pct)]), [[2026, 'p:1', 1], [2026, 'p:2', 0.75]]);
  const three = new PGlite();
  await three.exec(read('tests/local_shim.sql')); await three.exec(read('migrations/0001_init.sql'));
  await three.exec(`insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'a@t');
    insert into hof_ballots (user_id, class, picks) values ('00000000-0000-0000-0000-000000000001', 2026, '{p:1}');`);
  assert.equal((await three.query('select count(*)::int n from hof_inductees()')).rows[0].n, 0);
});

/* the logo and favicon: public to read, only admins upload (supabase/migrations/0002_branding.sql) */
test('Supabase storage: only admins change the logo and favicon', async () => {
  const db = new PGlite();
  await db.exec(read('tests/local_shim.sql'));
  for (const m of ['migrations/0001_init.sql', 'migrations/0002_branding.sql']) await db.exec(read(m));
  let res; try { res = await db.exec(read('tests/branding_test.sql')); } catch (e) { assert.fail(e.message); }
  assert.equal(res.filter(r => r.rows?.length).pop()?.rows[0]?.result, 'ALL BRANDING TESTS PASSED');
});
