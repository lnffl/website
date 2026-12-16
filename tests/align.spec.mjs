import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* tables of the same shape in the same section (division standings, the scoring tables, the odds games...) line up
   column for column, at every screen size, after a sort and after a tab switch */
const misaligned = p => p.evaluate(() => {
  const ts = [...document.querySelectorAll('#app table')].filter(t => t.offsetParent && t.tHead && !t.classList.contains('stk'));
  const groups = new Map(); for (const t of ts) { const k = (t.closest('section') ? [...document.querySelectorAll('section')].indexOf(t.closest('section')) : -1) + '|' + [...t.tHead.rows[0].cells].map(c => c.textContent.replace(/[▲▼\s]/g, '')).join('|');
    (groups.get(k) || groups.set(k, []).get(k)).push(t); }
  const bad = []; for (const [k, list] of groups) { if (list.length < 2) continue;
    const pos = list.map(t => [...t.tHead.rows[0].cells].map(c => c.getBoundingClientRect().left - t.getBoundingClientRect().left));
    const worst = Math.max(...pos[0].map((_, i) => Math.max(...pos.map(p => p[i])) - Math.min(...pos.map(p => p[i]))));
    if (worst > 2) bad.push(`${list[0].closest('section')?.querySelector('h2')?.textContent}: ${Math.round(worst)}px`); }
  return bad;
});
const ROUTES = ['home', 'live-picture', 'betting-week', 'factbook-splits', 'rulebook', 'history-rules', 'season-2026', 'season-2018'];

test('same-shaped tables in a section line up at HD, laptop, tablet and phone sizes', async () => {
  const p = await openSite({ hash: 'home', realFonts: true });
  try {
    const bad = [];
    for (const [w, h] of [[1920, 1080], [1366, 768], [768, 1024], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150);
      for (const r of ROUTES) { await p.evaluate(r => { location.hash = r; }, r); await p.waitForTimeout(200);
        for (const b of await misaligned(p)) bad.push(`${w}px #${r} ${b}`); }
    }
    assert.deepEqual(bad, []);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('tables stay lined up after switching tabs and re-sorting', async () => {
  const p = await openSite({ hash: 'season-2026', realFonts: true });
  try {
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.click('[data-sv="conf"]'); await p.waitForTimeout(200);
    assert.deepEqual(await misaligned(p), [], 'conference tab');
    await p.click('#stconf table th:nth-child(4)'); await p.waitForTimeout(200);
    assert.deepEqual(await misaligned(p), [], 'after sorting one table');
    await p.evaluate(() => { location.hash = 'draft-2025'; }); await p.waitForTimeout(200);
    await p.click('[data-dc="NFC"]'); await p.waitForTimeout(200);
    assert.deepEqual(await misaligned(p), [], 'draft conference switch');
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});
