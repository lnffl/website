import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* pages whose tables used to need sideways scrolling on HD and laptop screens */
const ROUTES = ['home', 'doubleheaders', 'h2h', 'coaches', 'teams', 'rb-playoffs', 'afc-nfc', 'live-picture', 'larkybowl-stats', 'milestones', 'insights-luck', 'odds'];

test('no table scrolls sideways on full HD or laptop screens', async () => {
  const p = await openSite({ hash: 'home', realFonts: true });
  try {
    const found = [];
    for (const [w, h] of [[1920, 1080], [1366, 768]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const r of ROUTES) {
        await p.evaluate(r => { location.hash = r; }, r); await p.waitForTimeout(100);
        const over = await p.$$eval('#app .tw', ts => ts.filter(t => t.offsetParent && t.scrollWidth > t.clientWidth + 1)
          .map(t => `${t.closest('section')?.querySelector('h2')?.textContent || 'table'} +${t.scrollWidth - t.clientWidth}px`));
        for (const o of over) found.push(`${w}px #${r}: ${o}`);
      }
    }
    assert.deepEqual(found, []);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('no page as a whole scrolls sideways on a phone', async () => {
  const p = await openSite({ hash: 'home', realFonts: true });
  try {
    await p.setViewportSize({ width: 360, height: 780 });
    const wide = [];
    for (const r of ROUTES) { await p.evaluate(r => { location.hash = r; }, r); await p.waitForTimeout(100);
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(r); }
    assert.deepEqual(wide, []);
  } finally { await p.close2(); }
});

/* on a phone, a table too wide for the screen keeps its name column in view while it is swiped sideways;
   when it starts with a short number column (Year, Seed, Rk) the name beside it stays too */
test('phone tables keep the name column pinned while swiping sideways', async () => {
  const p = await openSite({ hash: 'home', realFonts: true });
  try {
    await p.setViewportSize({ width: 390, height: 844 });
    const bad = [];
    for (const r of ['teams', 'coaches', 'larkybowls', 'insights-players', 'odds']) {
      await p.evaluate(r => { location.hash = r; }, r); await p.waitForTimeout(150);
      const res = await p.$$eval('#app .tw', ts => ts.filter(t => t.offsetParent && t.scrollWidth > t.clientWidth + 1 && !t.querySelector('table.stk')).map(t => {
        t.scrollLeft = t.scrollWidth; t.scrollIntoView();
        const left = t.getBoundingClientRect().left + t.clientLeft, row = t.querySelector('tbody tr'), [a, b] = row.children;
        const pin2 = !a.classList.contains('l') && b?.classList.contains('l') && t.querySelector('th')?.classList.contains('l') === false;
        const opaque = c => getComputedStyle(c).backgroundColor !== 'rgba(0, 0, 0, 0)';
        return { h: t.closest('section')?.querySelector('h2')?.textContent || 'table', first: Math.round(a.getBoundingClientRect().left - left), opaque: opaque(a),
          second: pin2 ? Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().right) : 0, opaque2: !pin2 || opaque(b),
          /* the heading over each pinned column is the cell actually drawn there, not one sliding past */
          heads: [...t.querySelector('thead tr').children].slice(0, pin2 ? 2 : 1).every(th => { const r = th.getBoundingClientRect();
            return document.elementFromPoint(r.left + 3, r.top + r.height / 2)?.closest('th') === th; }) };
      }));
      for (const x of res) if (Math.abs(x.first) > 1 || Math.abs(x.second) > 1 || !x.opaque || !x.opaque2 || !x.heads) bad.push(`#${r} ${x.h}: ${JSON.stringify(x)}`);
      await p.$$eval('#app .tw', ts => ts.forEach(t => { t.scrollLeft = 0; }));
    }
    assert.deepEqual(bad, []);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});
