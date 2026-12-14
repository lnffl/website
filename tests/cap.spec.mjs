import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

const ROWS = [
  { id: 'm1765000000-1', doc: { fid: '0001', player: 'Test Player', pos: 'WR', nfl: 'BUF', salary: 40, years: 2, amount: 20, ts: 1765000000 } },
  { id: 's002', doc: { team: 'Airdrie Seahawks', fid: '0001', player: 'Old Drop', salary: 8, years: 1, amount: 2, row: 2 } },
];
const capApi = ({ rows = ROWS, status = { checked: 1765100000 } } = {}) => c => {
  if (c.path === '/rest/v1/cap') return { json: rows };
  if (c.path === '/rest/v1/cap_status') return { json: [{ id: 1, doc: status }] };
  return undefined;
};

test('signed out, the Cap Penalties ledger loads from Supabase', async () => {
  const p = await openSite({ hash: 'cap', api: capApi() });
  try {
    const t = await p.textContent('#app');
    assert.match(t, /2 drops/);
    assert.match(t, /Test Player/);
    assert.match(t, /MFL last checked/);
    assert.ok(p.sbCalls.some(c => c.path === '/rest/v1/cap' && c.method === 'GET'));
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('a failed load says so instead of loading forever', async () => {
  const p = await openSite({ hash: 'cap', api: c => c.path === '/rest/v1/cap' ? { status: 500, json: { message: 'down' } } : undefined });
  try { assert.match(await p.textContent('#app'), /can’t be loaded right now/); } finally { await p.close2(); }
});
