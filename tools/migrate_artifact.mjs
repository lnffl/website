// One-off: turns the old Claude artifact's cap ledger (exported to migration/, git-ignored) into SQL for the
// Supabase SQL editor. The artifact held no award votes, so there are no ballots to move.
// Usage: node tools/migrate_artifact.mjs migration/cap.ndjson migration/capmeta.json > migration/cap.sql
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const lit = s => `'${String(s).replace(/'/g, "''")}'`;

export function capSql(rows, status) {
  const out = ['begin;'];
  for (const r of rows) out.push(`insert into cap (id, doc) values (${lit(r.id)}, ${lit(JSON.stringify(r.data))}::jsonb) on conflict (id) do nothing;`);
  out.push(`insert into cap_status (id, doc) values (1, ${lit(JSON.stringify(status))}::jsonb) on conflict (id) do update set doc = excluded.doc;`);
  out.push('commit;', `-- check: select count(*) from cap;  -- expect ${rows.length}`);
  return out.join('\n') + '\n';
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [capFile, metaFile] = process.argv.slice(2);
  const rows = readFileSync(capFile, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  process.stdout.write(capSql(rows, JSON.parse(readFileSync(metaFile, 'utf8')).status));
}
