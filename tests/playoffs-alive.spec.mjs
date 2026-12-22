import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';
import { readFileSync } from 'node:fs';

/* once the playoffs start, no section may give a chance to a team that has been knocked out. The results are read from
   the scores themselves, so this holds in any week (the final's loser did win a conference, so doesn't count here). */
const started = p => p.evaluate(() => !!FSEEDS() && G.some(g => g.y === CUR && g.t === 'P'));
const knockedOut = p => p.evaluate(() => { const lost = new Set();
  for (const g of G) if (g.y === CUR && g.t === 'P' && g.pa !== g.pb && confOf(g.a, CUR) === confOf(g.b, CUR)) lost.add(g.pa > g.pb ? g.b : g.a);
  const field = ['AFC', 'NFC'].flatMap(c => FSEEDS()[c]);
  return { out: field.filter(f => lost.has(f)), alive: field.filter(f => !lost.has(f)), over: seasonDone(CUR) }; });

test('odds, Road to the Larkybowl and the simulator only price teams still in the playoffs', async t => {
  const p = await openSite({ hash: 'betting-outright' });
  try {
    if (!await started(p)) return t.skip('no playoff games yet');
    const { out, alive, over } = await knockedOut(p);
    assert.ok(out.length, 'someone has been knocked out');
    const o = await p.evaluate(() => { const B = BK.get(); return { cf: SIM.teams.filter(f => B.o[f].cf > 0).sort(), title: SIM.teams.filter(f => B.o[f].title > 0).sort(), pairs: Object.keys(B.pairs).flatMap(k => k.split('|')) }; });
    assert.deepEqual(o.cf, alive.slice().sort());
    for (const f of [...o.title, ...o.pairs]) assert.ok(alive.includes(f), `${f} is out`);
    const linked = () => p.$$eval('#app table a[href^="#team-"]', as => [...new Set(as.map(a => a.getAttribute('href').slice(6).split('-')[0]))]);
    for (const hash of ['betting-outright', 'betting-conference', 'live-sim', 'live-preview']) {
      await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(900);
      const ids = await linked(); assert.ok(over || ids.length, `${hash} lists teams`);
      for (const f of ids) assert.ok(alive.includes(f), `${hash} still shows ${f}`);
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('Playoff Picture shows each playoff round so far with its scores, not the wild card round as if unplayed', async t => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    if (!await started(p)) return t.skip('no playoff games yet');
    const want = await p.evaluate(() => Object.fromEntries(['AFC', 'NFC'].map(c => [c, bracketState().conf[c].rounds.map(gs => gs.filter(g => g.h && g.a).map(g => ({ t: [g.h, g.a], s: g.r ? [g.h, g.a].map(f => String(g.r.g.a === f ? g.r.g.pa : g.r.g.pb)) : null, w: g.w })))])));
    for (const c of ['AFC', 'NFC']) {
      const got = await p.$$eval(`#picture-${c.toLowerCase()} .pround`, rs => rs.map(r => ({ name: r.querySelector('.divh').textContent, games: [...r.querySelectorAll('.game[data-game]')].map(g => ({ t: g.dataset.game.split('|'), s: [...g.querySelectorAll('.pts')].map(x => x.textContent), w: g.querySelector('.w')?.dataset.fid || null })) })));
      const rounds = want[c].filter(gs => gs.length);
      assert.deepEqual(got.map(r => r.name), ['Wild card round', 'Divisional round', 'Conference final'].slice(0, rounds.length));
      rounds.forEach((gs, i) => gs.forEach((g, j) => { assert.deepEqual(got[i].games[j].t, g.t); assert.equal(got[i].games[j].w, g.w); assert.deepEqual(got[i].games[j].s, g.s || []); }));
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('once the playoffs start, the Playoff Picture says how far each team got instead of 100% and 0% odds', async t => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    if (!await started(p)) return t.skip('no playoff games yet');
    const text = await p.$eval('#app', e => e.innerText);
    assert.doesNotMatch(text, /in the hunt|playoff odds/i);
    assert.match(text, /missed the playoffs/i);
    const { out, alive } = await knockedOut(p);
    const status = await p.$$eval('#app [data-status]', xs => Object.fromEntries(xs.map(x => [x.dataset.status, x.textContent])));
    for (const f of out) assert.match(status[f], /^Out in (wild card round|divisional round|conference final)$/);
    for (const f of alive) assert.doesNotMatch(status[f], /^Out in/);
    assert.equal(Object.keys(status).length, 14);
  } finally { await p.close2(); }
});

test('"Third time lucky?" is only said of a team that has lost exactly two Larkybowls', async () => {
  const src = readFileSync(new URL('../template.html', import.meta.url), 'utf8');
  assert.match(src, /lost === 2 \? \['Third time lucky\?'\]/);
  const p = await openSite({ hash: 'live-preview' });
  try {
    const text = await p.$eval('#app', e => e.innerText);
    for (const m of text.matchAll(/are 0-(\d+) in Larkybowls\. Third time lucky/g)) assert.equal(m[1], '2');
  } finally { await p.close2(); }
});
