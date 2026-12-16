import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

const tables = p => p.$$eval('#app table', ts => ts.map(t => ({
  h: [...t.tHead.rows].pop().cells && [...[...t.tHead.rows].pop().cells].map(c => c.textContent.replace(/[▲▼]/g, '').trim()),
  rows: [...t.tBodies[0].rows].map(r => [...r.cells].map(c => c.textContent.trim())),
  cls: [...t.tBodies[0].rows].map(r => r.cells[2]?.querySelector('b')?.className || '')
})));

test('franchise page: each season record links to that team-season page', async () => {
  const p = await openSite({ hash: 'team-0021' });
  try {
    const links = await p.$$eval('#app section a[href^="#team-0021-"]', as => as.map(a => [a.getAttribute('href'), a.textContent]));
    assert.ok(links.length >= 10, 'one link per season');
    for (const [href, txt] of links) assert.match(txt, /^\d+-\d+-\d+$/, href);
    await p.evaluate(() => { location.hash = '#team-0021-2025'; });
    await p.waitForFunction(() => /2025 Morningside/.test(document.querySelector('#app h1')?.textContent || ''));
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('team-season page: every game in order with the running record, ranks out of the league, playoffs last', async () => {
  const p = await openSite({ hash: 'team-0021-2025' });
  try {
    const want = await p.evaluate(() => { const r = STAND[2025]['0021'];
      return { w: r.w, l: r.l, t: r.t, n: G.filter(g => g.y === 2025 && (g.a === '0021' || g.b === '0021')).length, teams: Object.values(STAND[2025]).filter(x => x.games).length }; });
    const [sch, ros] = await tables(p);
    assert.deepEqual(sch.h, ['Wk', 'Opponent', 'Result', 'Score', 'Record', 'Wk Rank', 'All-Play']);
    assert.equal(sch.rows.length, want.n);
    const reg = sch.rows.filter(r => !/PO/.test(r[0])), po = sch.rows.filter(r => /PO/.test(r[0]));
    assert.ok(po.length > 0 && sch.rows.indexOf(po[0]) === reg.length, 'playoff games follow the regular season');
    assert.equal(reg.at(-1)[4], `${want.w}-${want.l}${want.t ? '-' + want.t : ''}`, 'final record matches the standings');
    for (const r of reg) {
      const [, rk, of] = r[5].match(/^(\d+)\D+of (\d+)$/), [aw, al] = r[6].split('-').map(Number);
      assert.equal(+of, want.teams, `week ${r[0]}: each franchise counted once`);
      assert.ok(+rk <= want.teams && aw + al <= want.teams - 1, `week ${r[0]} all-play ${r[6]}`);
    }
    for (const r of po) assert.equal(r[5] + r[6], '', 'no weekly rank in the playoffs');
    const cls = (await tables(p))[0].cls;
    sch.rows.forEach((r, i) => assert.equal(cls[i], 'r' + r[2]));
    assert.deepEqual(ros.h.slice(0, 3), ['Player', 'Pos', 'Wks']);
    assert.ok(ros.rows.length > 10);
    const nav = await p.$$eval('#app a[href^="#team-0021-20"]', as => as.map(a => a.getAttribute('href')));
    assert.ok(nav.includes('#team-0021-2024') && nav.includes('#team-0021-2026'));
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('team-season page: NFL.com years say the lineups are gone; a year the franchise did not play is not found', async () => {
  let p = await openSite({ hash: 'team-0004-2012' });
  try {
    assert.match(await p.$eval('#app', e => e.innerText), /No lineups for 2012: they were on NFL\.com/);
  } finally { await p.close2(); }
  p = await openSite({ hash: 'team-0021-2010' });
  try { assert.equal(await p.$eval('#app h1', e => e.textContent), 'Page not found'); } finally { await p.close2(); }
});

test('season standings: team names open that team-season page', async () => {
  const p = await openSite({ hash: 'season-2025' });
  try {
    const hrefs = await p.$$eval('#stdiv a, #stconf a, #app table a', as => as.map(a => a.getAttribute('href')));
    assert.ok(hrefs.includes('#team-0021-2025'));
    assert.ok(hrefs.filter(h => /^#team-\w+-2025$/.test(h)).length >= 32, 'every franchise in the standings');
  } finally { await p.close2(); }
});
