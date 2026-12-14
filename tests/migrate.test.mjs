import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { capSql } from '../tools/migrate_artifact.mjs';

const ROWS = [
  { id: 's002', data: { amount: 0.4, fid: '0003', player: "Ja'Lynn Polk", row: 2, salary: 0.8, src: 'sheet', years: 2 } },
  { id: 'm1-0', data: { amount: 10.5, fid: '0024', player: 'Audric Estime', salary: 42, src: 'mfl', ts: 1, years: 1 } }];
const STATUS = { added: 3, checked: 1797261967, cleared: 3, note: "it's done" };

test('capSql writes one insert per ledger row plus the status, quoting safely', () => {
  const sql = capSql(ROWS, STATUS);
  assert.equal((sql.match(/^insert into cap \(id, doc\)/gm) || []).length, 2);
  assert.match(sql, /Ja''Lynn Polk/);
  assert.match(sql, /on conflict \(id\) do nothing/);
  assert.match(sql, /insert into cap_status \(id, doc\) values \(1, /);
});

test('the SQL loads into the real schema, and running it twice changes nothing', async () => {
  const db = new PGlite();
  await db.exec(readFileSync('supabase/tests/local_shim.sql', 'utf8'));
  await db.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'));
  const sql = capSql(ROWS, STATUS);
  await db.exec(sql); await db.exec(sql);
  assert.equal((await db.query('select count(*)::int n from cap')).rows[0].n, 2);
  assert.equal((await db.query("select doc->>'player' p from cap where id='s002'")).rows[0].p, "Ja'Lynn Polk");
  assert.equal((await db.query("select (doc->>'amount')::numeric a from cap where id='m1-0'")).rows[0].a, '10.5');
  assert.equal((await db.query('select doc->>\'note\' n from cap_status where id=1')).rows[0].n, "it's done");
  await db.close();
});
