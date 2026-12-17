import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* the draft order sections on the Playoff Picture, read from the page, with what the page's own data says they should be */
const read = p => p.evaluate(() => {
  const out = {};
  for (const c of ['AFC', 'NFC']) {
    const sec = document.getElementById('draft-' + c.toLowerCase());
    if (!sec) continue;
    const rounds = [...sec.querySelectorAll('table')].slice(0, 2).map(t => [...t.tBodies[0].rows].map(r => ({
      pick: r.cells[0].textContent.trim(), fid: r.dataset.fid, owner: r.dataset.owner, rec: r.cells[3].textContent.trim(),
      sos: r.cells[4].textContent.trim(), cut: r.classList.contains('cut') })));
    const cl = PIC.out[c].cl, inBr = new Set(); let out = {};
    for (const b of (BR[CUR] || []).filter(b => b.conf && b.rounds.some(r => r.games.some(g => g.h && confOf(g.h.f, CUR) === c))))
      b.rounds.forEach((r, i) => r.games.forEach(g => { for (const s of [g.h, g.a]) if (s) inBr.add(s.f); if (g.h?.win) out[g.a.f] = i; if (g.a?.win) out[g.h.f] = i; }));
    const po = inBr.size ? inBr : new Set(PIC.out[c].order.slice(0, 7));
    const own = {}; for (const [o, y, rd, orig] of DB.picks?.picks || []) if (y === CUR + 1) own[orig + '|' + rd] = o;
    out = { rounds, n: cl.length, po: [...po], outAt: out, own, text: sec.innerText,
      pct: Object.fromEntries(cl.map(f => [f, PIC.P(f)])), sos: Object.fromEntries(cl.map(f => [f, PIC.SOS(f)])) };
    out[c] = 1; Object.assign(out, {}); window['__d' + c] = out;
  }
  return { AFC: window.__dAFC, NFC: window.__dNFC };
});

test('Playoff Picture: an AFC and an NFC rookie draft order, two rounds of 16, non-playoff teams first', async () => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    const d = await read(p);
    for (const c of ['AFC', 'NFC']) {
      const x = d[c]; assert.ok(x, `${c} draft order shown`);
      const [r1, r2] = x.rounds;
      assert.equal(r1.length, x.n); assert.equal(r2.length, x.n);
      assert.deepEqual(r1.map(r => r.pick), r1.map((_, i) => `1.${String(i + 1).padStart(2, '0')}`));
      assert.deepEqual([...new Set(r1.map(r => r.fid))].sort(), [...new Set(r2.map(r => r.fid))].sort(), 'every team once a round');
      const nonPO = x.n - x.po.length;
      assert.ok(r1.slice(0, nonPO).every(r => !x.po.includes(r.fid)), `${c}: teams that missed the playoffs pick first`);
      assert.equal(r1.findIndex(r => r.cut), nonPO - 1, 'red line under the last non-playoff pick');
      /* worst record first; level records: lowest strength of schedule first */
      const key = f => [x.pct[f], x.sos[f]];
      for (let i = 1; i < nonPO; i++) { const [a, b] = [key(r1[i - 1].fid), key(r1[i].fid)];
        assert.ok(a[0] < b[0] - 1e-9 || (Math.abs(a[0] - b[0]) < 1e-9 && a[1] <= b[1] + 1e-9), `${c} pick ${i + 1}`); }
      /* playoff teams pick in the order they go out: wild card round losers, then divisional, conference final, then the teams still in */
      const stage = f => x.outAt[f] ?? 9;
      const po = r1.slice(nonPO).map(r => stage(r.fid));
      assert.deepEqual(po, po.slice().sort((a, b) => a - b), `${c} playoff picks by round lost`);
      /* who holds each pick */
      if (Object.keys(x.own).length) for (const [rd, rows] of [[1, r1], [2, r2]]) for (const r of rows) assert.equal(r.owner, x.own[r.fid + '|' + rd], `${c} ${r.pick}`);
      assert.match(x.text, /2027 Rookie Draft Order/i);
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('draft order round 2: tied teams rotate (two swap; in bigger ties the first drops to the bottom)', async () => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    const d = await read(p);
    for (const c of ['AFC', 'NFC']) {
      const { rounds: [r1, r2], po, outAt } = d[c];
      const grp = r => `${po.includes(r.fid) ? 'p' + (outAt[r.fid] ?? 9) : 'n'}|${r.rec}`;
      for (let i = 0; i < r1.length;) { let j = i; while (j < r1.length && grp(r1[j]) === grp(r1[i])) j++;
        const a = r1.slice(i, j).map(r => r.fid), b = r2.slice(i, j).map(r => r.fid);
        assert.deepEqual(b, a.length > 1 ? [...a.slice(1), a[0]] : a, `${c} picks ${i + 1}-${j}`); i = j; }
    }
  } finally { await p.close2(); }
});

test('draft order explains each tie and lists the draft tiebreakers', async () => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    const t = await p.$eval('#app', e => e.innerText);
    assert.match(t, /Tied at \d+-\d+(-\d+)?: strength of schedule/);
    assert.match(t, /Draft order/i);
    assert.match(t, /lowest strength of schedule picks first/i);
  } finally { await p.close2(); }
});
