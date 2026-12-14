import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

const ADMIN = { email: 'mark@example.com', name: 'Mark Alston', franchise_id: '0008', role: 'admin' };
function lwApi({ publicFrom = '2099-01-01T00:00:00Z', me = null, rows = [{ franchise_id: '0001', starters: ['10700'], bench: [], pushed_at: '2026-12-13T10:00:00Z' }] } = {}) {
  return c => {
    if (c.path === '/rest/v1/members') return { json: me ? [me] : [] };
    if (c.path === '/rest/v1/settings') return { json: [{ key: 'lineup_watch_public_from', value: publicFrom }] };
    if (c.path === '/rest/v1/lineup_push') return { json: rows };
    return undefined;
  };
}
const navShown = p => p.$eval('nav a[href="#live-watch"]', a => getComputedStyle(a).display !== 'none');

test('signed out before the public date: Lineup Watch is hidden everywhere and its address is "not found"', async () => {
  const p = await openSite({ hash: 'live', api: lwApi() });
  try {
    assert.equal(await navShown(p), false, 'menu link hidden');
    assert.equal(await p.$('#app a.tablink[href="#live-watch"]'), null, 'no Live tab');
    assert.ok(!p.sbCalls.some(c => c.path === '/rest/v1/lineup_push'), 'lineups not even asked for');
    await p.evaluate(() => { location.hash = 'live-watch'; }); await p.waitForTimeout(300);
    assert.match(await p.textContent('#app h1'), /Page not found/);
    await p.evaluate(() => { location.hash = 'live-sim'; }); await p.waitForTimeout(800);
    assert.match(await p.textContent('#app'), /Playoff Simulator/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('the page itself carries no submitted lineups', async () => {
  const p = await openSite({ hash: 'home', api: lwApi() });
  try { assert.deepEqual(await p.evaluate(() => DB.watch.lineups), {}); } finally { await p.close2(); }
});

test('admin sees Lineup Watch with the pushed lineups for the coming week', async () => {
  const p = await openSite({ hash: 'live-watch', signedIn: session(ADMIN.email), api: lwApi({ me: ADMIN }) });
  try {
    await p.waitForTimeout(500);
    const cw = await p.evaluate(() => DB.watch.cw);
    const q = p.sbCalls.find(c => c.path === '/rest/v1/lineup_push');
    assert.equal(q.query.week, 'eq.' + cw);
    assert.equal(await navShown(p), true);
    assert.equal(await p.evaluate(() => Object.keys(DB.watch.lineups).length), 1);
    assert.ok(await p.evaluate(() => LW.now.length > 0), 'this week\'s checks run on the pushed lineups');
    assert.match(await p.textContent('#app'), /Lineup Watch/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('after the public date everyone sees it', async () => {
  const p = await openSite({ hash: 'live', api: lwApi({ publicFrom: '2000-01-01T00:00:00Z' }) });
  try {
    await p.waitForTimeout(400);
    assert.equal(await navShown(p), true);
    assert.ok(await p.$('#app a.tablink[href="#live-watch"]'));
    assert.ok(p.sbCalls.some(c => c.path === '/rest/v1/lineup_push'));
  } finally { await p.close2(); }
});

test('the page is a proper HTML document (charset, mobile viewport)', async () => {
  const p = await openSite({ hash: 'home', api: lwApi() });
  try {
    assert.equal(await p.evaluate(() => document.characterSet), 'UTF-8');
    assert.ok(await p.$('head meta[name="viewport"]'));
    assert.equal(await p.evaluate(() => document.compatMode), 'CSS1Compat');
  } finally { await p.close2(); }
});
