import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

test('Live header: "week N of 13" in the regular season, the playoff round by name after it, never "week 14 of 13"', async () => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    const { sub, w, reg, rounds } = await p.evaluate(() => ({ sub: document.querySelector('#app .sub').textContent, w: LASTW, reg: LASTREG,
      rounds: (BR[CUR] || []).flatMap(b => b.rounds.map((r, i) => [r.week, b.main ? b.title : ['wild card round', 'divisional round', 'conference finals'][i]])) }));
    const m = sub.match(/week (\d+) of (\d+)/);
    if (m) assert.ok(+m[1] <= +m[2], sub);
    if (w <= reg) assert.match(sub, new RegExp(`week ${w} of ${reg}`));
    else { const name = rounds.find(([wk]) => wk === w)?.[1]; assert.ok(name, 'test data: a playoff week'); assert.ok(sub.includes(name), sub); assert.ok(sub.includes(`week ${w}`), sub); }
  } finally { await p.close2(); }
});
