import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite, session } from './helpers/site.mjs';

const past = new Date(Date.now() - 86400e3).toISOString(), future = new Date(Date.now() + 7 * 86400e3).toISOString();
/* a fake LNFFL database for the awards pages */
function awardsApi({ member = true, closes2025 = null, mine = { awards: {}, hof: {} }, inductees = [], tally = [], hofTally = [] } = {}) {
  return c => {
    if (c.path === '/rest/v1/members') return { json: member ? [{ email: 'grant@example.com', name: 'Grant Brown', franchise_id: '0002', role: 'member' }] : [] };
    if (c.path === '/rest/v1/award_seasons') return { json: [{ season: 2024, closes_at: null }, { season: 2025, closes_at: closes2025 }] };
    if (c.path === '/rest/v1/hof_classes') return { json: [{ class: 2026, closes_at: null }] };
    if (c.path === '/rest/v1/rpc/my_ballots') return { json: mine };
    if (c.path === '/rest/v1/rpc/award_tally') return { json: tally };
    if (c.path === '/rest/v1/rpc/hof_tally') return { json: hofTally };
    if (c.path === '/rest/v1/rpc/hof_inductees') return { json: inductees };
    if (c.method === 'POST' && /award_ballots|hof_ballots/.test(c.path)) return { status: 201, json: [] };
    return undefined;
  };
}
const asMember = { signedIn: session('grant@example.com') };

test('signed out: Vote and Results ask you to sign in and show no ballot or totals', async () => {
  for (const hash of ['awards', 'awards-vote', 'awards-results']) {
    const p = await openSite({ hash, api: awardsApi() });
    try {
      assert.ok(await p.isVisible('form[data-on="signin"]'), hash + ' shows sign-in');
      assert.equal(await p.$('.awballot'), null); assert.equal(await p.$('.awres'), null);
      assert.ok(!p.sbCalls.some(c => /award_tally|my_ballots/.test(c.path)), 'no tallies fetched signed out');
      assert.deepEqual(p.errors, []);
    } finally { await p.close2(); }
  }
});

test('member votes MVP 2025, then changes it: one row per award, upserted', async () => {
  const p = await openSite({ hash: 'awards-vote', ...asMember, api: awardsApi() });
  try {
    const sel = 'select[data-aw="mvp"]';
    const opts = await p.$$eval(sel + ' option', o => o.map(x => x.value).filter(Boolean));
    await p.selectOption(sel, opts[0]); await p.click('#awsave'); await p.waitForTimeout(300);
    await p.selectOption(sel, opts[1]); await p.click('#awsave'); await p.waitForTimeout(300);
    const posts = p.sbCalls.filter(c => c.method === 'POST' && c.path === '/rest/v1/award_ballots');
    assert.equal(posts.length, 2);
    assert.equal(posts[0].query.on_conflict, 'user_id,season,award');
    const rows = posts.map(c => [].concat(c.body).find(r => r.award === 'mvp'));
    assert.deepEqual(rows.map(r => [r.season, r.award, r.pick]), [[2025, 'mvp', opts[0]], [2025, 'mvp', opts[1]]]);
    assert.ok(!('user_id' in rows[0]), 'user id comes from the login, not the page');
    assert.match(await p.textContent('#app'), /you can change your vote until voting closes/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('closed season: ballot is read-only with the closing date', async () => {
  const p = await openSite({ hash: 'awards-vote', ...asMember, api: awardsApi({ closes2025: past }) });
  try {
    assert.ok(await p.isDisabled('#awsave'));
    assert.match(await p.textContent('#app'), /Voting for 2025 closed on/);
  } finally { await p.close2(); }
});

test('open season with a close date says when it closes', async () => {
  const p = await openSite({ hash: 'awards-vote', ...asMember, api: awardsApi({ closes2025: future }) });
  try { assert.match(await p.textContent('#app'), /Voting for 2025 closes on/); assert.ok(!(await p.isDisabled('#awsave'))); } finally { await p.close2(); }
});

test('Results show the members-only tallies', async () => {
  const p = await openSite({ hash: 'awards-results', ...asMember, api: awardsApi({ tally: [{ season: 2025, award: 'flop', pick: '0002', votes: 3 }] }) });
  try { assert.equal(await p.$$eval('.awres li', l => l.length), 1); assert.match(await p.textContent('.awres'), /3 votes · 100%/); } finally { await p.close2(); }
});

test('Hall of Fame inductees are public; the vote count table is members only', async () => {
  const ind = [{ class: 2026, pick: 'c:mark-alston', pct: 0.8 }];
  const p = await openSite({ hash: 'awards-hof', api: awardsApi({ inductees: ind }) });
  try {
    assert.equal(await p.$$eval('.plaque', l => l.length), 1);
    assert.match(await p.textContent('.plaque'), /80% of ballots/);
    assert.match(await p.textContent('#app'), /Sign in to see the Hall of Fame voting/);
  } finally { await p.close2(); }
});

test('Hall of Fame ballot saves the picks for the class', async () => {
  const p = await openSite({ hash: 'awards-vote', ...asMember, api: awardsApi() });
  try {
    const boxes = await p.$$('[data-hof]');
    await boxes[0].check(); await boxes[1].check();
    await p.click('#hofsave'); await p.waitForTimeout(300);
    const post = p.sbCalls.find(c => c.method === 'POST' && c.path === '/rest/v1/hof_ballots');
    assert.equal(post.query.on_conflict, 'user_id,class');
    const row = [].concat(post.body)[0];
    assert.equal(row.class, 2026); assert.equal(row.picks.length, 2);
  } finally { await p.close2(); }
});

test('a crafted pick from the database is shown as text, never run as HTML', async () => {
  const bad = '"><img id=pwn src=x onerror="window.__pwned=1">';
  const tally = ['mvp', 'flop', 'coy'].map(award => ({ season: 2025, award, pick: bad, votes: 1 }));
  const p = await openSite({ hash: 'awards-results', ...asMember, api: awardsApi({ tally, inductees: [{ class: 2026, pick: 'p:' + bad, pct: 1 }] }) });
  try {
    await p.waitForTimeout(300);
    assert.equal(await p.$('#pwn'), null);
    await p.evaluate(() => { location.hash = 'awards-hof'; }); await p.waitForTimeout(400);
    assert.equal(await p.$('#pwn'), null);
    assert.equal(await p.evaluate(() => window.__pwned), undefined);
  } finally { await p.close2(); }
});
