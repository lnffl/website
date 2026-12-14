/* Saves this week's Odds prices into data/odds_history.json, so next week's page can show "was" prices.
   Run by assemble.py after it writes lnffl.html: node tools/odds_snapshot.js <path to lnffl.html> <path to odds_history.json> */
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [html, out] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage();
  await p.route(/^https?:\/\//, r => r.abort());
  await p.goto('file://' + require('path').resolve(html)); await p.waitForFunction(() => typeof BK !== 'undefined', null, { timeout: 30000 });
  const snap = await p.evaluate(() => ({ y: CUR, w: LASTW, done: !!DB.seasons[CUR]?.complete, pulled: (DB.watch || {}).pulled || null, prices: BK.prices() }));
  await b.close();
  const H = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
  if (!snap.done) { (H[snap.y] ||= {})[snap.w] = { pulled: snap.pulled, ...snap.prices }; fs.writeFileSync(out, JSON.stringify(H)); }
  console.log(`odds snapshot: ${snap.y} after week ${snap.w}${snap.done ? ' (season over, not saved)' : ''}`);
})().catch(e => { console.error('odds snapshot skipped:', e.message); process.exit(0); });
