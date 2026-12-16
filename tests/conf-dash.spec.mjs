import test from 'node:test';
import assert from 'node:assert/strict';
import { openSite } from './helpers/site.mjs';

const dash = p => p.$$eval('#app h2', hs => hs.map(h => [h.textContent.trim(), getComputedStyle(h, '::before').backgroundColor]));
const AFC_RED = 'rgb(213, 10, 10)';

test('heading dashes: AFC headings in the AFC red, NFC headings in NFC blue, others unchanged', async () => {
  const p = await openSite({ hash: 'live-picture' });
  try {
    for (const [scheme, blue] of [['light', 'rgb(1, 51, 105)'], ['dark', 'rgb(0, 116, 238)']]) {
      await p.emulateMedia({ colorScheme: scheme });
      const d = await dash(p);
      const afc = d.filter(([t]) => /^AFC /.test(t)), nfc = d.filter(([t]) => /^NFC /.test(t)), other = d.filter(([t]) => !/\b(AFC|NFC)\b/.test(t));
      assert.ok(afc.length && nfc.length && other.length, JSON.stringify(d));
      for (const [t, c] of afc) assert.equal(c, AFC_RED, `${scheme} ${t}`);
      for (const [t, c] of nfc) assert.equal(c, blue, `${scheme} ${t}`);
      for (const [t, c] of other) assert.equal(c, AFC_RED, `${scheme} ${t}`);
    }
    await p.evaluate(() => { location.hash = '#afc-nfc'; });
    await p.waitForFunction(() => [...document.querySelectorAll('#app h2')].some(h => /\bAFC\b/.test(h.textContent) && /\bNFC\b/.test(h.textContent)));
    const both = (await dash(p)).filter(([t]) => /\bAFC\b/.test(t) && /\bNFC\b/.test(t));
    assert.ok(both.length);
    for (const [t, c] of both) assert.equal(c, AFC_RED, `${t}: a heading naming both conferences keeps the usual dash`);
    assert.deepEqual(p.errors, []);
  } finally { await p.close2(); }
});
