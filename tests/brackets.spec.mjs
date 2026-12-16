import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* every team in a past bracket, in every round: [bracket title, franchise id, seed shown] */
const rows = p => p.$$eval('#app section', ss => ss.flatMap(s => [...s.querySelectorAll('.bracket .game > div')].map(d => [
  s.querySelector('h2')?.textContent, (d.querySelector('a[href^="#team-"]')?.getAttribute('href') || '').slice(6), d.querySelector('small')?.textContent || ''])
  .filter(r => r[1])));

test('past brackets show each team\'s seed in every round, not just the first', async () => {
  const p = await openSite({ hash: 'playoffs-brackets-2025' });
  try {
    const r = await rows(p);
    assert.ok(r.length >= 20, `bracket rows: ${r.length}`);
    assert.deepEqual(r.filter(x => !/^#\d$/.test(x[2])), []);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('2018 Larkybowl shows the finalists\' conference seeds, and the standings keep them', async () => {
  const p = await openSite({ hash: 'playoffs-brackets-2018' });
  try {
    const lb = (await rows(p)).filter(x => /^Larkybowl/.test(x[0]));
    assert.deepEqual(lb.map(x => [x[1], x[2]]).sort(), [['0001', '#6'], ['0012', '#4']]);
    assert.deepEqual(await p.evaluate(() => [STAND[2018]['0012'].seed, STAND[2018]['0001'].seed, STAND[2017]['0013'].seed, STAND[2017]['0003'].seed]), [4, 6, 5, 4]);
  } finally { await p.close2(); }
});
