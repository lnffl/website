import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

const ADMIN = { email: 'mark@example.com', name: 'Mark Alston', franchise_id: '0008', role: 'admin' };
const SAVED = { season: 2026, updated: '1 Jan 2027', items: [{ date: '2027-02-01', event: 'Rookie draft', note: 'Online, 7pm' }, { date: null, event: 'Awards night', note: '' }] };
function api({ dates } = {}) {
  return c => {
    if (c.path === '/rest/v1/members' && c.method === 'GET') return { json: c.query.email ? (c.query.email === 'eq.' + ADMIN.email ? [ADMIN] : []) : [ADMIN] };
    if (c.path === '/rest/v1/award_seasons' && c.method === 'GET') return { json: [] };
    if (c.path === '/rest/v1/hof_classes' && c.method === 'GET') return { json: [] };
    if (c.path === '/rest/v1/settings' && c.method === 'GET') {
      const rows = [{ key: 'lineup_watch_public_from', value: '2027-09-09T00:00:00Z' }, ...(dates ? [{ key: 'dates', value: dates }] : [])];
      return { json: c.query.key ? rows.filter(r => 'eq.' + r.key === c.query.key) : rows };
    }
    if (c.path === '/rest/v1/cap' && c.method === 'GET') return { json: [] };
    if (c.method !== 'GET') return { status: c.method === 'POST' ? 201 : 204, json: [] };
    return undefined;
  };
}
const asAdmin = { signedIn: session(ADMIN.email, '00000000-0000-0000-0000-0000000000a1') };
const writes = (p, path) => p.sbCalls.filter(c => c.method !== 'GET' && c.path === path);
const go = async (p, sel) => { await p.click(sel); await p.waitForTimeout(300); };
const rows = p => p.$$eval('#adm-dates tbody tr', trs => trs.map(tr => [...tr.querySelectorAll('input')].map(i => i.value)));

test('Important Dates: dates saved in Admin replace the built-in list for every visitor', async () => {
  const p = await openSite({ hash: 'live-dates', api: api({ dates: SAVED }) });
  try {
    await p.waitForFunction(() => /Rookie draft/.test(document.getElementById('app').innerText));
    const t = await p.$eval('#app', e => e.innerText);
    assert.match(t, /Awards night/); assert.match(t, /Last updated 1 Jan 2027/);
    assert.doesNotMatch(t, /Week 15: Conference Semi-finals/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('Important Dates: with nothing saved in Admin the built-in list shows', async () => {
  const p = await openSite({ hash: 'live-dates', api: api() });
  try {
    await p.waitForTimeout(500);
    assert.match(await p.$eval('#app', e => e.innerText), /Larkybowl XVII/);
  } finally { await p.close2(); }
});

test('Admin: edit, add and remove Important Dates, then save them for everyone', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: api() });
  try {
    const before = await rows(p);
    assert.ok(before.length > 3, 'starts from the built-in list');
    assert.ok(before.some(r => /Larkybowl XVII/.test(r[1])));
    await p.fill('#adm-dates tbody tr:nth-child(1) [data-dt="event"]', 'Week 14: Wild Card Weekend');
    await go(p, '[data-adm="dateadd"]');
    const n = (await rows(p)).length;
    assert.equal(n, before.length + 1);
    await p.fill(`#adm-dates tbody tr:nth-child(${n}) [data-dt="date"]`, '2027-08-20');
    await p.fill(`#adm-dates tbody tr:nth-child(${n}) [data-dt="event"]`, '2027 auction');
    await p.fill(`#adm-dates tbody tr:nth-child(${n}) [data-dt="note"]`, 'Glasgow');
    await go(p, '#adm-dates tbody tr:nth-child(2) [data-adm="dateremove"]');
    await go(p, '[data-adm="datesave"]');
    const w = writes(p, '/rest/v1/settings').find(c => [].concat(c.body)[0]?.key === 'dates');
    assert.ok(w, 'saved to settings.dates');
    const v = [].concat(w.body)[0].value;
    assert.equal(v.items.length, before.length);
    assert.equal(v.items[0].event, 'Week 14: Wild Card Weekend');
    assert.ok(!v.items.some(x => x.event === before[1][1]), 'removed row gone');
    assert.deepEqual(v.items.find(x => x.event === '2027 auction'), { date: '2027-08-20', event: '2027 auction', note: 'Glasgow' });
    assert.match(v.updated, /^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
    assert.match(await p.textContent('#adm-dates-msg'), /saved/i);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('Admin: a date without an event is refused, and a blank date saves as TBC', async () => {
  const p = await openSite({ hash: 'admin', ...asAdmin, api: api({ dates: SAVED }) });
  try {
    assert.equal((await rows(p)).length, 2, 'starts from the saved list');
    await go(p, '[data-adm="dateadd"]');
    await p.fill('#adm-dates tbody tr:nth-child(3) [data-dt="date"]', '2027-03-01');
    await go(p, '[data-adm="datesave"]');
    assert.equal(writes(p, '/rest/v1/settings').length, 0);
    assert.match(await p.textContent('#adm-dates-msg'), /event/i);
    await p.fill('#adm-dates tbody tr:nth-child(3) [data-dt="event"]', 'Trade deadline');
    await go(p, '[data-adm="datesave"]');
    const v = [].concat(writes(p, '/rest/v1/settings')[0].body)[0].value;
    assert.deepEqual(v.items[1], { date: null, event: 'Awards night', note: '' });
  } finally { await p.close2(); }
});
