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

/* the league reseeds like the NFL: after the wildcard round the 1 seed plays the lowest seed left and the other two
   winners meet. The current bracket (Brackets page, and the Odds "This Week" games) must follow that, as MFL does. */
test('the current bracket reseeds after the wildcard round, on the Brackets page and the Odds page', async () => {
  const p = await openSite({ hash: 'odds' });
  try {
    const r = await p.evaluate(() => {
      const st = bracketState(); if (!st) return { skip: 'regular season still going' };
      const want = [], got = [];
      for (const c of ['AFC', 'NFC']) { const s = st.conf[c].seeds, w = st.conf[c].rounds[0].map(g => g.w);
        if (w.some(x => !x)) continue;
        const left = w.slice().sort((a, b) => s.indexOf(a) - s.indexOf(b));
        want.push([c, [s[0], left[2]].sort().join(' v '), [left[0], left[1]].sort().join(' v ')].join(': '));
        const br = brFor(CUR).find(b => b.title === `${c} Playoffs`).rounds[1].games.map(g => [g.h.f, g.a.f].sort().join(' v ')).sort();
        got.push([c, ...br].join(': ')); }
      return { want: want.map(x => x.split(': ').slice(0, 1).concat(x.split(': ').slice(1).sort()).join(': ')), got };
    });
    if (r.skip) return;
    assert.deepEqual(r.got, r.want);
    await p.evaluate(() => { location.hash = 'betting-week'; }); await p.waitForTimeout(200);
    /* This Week prices the bracket's next games: those with both teams known and no result yet */
    const { open, shown } = await p.evaluate(() => { const st = bracketState();
      return { open: [...['AFC', 'NFC'].flatMap(c => st.conf[c].rounds.flat()), st.fin].filter(g => g.h && g.a && !g.w).flatMap(g => [g.h, g.a]).sort(),
        shown: [...document.querySelectorAll('.bkgame a[href^="#team-"]')].map(x => x.getAttribute('href').slice(6, 10)).sort() }; });
    assert.deepEqual(shown, open);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('the playoff record book lists the highest losing playoff scores, losing team first', async () => {
  const p = await openSite({ hash: 'rb-playoffs' });
  try {
    const r = await p.evaluate(() => {
      const card = [...document.querySelectorAll('#app section.rbcard')].find(s => s.querySelector('h2')?.textContent === 'Highest Losing Playoff Score');
      if (!card) return null;
      const row = card.querySelector('tbody tr');
      const lost = G.filter(g => g.t === 'P' && g.pa !== g.pb).map(g => Math.min(g.pa, g.pb));
      const top = G.filter(g => g.t === 'P' && g.pa !== g.pb && Math.min(g.pa, g.pb) === Math.max(...lost))[0];
      return { shown: row.querySelector('b').textContent, want: fmt(round1(Math.max(...lost))),
        team: row.querySelector('a[href^="#team-"]').getAttribute('href').slice(6), loser: top.pa < top.pb ? top.a : top.b };
    });
    assert.ok(r, 'no Highest Losing Playoff Score record');
    assert.equal(r.shown, r.want); assert.equal(r.team, r.loser);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});
