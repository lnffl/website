import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

/* pages whose tables used to need sideways scrolling on HD and laptop screens */
const ROUTES = ['home', 'doubleheaders', 'h2h', 'coaches', 'teams', 'rb-playoffs', 'afc-nfc', 'live-picture', 'larkybowl-stats', 'milestones', 'insights-luck', 'odds'];

test('no table scrolls sideways on full HD or laptop screens', async () => {
  const p = await openSite({ hash: 'home' });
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
  const p = await openSite({ hash: 'home' });
  try {
    await p.setViewportSize({ width: 360, height: 780 });
    const wide = [];
    for (const r of ROUTES) { await p.evaluate(r => { location.hash = r; }, r); await p.waitForTimeout(100);
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(r); }
    assert.deepEqual(wide, []);
  } finally { await p.close2(); }
});
