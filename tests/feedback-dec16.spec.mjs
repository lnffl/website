import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

const vis = (p, sel) => p.$$eval(sel, es => es.filter(e => e.offsetParent).map(e => e.textContent.trim()));
const section = (p, h2) => p.evaluate(h => { const e = [...document.querySelectorAll('#app h2')].find(x => x.textContent === h); return e ? e.closest('section').innerText : null; }, h2);

test('highlighted rows use an NFL blue tint with a Shield Blue bar, not yellow', async () => {
  const p = await openSite({ hash: 'season-2025' });
  try {
    const [bg, bar] = await p.$eval('tr.champ', tr => [getComputedStyle(tr.children[1]).backgroundColor, getComputedStyle(tr.children[0]).boxShadow]);
    assert.equal(bg, 'rgb(219, 232, 250)');
    assert.match(bar, /rgb\(1, 51, 105\).*inset|inset.*rgb\(1, 51, 105\)/);
  } finally { await p.close2(); }
});

test('How Often a Score Wins sits on Season Trends, in bands up to 200+', async () => {
  let p = await openSite({ hash: 'insights-playoffs' });
  try { assert.equal(await section(p, 'How Often a Score Wins'), null); } finally { await p.close2(); }
  p = await openSite({ hash: 'insights-trends' });
  try {
    const t = await section(p, 'How Often a Score Wins');
    for (const band of ['160–169', '170–179', '180–189', '190–199', '200+']) assert.match(t, new RegExp(band));
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('Start of the Season: ties read W-L-T and the rows run from 3-0 down', async () => {
  const p = await openSite({ hash: 'insights-trends' });
  try {
    const keys = await p.evaluate(() => { const s = [...document.querySelectorAll('#app h2')].find(x => x.textContent === 'Start of the Season').closest('section');
      return [...s.querySelectorAll('tbody tr')].map(r => r.children[0].textContent); });
    assert.equal(keys[0], '3-0');
    assert.equal(keys[keys.length - 1], '0-3');
    assert.ok(keys.every(k => k.split('-').map(Number).reduce((a, b) => a + b, 0) === 3), keys.join(' '));
  } finally { await p.close2(); }
});

test('Odds: pick any week of the season; the table shows records after that week and the change since the week before', async () => {
  const p = await openSite({ hash: 'odds' });
  try {
    const wks = await vis(p, '[data-owk]');
    assert.ok(wks.length >= 2);
    await p.click('[data-owk="3"]');
    assert.match(await p.textContent('#oddsNowH'), /After Week 3/);
    const recs = await p.$$eval('#oddsNow tbody tr td:nth-child(4)', ts => ts.map(t => t.textContent));
    /* games played by the end of week 3 (a double-header week means more than 3) */
    const n = await p.evaluate(() => G.filter(g => g.y === CUR && g.t === 'R' && g.w <= 3 && (g.a === '0021' || g.b === '0021')).length);
    assert.ok(n >= 3 && recs.length && recs.every(r => r.endsWith(`after ${n}`)), recs.slice(0, 3).join(' | '));
    assert.ok((await p.$$eval('#oddsNow th', ts => ts.map(t => t.textContent))).some(h => /^Change/.test(h)));
    await p.click('[data-owk="1"]');
    assert.ok(!(await p.$$eval('#oddsNow th', ts => ts.map(t => t.textContent))).some(h => /^Change/.test(h)), 'no change column after week 1');
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

for (const page of ['teams', 'coaches']) test(`${page}: one table with Regular Season, Playoffs and Total side by side, plus losing seasons`, async () => {
  const p = await openSite({ hash: page });
  try {
    assert.equal(await p.$$eval('[data-rmode]', b => b.length), 0, 'no tabs');
    const t = await p.evaluate(() => { const tb = document.querySelector('main section table'); const hr = tb.tHead.rows;
      const groups = [...hr[0].cells].flatMap(c => Array(c.colSpan).fill(c.textContent.trim()));
      const h = [...hr[hr.length - 1].cells].map(c => c.textContent.replace(/[▲▼]/g, '').trim());
      const rows = [...tb.tBodies[0].rows].map(r => [...r.cells].map(c => c.textContent.trim()));
      return { groups, h, rows, n: document.querySelectorAll('main section table').length }; });
    assert.equal(t.n, 1);
    const col = (g, h) => { const i = t.h.findIndex((x, j) => x === h && t.groups[j] === g); assert.ok(i >= 0, `${g} ${h}`); return i; };
    const rec = s => { const [w, l, ti] = s.split('-').map(Number); return [w, l, ti || 0]; };
    const R = col('Regular Season', 'W-L-T'), P = col('PO', 'W-L'), T = col('Total', 'W-L-T');
    col('Total', 'Pct'); col('Total', 'PF'); col('Total', 'PF/G'); col('Honours', 'PO'); col('Honours', 'LB');
    const W = col('Seasons', 'Winning'), L = col('Seasons', 'Losing'), B = col('Seasons', 'Best Run'), X = col('Seasons', 'Worst Run'), Y = t.h.indexOf('Yrs');
    assert.ok(!t.groups.includes('Playoffs') && !t.h.includes('Larkybowls'), 'short headers');
    assert.ok(t.rows.length > 10);
    for (const r of t.rows) {
      const reg = rec(r[R]), po = rec(r[P]), tot = rec(r[T]);
      assert.deepEqual(tot, [reg[0] + po[0], reg[1] + po[1], reg[2]], r[0]);
      assert.match(r[W], /^\d+$/, 'no "of x"');
      assert.ok(+r[L] >= 0 && +r[W] + +r[L] <= +r[Y], `${r[0]} winning ${r[W]} losing ${r[L]}`);
      assert.ok(+r[X] <= +r[L] && +r[B] <= +r[W], `${r[0]} runs`);
    }
    assert.ok(t.rows.some(r => rec(r[P])[0] > 0));
    assert.ok(t.rows.some(r => +r[L] > 0));
    assert.ok(t.rows.some(r => +r[X] > 1), 'some franchise has had losing seasons in a row');
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('teams: losing seasons match the franchise page count', async () => {
  const p = await openSite({ hash: 'teams' });
  try {
    const got = await p.evaluate(() => { const tb = document.querySelector('main section table'); const hr = tb.tHead.rows;
      const h = [...hr[hr.length - 1].cells].map(c => c.textContent.replace(/[▲▼]/g, '').trim());
      const r = [...tb.tBodies[0].rows].find(x => x.cells[0].textContent.includes('Hogganfield Hamsters'));
      return { shown: +r.cells[h.indexOf('Losing')].textContent, want: wsInfo(teamSeasons('0026')).lose }; });
    assert.equal(got.shown, got.want);
    assert.ok(got.want > 0);
  } finally { await p.close2(); }
});

test('timeline puts dual ownership in 2017, not 2009', async () => {
  const p = await openSite({ hash: 'history-timeline' });
  try {
    const y = await p.evaluate(() => { const e = [...document.querySelectorAll('.tle')].find(x => /Dual ownership/.test(x.textContent)); const li = e?.closest('.tli'); return li ? li.textContent.match(/20\d\d/)?.[0] : null; });
    assert.equal(y, '2017');
  } finally { await p.close2(); }
});

test('Three Wins Over One Opponent counts the playoff win and says how it happens', async () => {
  const p = await openSite({ hash: 'factbook-standings' });
  try {
    const t = await section(p, 'Three Wins Over One Opponent in a Season');
    assert.match(t, /division rival home and away, then beat them again in the playoffs/);
    assert.doesNotMatch(t, /No games yet/);
    assert.match(t, /3 of 3/);
  } finally { await p.close2(); }
});

test('Draft Redo gives each conference draft its own row', async () => {
  const p = await openSite({ hash: 'draft-redo' });
  try {
    const drafts = await p.evaluate(() => { const s = [...document.querySelectorAll('#app h2')].find(x => x.textContent === 'Draft by Draft').closest('section');
      return [...s.querySelectorAll('tbody tr')].map(r => [r.cells[0].textContent, +r.cells[1].textContent]); });
    assert.deepEqual(drafts.filter(d => /^2025/.test(d[0])), [['2025 AFC', 32], ['2025 NFC', 32]]);
    assert.deepEqual(drafts.filter(d => /^2016/.test(d[0])), [['2016', 48]]);
  } finally { await p.close2(); }
});

test('draft records and insights use rookie drafts only; the 2009 redraft has its own section', async () => {
  const p = await openSite({ hash: 'insights-drafts' });
  try {
    const best = await p.evaluate(() => { const h = [...document.querySelectorAll('#app h2, #app h3')].find(x => x.textContent === 'Best Draft Pick'); return h.closest('section, div').innerText; });
    assert.doesNotMatch(best, /\b2009\b/);
    assert.match(await section(p, 'The Redraft Era (2009–2013)'), /full draft of every player/);
    assert.ok(await section(p, '2009 Redraft by Round'));
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

const ADMIN = { email: 'mark@example.com', name: 'Mark Alston', franchise_id: '0008', role: 'admin' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
const api = branding => c => {
  if (c.path === '/rest/v1/settings' && c.method === 'GET') return { json: c.query.key && c.query.key !== 'eq.branding' ? [] : [{ key: 'branding', value: branding }] };
  if (c.path === '/rest/v1/members' && c.method === 'GET') return { json: [ADMIN] };
  if (c.path.startsWith('/storage/v1/object/branding')) return { json: { Key: 'branding/x', Id: 'x' } };
  if (c.method !== 'GET') return { status: c.method === 'POST' ? 201 : 204, json: [] };
  return undefined;
};

test('a team logo shows top right of that franchise page only', async () => {
  const p = await openSite({ hash: 'team-0021', api: api({ logo: null, favicon: null, 'team-0021': 77 }) });
  try {
    await p.waitForSelector('.tlogo img');
    assert.match(await p.getAttribute('.tlogo img', 'src'), /\/storage\/v1\/object\/public\/branding\/team-0021\?v=77$/);
    await p.evaluate(() => { location.hash = '#team-0020'; }); await p.waitForTimeout(300);
    assert.equal(await p.$('.tlogo img'), null);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('admin uploads a team logo: stored as branding/team-<fid>, other logos kept', async () => {
  const p = await openSite({ hash: 'admin', signedIn: session(ADMIN.email, '00000000-0000-0000-0000-0000000000a1'), api: api({ logo: 5, favicon: 6 }) });
  try {
    await p.waitForSelector('#adm-team');
    await p.selectOption('#adm-team', '0021');
    await p.setInputFiles('[data-adm-file="team"]', { name: 't.png', mimeType: 'image/png', buffer: PNG });
    await p.click('[data-adm="brandup"][data-img="team"]'); await p.waitForTimeout(400);
    assert.ok(p.sbCalls.find(c => c.method === 'POST' && c.path === '/storage/v1/object/branding/team-0021'));
    const row = [].concat(p.sbCalls.find(c => c.method === 'POST' && c.path === '/rest/v1/settings').body)[0];
    assert.equal(typeof row.value['team-0021'], 'number');
    assert.equal(row.value.logo, 5); assert.equal(row.value.favicon, 6);
    assert.match(await p.textContent('#adm-teamlogo-msg'), /logo updated/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('honours count as soon as they are decided: regular season ones once it ends, playoff ones round by round', async () => {
  const p = await openSite({ hash: 'teams' });
  try {
    const h = await p.evaluate(() => {
      const rows = Object.values(STAND[CUR]).filter(r => r.games);
      const fid = rows[0].fid, played = teamSeasons(fid).filter(s => s.w + s.l + s.t > 0 && (s.y !== CUR || regDone(CUR))).length;
      return { regOver: regDone(CUR), divs: DB.seasons[CUR].settings.divs, div: rows.filter(r => r.hon?.div).length, wc: rows.filter(r => r.hon?.wc).length, rs: rows.filter(r => r.hon?.rs).length,
        conf: rows.filter(r => r.hon?.conf).length, confWon: (BR[CUR] || []).filter(b => b.conf && b.champion).length, title: rows.filter(r => r.hon?.title).length,
        champ: CHAMPS.some(c => c.y === CUR), win: wsInfo(teamSeasons(fid)).n === played };
    });
    assert.equal(h.div, h.regOver ? h.divs : 0); assert.equal(h.rs, h.regOver ? 1 : 0); assert.equal(h.wc > 0, h.regOver);
    assert.equal(h.conf, h.confWon); assert.equal(h.title, h.champ ? 1 : 0);
    assert.ok(h.win, 'this season counts as a winning or losing season once the regular season is over');
  } finally { await p.close2(); }
});
