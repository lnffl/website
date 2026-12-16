import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

const visible = (p, sel) => p.$$eval(sel, es => es.filter(e => e.offsetParent).map(e => e.textContent.trim()));

test('season standings have By division, By conference and League tabs; conference tables hold only their teams', async () => {
  const p = await openSite({ hash: 'season-2025' });
  try {
    assert.deepEqual(await p.$$eval('[data-sv]', bs => bs.map(b => b.textContent)), ['By division', 'By conference', 'League']);
    await p.click('[data-sv="conf"]');
    const r = await p.evaluate(() => [...document.querySelectorAll('#stconf h3')].map(h => {
      const fids = [...h.nextElementSibling.querySelectorAll('tbody tr td:first-child a[href^="#team-"]')].map(a => a.getAttribute('href').slice(6).split('-')[0]);
      return [h.textContent, fids.length, fids.every(f => confOf(f, 2025) === h.textContent)]; }));
    assert.deepEqual(r, [['AFC', 16, true], ['NFC', 16, true]]);
    assert.equal(await p.$eval('#stdiv', e => e.hidden), true);
    assert.equal(await p.$eval('#stlg', e => e.hidden), true);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('2009 had no divisions or conferences, so its standings show just the league table', async () => {
  const p = await openSite({ hash: 'season-2009' });
  try {
    assert.deepEqual(await p.$$eval('[data-sv]', bs => bs.map(b => b.textContent)), []);
    assert.equal(await p.$eval('#stlg', e => e.hidden), false);
  } finally { await p.close2(); }
});

test('draft and auction split by conference, with each conference draft numbered from 1', async () => {
  const p = await openSite({ hash: 'draft-2025' });
  try {
    assert.deepEqual(await p.$$eval('[data-dc]', bs => bs.map(b => b.textContent)), ['AFC', 'NFC']);
    for (const c of ['AFC', 'NFC']) {
      await p.click(`[data-dc="${c}"]`);
      const r = await p.evaluate(c => {
        const secs = [...document.querySelectorAll('#app section')].filter(s => s.offsetParent);
        const fids = s => [...s.querySelectorAll('tbody a[href^="#team-"]')].filter(a => a.offsetParent).map(a => a.getAttribute('href').slice(6).split('-')[0]);
        const draft = secs.find(s => s.querySelector('h2')?.textContent === 'Draft'), auc = secs.find(s => s.querySelector('h2')?.textContent === 'Auction');
        const ov = [...draft.querySelectorAll('tbody tr')].filter(t => t.offsetParent).map(t => +t.children[2].textContent);
        return { draft: fids(draft).length, auc: fids(auc).length, mine: [...fids(draft), ...fids(auc)].every(f => confOf(f, 2025) === c), ov: [Math.min(...ov), Math.max(...ov)] };
      }, c);
      assert.equal(r.draft, 32, `${c} draft picks`); assert.ok(r.auc > 20, `${c} auction rows ${r.auc}`);
      assert.equal(r.mine, true, `${c} shows only its own teams`); assert.deepEqual(r.ov, [1, 32]);
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('the shared 2016 draft keeps its league-wide overall numbers in each conference tab', async () => {
  const p = await openSite({ hash: 'draft-2016' });
  try {
    const ov = await p.evaluate(() => [...document.querySelectorAll('#app section')].filter(s => s.offsetParent && s.querySelector('h2')?.textContent === 'Draft')
      .flatMap(s => [...s.querySelectorAll('tbody tr')].filter(t => t.offsetParent).map(t => +t.children[2].textContent)));
    assert.ok(ov.length > 10 && ov.length < 48, `AFC picks: ${ov.length}`); assert.ok(Math.max(...ov) > ov.length, `overall keeps league numbering: ${Math.max(...ov)}`);
  } finally { await p.close2(); }
});

test('the draft redo is re-run within each conference draft and follows the AFC / NFC switch', async () => {
  const p = await openSite({ hash: 'draft-2025' });
  try {
    for (const c of ['AFC', 'NFC']) {
      await p.click(`[data-dc="${c}"]`);
      const r = await p.evaluate(c => {
        const sec = [...document.querySelectorAll('#app section')].find(s => s.querySelector('h2')?.textContent === 'Draft Redo');
        const tabs = [...sec.querySelectorAll('table')].filter(t => t.offsetParent);
        const col = (t, i) => [...t.querySelectorAll('tbody tr')].map(tr => tr.children[i].textContent.trim());
        const fids = [...tabs[0].querySelectorAll('tbody a[href^="#team-"]')].map(a => a.getAttribute('href').slice(6).split('-')[0]);
        const nums = a => a.map(Number).sort((x, z) => x - z).join();
        return { tables: tabs.length, teams: fids.length, mine: fids.every(f => confOf(f, 2025) === c),
          redo: nums(col(tabs[0], 0)) === nums(Array.from({ length: 32 }, (_, i) => i + 1)), went: Math.max(...col(tabs[0], 3).map(Number)),
          picks: nums(col(tabs[1], 0)) === nums(Array.from({ length: 32 }, (_, i) => i + 1)), redo2: Math.max(...col(tabs[1], 4).map(Number)) };
      }, c);
      assert.deepEqual(r, { tables: 2, teams: 32, mine: true, redo: true, went: 32, picks: true, redo2: 32 }, c);
    }
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('the front page shows this season\'s standings by division, ordered by the league\'s own tiebreakers', async () => {
  const p = await openSite({ hash: 'home' });
  try {
    const r = await p.evaluate(() => {
      const sec = [...document.querySelectorAll('#app section')].find(s => s.querySelector('h2')?.textContent === `${CUR} Standings`);
      const blocks = [...sec.querySelectorAll('h3.divh')].map(h => [h.textContent, [...h.nextElementSibling.querySelectorAll('tbody a[href^="#team-"]')].map(a => a.getAttribute('href').slice(6).split('-')[0])]);
      return { blocks, want: Object.keys(PIC.divOrder).length, wrong: blocks.filter(([d, f]) => f.join() !== (PIC.divOrder[d] || []).join()).map(([d]) => d) };
    });
    assert.equal(r.blocks.length, r.want);
    assert.equal(r.blocks.flatMap(b => b[1]).length, 32);
    assert.deepEqual(r.wrong, []);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});

test('the current season page orders its divisions by the league\'s tiebreakers, and says so', async () => {
  const p = await openSite({ hash: 'season-2026' });
  try {
    const r = await p.evaluate(() => {
      const blocks = [...document.querySelectorAll('#stdiv h3.divh')].map(h => [h.textContent, [...h.nextElementSibling.querySelectorAll('tbody a[href^="#team-"]')].map(a => a.getAttribute('href').slice(6).split('-')[0])]);
      return { n: blocks.length, wrong: blocks.filter(([d, f]) => f.join() !== (PIC.divOrder[d] || []).join()).map(([d]) => d), note: document.querySelector('#stdiv p.note').textContent };
    });
    assert.equal(r.n, 8); assert.deepEqual(r.wrong, []);
    assert.match(r.note, /league's tiebreakers/); assert.doesNotMatch(r.note, /MFL broke them/);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});
