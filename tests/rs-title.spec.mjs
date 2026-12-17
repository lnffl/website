import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* league rule: the AFC and NFC #1 seeds (each conference's tiebreakers) meet for the regular season title: better
   overall record, then head-to-head, then points for. Before conferences (2009-2013) the league's #1 seed takes it. */
test('regular season title goes to the better #1 seed: record, then head-to-head, then points for', async () => {
  const p = await openSite({ hash: 'seasons' });
  try {
    const won = await p.evaluate(() => Object.fromEntries(YEARS.filter(y => regDone(y)).map(y => [y, Object.values(STAND[y]).filter(r => r.hon.rs).map(r => fname(r.fid, y))])));
    for (const [y, names] of Object.entries(won)) assert.equal(names.length, 1, `${y} has one champion`);
    assert.deepEqual(won[2026], ['GB Colts'], '2026: #1 seeds level at 12-2, no meeting, Colts more points');
    assert.deepEqual(won[2021], ['Larkyderry Minghawks'], '2021: the NFC #1 seed, not the 12-2 #2 seed');
    assert.deepEqual(won[2018], ['GB Colts'], '2018: #1 seeds level at 11-3, Colts more points');
    assert.deepEqual(won[2017], ['Cleland Hills Cougars'], '2017: AFC #1 at 11-3, not the #4 seed on the same record');
    assert.deepEqual(won[2013], ['Paultimore Ravens'], '2013: no conferences, so the single #1 seed (three level at 10-4)');
    assert.match(await p.$eval('#app', e => e.innerText), /AFC and NFC #1 seeds/);
  } finally { await p.close2(); }
});
