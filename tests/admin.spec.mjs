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

test('cap import adds new drops, skips recorded ones and reports conflicts', async () => {
  const same = { id: 'm1-1', doc: { player: 'A', salary: 4, years: 1, amount: 1 } };
  const diff = { id: 'm3-3', doc: { player: 'C', salary: 8, years: 2, amount: 4 } };
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi({ capExisting: [same, { id: 'm3-3', doc: { player: 'C', salary: 8, years: 1, amount: 2 } }] }) });
  try {
    await p.fill('form[data-adm="capimport"] textarea', JSON.stringify({ rows: [same, { id: 'm2-2', doc: { player: 'B', salary: 4, years: 1, amount: 1 } }, diff] }));
    await go(p, 'form[data-adm="capimport"] button');
    const w = writes(p, '/rest/v1/cap');
    assert.equal(w.length, 1);
    assert.deepEqual(w[0].body.map(r => r.id), ['m2-2']);
    const msg = await p.textContent('#adm-cap-msg');
    assert.match(msg, /1 added, 1 already recorded/);
    assert.match(msg, /m3-3/);
    await p.fill('form[data-adm="capstatus"] [name=cleared]', '2');
    await go(p, 'form[data-adm="capstatus"] button');
    const st = [].concat(writes(p, '/rest/v1/cap_status')[0].body)[0];
    assert.equal(st.id, 1); assert.equal(st.doc.added, 1); assert.equal(st.doc.cleared, 2);
    assert.ok(Math.abs(st.doc.checked - Date.now() / 1000) < 60);
  } finally { await p.close2(); }
});

test('"Checked, nothing new" records the check with nothing added', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: adminApi() });
  try {
    await go(p, '[data-adm="capnothing"]');
    const st = [].concat(writes(p, '/rest/v1/cap_status')[0].body)[0];
    assert.equal(st.doc.added, 0); assert.equal(st.doc.cleared, 0);
  } finally { await p.close2(); }
});
