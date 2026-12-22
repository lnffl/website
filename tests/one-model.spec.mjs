import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* the Odds, the Playoff Simulator and the Playoff Picture must give one answer to "what are their chances?" */
const same = p => p.evaluate(() => { const B = BK.get(); return runSim().map(x => ({ f: x.fid, sim: [x.po, x.dv, x.bye, x.cf, x.title], odds: [B.o[x.fid].po, B.o[x.fid].dv, B.o[x.fid].bye, B.o[x.fid].cf, B.o[x.fid].title] })); });

test('the Playoff Simulator and the Odds give every team the same chances', async () => {
  const p = await openSite({ hash: 'live-sim' });
  try {
    for (const x of await same(p)) assert.deepEqual(x.sim, x.odds, x.f);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('mid-season too, and picking winners in the Simulator leaves the Odds and Playoff Picture alone', async () => {
  const p = await openSite({ hash: 'home' });
  try {
    const r = await p.evaluate(() => {
      /* make the last regular-season week unplayed again */
      for (const g of G.filter(g => g.y === CUR && g.t === 'R' && g.w === LASTREG)) SCHED.push({ y: CUR, w: g.w, a: g.a, b: g.b });
      const before = BK.get(), s = SCHED[0], free = runSim(), pick = f => free.find(x => x.fid === f).pW;
      const a0 = pick(s.a); SIM.force[`${s.w}-${s.a}-${s.b}`] = 'a';
      const forced = runSim().find(x => x.fid === s.a).pW, base = STAND[CUR][s.a].w + STAND[CUR][s.a].t / 2;
      const other = SCHED.filter(z => z.a === s.a || z.b === s.a).length;
      return { same: free.every(x => x.cf === before.o[x.fid].cf && x.po === before.o[x.fid].po), a0, forced, base, other, oddsUnmoved: BK.get().o[s.a].po === before.o[s.a].po };
    });
    assert.ok(r.same); assert.ok(r.oddsUnmoved);
    if (r.other === 1) { assert.equal(r.forced, r.base + 1); assert.ok(r.a0 < r.forced); } else assert.ok(r.forced > r.a0);
  } finally { await p.close2(); }
});
