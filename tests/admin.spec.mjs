import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

const ADMIN = { email: 'mark@example.com', name: 'Mark Alston', franchise_id: '0008', role: 'admin' };
const MEMBER = { email: 'grant@example.com', name: 'Grant Brown', franchise_id: '0002', role: 'member' };
function adminApi({ me = ADMIN, seasons = [{ season: 2024, closes_at: null }], capExisting = [] } = {}) {
  return c => {
    if (c.path === '/rest/v1/members' && c.method === 'GET') return { json: c.query.email ? (c.query.email === 'eq.' + me.email ? [me] : []) : [ADMIN, MEMBER] };
    if (c.path === '/rest/v1/award_seasons' && c.method === 'GET') return { json: seasons };
    if (c.path === '/rest/v1/hof_classes' && c.method === 'GET') return { json: [{ class: 2026, closes_at: null }] };
    if (c.path === '/rest/v1/settings' && c.method === 'GET') return { json: [{ key: 'lineup_watch_public_from', value: '2027-09-09T00:00:00Z' }] };
    if (c.path === '/rest/v1/cap' && c.method === 'GET') return { json: capExisting };
    if (c.method !== 'GET') return { status: c.method === 'POST' ? 201 : 204, json: [] };
    return undefined;
  };
}
const asAdmin = { signedIn: session(ADMIN.email, '00000000-0000-0000-0000-0000000000a1') };
const writes = (p, path) => p.sbCalls.filter(c => c.method !== 'GET' && c.path === path);
const go = async (p, sel) => { await p.click(sel); await p.waitForTimeout(300); };

test('signed out and plain members get "Page not found" at #admin', async () => {
  for (const opt of [{}, { signedIn: session(MEMBER.email) }]) {
    const p = await openSite({ hash: 'admin', ...opt, api: adminApi({ me: MEMBER }) });
    try { assert.match(await p.textContent('#app h1'), /Page not found/); assert.equal(await p.$('#adm-members'), null); } finally { await p.close2(); }
  }
});

test('admin adds a member (email lower-cased) and removes one', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
  try {
    assert.match(await p.textContent('#adm-members'), /Grant Brown/);
    await p.fill('form[data-adm="addmember"] [name=email]', ' New@Example.com ');
    await p.fill('form[data-adm="addmember"] [name=name]', 'New Owner');
    await p.selectOption('form[data-adm="addmember"] [name=franchise_id]', '0003');
    await go(p, 'form[data-adm="addmember"] button');
    const add = writes(p, '/rest/v1/members')[0];
    assert.equal(add.method, 'POST');
    assert.deepEqual([].concat(add.body)[0], { email: 'new@example.com', name: 'New Owner', franchise_id: '0003', role: 'member' });
    p.once('dialog', d => d.accept());
    await go(p, '[data-adm="remove"][data-email="grant@example.com"]');
    const del = writes(p, '/rest/v1/members').find(c => c.method === 'DELETE');
    assert.equal(del.query.email, 'eq.grant@example.com');
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('admin sets a voting close date, and opens a finished season that has no voting yet', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
  try {
    await p.fill('[data-adm-close="2024"]', '2027-01-31');
    await go(p, '[data-adm="saveclose"][data-season="2024"]');
    const patch = writes(p, '/rest/v1/award_seasons').find(c => c.method === 'PATCH');
    assert.equal(patch.query.season, 'eq.2024');
    assert.match(patch.body.closes_at, /^2027-01-31T23:59/);
    await go(p, '[data-adm="openseason"][data-season="2025"]');
    const open = writes(p, '/rest/v1/award_seasons').find(c => c.method === 'POST');
    assert.deepEqual([].concat(open.body)[0], { season: 2025 });
  } finally { await p.close2(); }
});

test('admin makes Lineup Watch public now', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
  try {
    await go(p, '[data-adm="lwnow"]');
    const w = writes(p, '/rest/v1/settings')[0];
    const row = [].concat(w.body)[0];
    assert.equal(row.key, 'lineup_watch_public_from');
    assert.ok(Math.abs(new Date(row.value) - Date.now()) < 60e3);
  } finally { await p.close2(); }
});

test('admin uploads next week\'s lineups', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
  try {
    await p.fill('form[data-adm="lineups"] textarea', JSON.stringify({ season: 2026, week: 15, lineups: { '0001': [['1', '2'], ['3']], '0002': [['4'], []] } }));
    await go(p, 'form[data-adm="lineups"] button');
    const w = writes(p, '/rest/v1/lineup_push')[0];
    assert.equal(w.query.on_conflict, 'season,week,franchise_id');
    assert.deepEqual(w.body.map(r => [r.franchise_id, r.starters, r.bench]), [['0001', ['1', '2'], ['3']], ['0002', ['4'], []]]);
    assert.match(await p.textContent('#adm-lineups-msg'), /2 lineups saved for week 15/);
  } finally { await p.close2(); }
});

const PENDING = [
  { id: 'm1799000000-0', mflId: '0', fid: '0004', ts: 1799000000, amount: 2.5, desc: 'Dropped Estime, Audric NOS RB (Salary: $10.00, Years Left On Contract: 1, Type Contract: Standard)', why: "MFL's player status couldn't be checked",
    doc: { fid: '0004', player: 'Audric Estime', pos: 'RB', nfl: 'NOS', salary: 10, years: 1, amount: 2.5, ts: 1799000000, src: 'mfl', mflId: '0', contract: 'Standard' } },
  { id: 'm1799000000-1', mflId: '1', fid: '0023', ts: 1799000000, amount: 5, desc: 'something odd', why: 'could not read the description', doc: null }];
const capState = (p, cap) => p.evaluate(c => { Object.assign(DB.cap, c); onRerender(); }, cap);

test('Cap Sync charges or waives a held drop into the ledger, and lists drops waiting to clear from MFL', async () => {
  for (const k of ['capcharge', 'capwaive']) {
    const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
    try {
      const old = await p.evaluate(() => DB.cap.rows[DB.cap.rows.length - 1].id);
      await capState(p, { pending: PENDING, waiting: [old] });
      await p.waitForSelector('#adm-cap [data-cap-pending]');
      const t = await p.textContent('#adm-cap');
      assert.match(t, /Needs your decision/);
      assert.match(t, /Audric Estime/);
      assert.match(t, /Fix or delete it in MFL/);
      assert.match(t, /Waiting to clear from MFL/);
      assert.ok(await p.getAttribute('#adm-cap a[href*="C=SALADJ"]', 'href'));
      await go(p, `[data-adm="${k}"][data-id="m1799000000-0"]`);
      const w = writes(p, '/rest/v1/cap');
      assert.equal(w.length, 1);
      const row = [].concat(w[0].body)[0];
      assert.equal(row.id, 'm1799000000-0');
      assert.equal(row.doc.amount, k === 'capcharge' ? 2.5 : 0);
      if (k === 'capwaive') { assert.equal(row.doc.mflAmount, 2.5); assert.equal(row.doc.note, 'Waived by the commissioner'); }
      assert.match(await p.textContent('#adm-cap-msg'), k === 'capcharge' ? /charged 2\.50/ : /waived/);
      assert.equal(await p.$('[data-cap-pending="m1799000000-0"]'), null);
    } finally { await p.close2(); }
  }
});

test('Clear LNFFL drops ticks only the recorded adjustments on MFL, asks, then deletes', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
  let href;
  try { href = await p.getAttribute('[data-cap-bookmark]', 'href'); } finally { await p.close2(); }
  assert.match(href, /^javascript:/);
  const { chromium } = await import('playwright');
  const b = await chromium.launch(); const pg = await b.newPage();
  const adj = [
    { id: '0', timestamp: '1797429600', franchise_id: '0004', amount: '2.5', description: 'Dropped Estime, Audric NOS RB (Salary: $10.00, Years Left On Contract: 1, Type Contract: Standard)' },
    { id: '1', timestamp: '1797429600', franchise_id: '0023', amount: '0.25', description: 'Dropped Parkinson, Colby LAR TE (Salary: $1.00, Years Left On Contract: 1, Type Contract: Standard)' },
    { id: '2', timestamp: '1797500000', franchise_id: '0001', amount: '1', description: 'Dropped New, Guy BUF WR (Salary: $4.00, Years Left On Contract: 1, Type Contract: Standard)' }];
  const row = a => `<tr><td>${a.franchise_id}</td><td>${a.amount}</td><td>${a.description}</td><td><input type="checkbox" name="D_${a.id}"></td></tr>`;
  await pg.route('https://www45.myfantasyleague.com/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/export')) return r.fulfill({ json: { salaryAdjustments: { salaryAdjustment: adj } } });
    return r.fulfill({ contentType: 'text/html', body: `<table>${adj.map(row).join('')}</table><input type="checkbox" name="DEL_ALL_ADJ" checked>
      <input type="button" name="DSUBMIT" value="Delete Salary Adjustments" onclick="window.deleted=[...document.querySelectorAll('input:checked')].map(b=>b.name)">` });
  });
  await pg.route('https://www.lnffl.com/cap.json*', r => r.fulfill({ json: { ids: ['m1797429600-0'] }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await pg.route('https://test.supabase.co/**', r => r.fulfill({ json: [{ id: 'm1797429600-1' }], headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } }));
  try {
    await pg.goto('https://www45.myfantasyleague.com/2026/csetup?L=66918&C=SALADJ');
    let msg = '';
    pg.once('dialog', d => { msg = d.message(); d.accept(); });
    await pg.evaluate(code => (0, eval)(code), decodeURIComponent(href.slice('javascript:'.length)));
    await pg.waitForFunction(() => window.deleted);
    assert.deepEqual(await pg.evaluate(() => window.deleted), ['D_0', 'D_1']);
    assert.match(msg, /Delete 2 salary adjustments/);
    assert.match(msg, /Estime, Audric NOS RB: \$2\.5/);
    assert.match(msg, /1 not yet recorded will be left alone/);
  } finally { await b.close(); }
});
