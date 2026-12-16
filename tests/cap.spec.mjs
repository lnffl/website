import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

test('signed out, the Cap Penalties ledger shows from the page itself, with no database needed', async () => {
  const p = await openSite({ hash: 'cap', api: c => c.path === '/rest/v1/cap' ? { status: 500, json: { message: 'down' } } : undefined });
  try {
    const n = await p.evaluate(() => DB.cap.rows.length);
    assert.ok(n >= 256);
    const t = await p.textContent('#app');
    assert.match(t, new RegExp(`${n} drops`));
    assert.match(t, /Audric Estime/);
    assert.match(t, /MFL last checked/);
    assert.deepEqual(p.errors.filter(e => !/status of 500/.test(e)), []);
  } finally { await p.close2(); }
});

test("a drop the commissioner charged on Admin shows before the next update copies it in", async () => {
  const p = await openSite({ hash: 'cap', api: c => c.path === '/rest/v1/cap' ? { json: [{ id: 'm1799999999-5', doc: { fid: '0001', player: 'Brand New', salary: 4, years: 1, amount: 1, ts: 1799999999 } }] } : undefined });
  try {
    await p.waitForFunction(() => document.getElementById('app').textContent.includes('Brand New'));
    const n = await p.evaluate(() => DB.cap.rows.length);
    assert.match(await p.textContent('#app'), new RegExp(`${n + 1} drops`));
  } finally { await p.close2(); }
});
