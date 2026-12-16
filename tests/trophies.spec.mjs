import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

const RED = 'rgb(213, 10, 10)', BLUE = 'rgb(1, 51, 105)', WHITE = 'rgb(255, 255, 255)';
/* NFL masterbrand palette (designplaybook.nfl.com/color): Impact Blue, Legacy Red */
const IMPACT_BLUE = 'rgb(0, 116, 238)', LEGACY_RED = 'rgb(65, 0, 0)';

for (const scheme of ['light', 'dark']) test(`trophy room colours and icons by conference (${scheme})`, async () => {
  const p = await openSite({ hash: 'trophies' });
  try {
    await p.emulateMedia({ colorScheme: scheme }); await p.waitForTimeout(100);
    const r = await p.evaluate(() => {
      const fidOf = a => a.closest('.cabcard').querySelector('h3 a').getAttribute('href').slice(6);
      const yearOf = a => +a.getAttribute('href').slice(8);
      const look = a => { const cs = getComputedStyle(a); return { bg: cs.backgroundColor, img: cs.backgroundImage, fg: getComputedStyle(a.querySelector('.ty')).color,
        icon: a.querySelector('svg')?.getAttribute('class') || null, conf: confOf(fidOf(a), yearOf(a)) }; };
      return { title: [...document.querySelectorAll('.trophy.title')].map(look), conf: [...document.querySelectorAll('.trophy.conf')].map(look),
        div: [...document.querySelectorAll('.trophy.div')].map(look), rs: [...document.querySelectorAll('.trophy.rs')].map(look) };
    });
    assert.ok(r.title.length >= 16 && r.conf.length && r.div.length);
    /* Larkybowls: silver, with the Lombardi-shaped icon */
    assert.deepEqual([...new Set(r.title.map(t => t.icon))], ['lombardi']);
    assert.ok(r.title.every(t => /gradient/.test(t.img)), 'silver gradient');
    /* conference titles: AFC red, NFC blue, white text, the cup icon */
    for (const t of r.conf) assert.deepEqual([t.bg, t.fg, t.icon], [t.conf === 'AFC' ? RED : BLUE, WHITE, 'cup'], JSON.stringify(t));
    /* division titles look like conference titles: AFC red, NFC blue, white text; years before conferences (2011–2013) in Impact Blue */
    for (const t of r.div) assert.deepEqual([t.bg, t.fg, t.icon], [t.conf === 'AFC' ? RED : t.conf === 'NFC' ? BLUE : IMPACT_BLUE, WHITE, 'cup'], JSON.stringify(t));
    /* regular season titles: Legacy Red, white text, the cup icon */
    assert.ok(r.rs.length);
    for (const t of r.rs) assert.deepEqual([t.bg, t.fg, t.icon], [LEGACY_RED, WHITE, 'cup'], JSON.stringify(t));
    assert.ok(r.div.some(t => !t.conf), 'a division title from before conferences is on the page');
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('trophy banners are all one width, and division names drop the old "Larkyderry" prefix', async () => {
  const p = await openSite({ hash: 'trophies' });
  try {
    const r = await p.evaluate(() => ({ widths: [...new Set([...document.querySelectorAll('.trophy')].map(t => Math.round(t.getBoundingClientRect().width)))],
      larky: [...document.querySelectorAll('.trophy.div .tn')].filter(e => /Larkyderry/.test(e.textContent)).length,
      tall: [...new Set([...document.querySelectorAll('.trophy')].map(t => Math.round(t.getBoundingClientRect().height)))] }));
    assert.equal(r.larky, 0);
    assert.equal(r.widths.length, 1, `widths ${r.widths}`);
    assert.equal(r.tall.length, 1, `heights ${r.tall}`);
  } finally { await p.close2(); }
});
