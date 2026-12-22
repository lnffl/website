import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

/* Plays the rest of the season, and the start of the next, on throwaway copies (tools/rehearse.py), then opens every
   page of each. Skipped while the regular season is still going. */
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const run = promisify(execFile), STAGES = ['semis', 'upsets', 'newseason', 'draft', 'fixtures', 'week1'];
const tmp = mkdtempSync(path.join(tmpdir(), 'lnffl-reh-'));
const built = Promise.all(STAGES.map(s => run(process.env.PYTHON || 'python', ['-I', '-X', 'utf8', path.join(ROOT, 'tools/rehearse.py'), s, path.join(tmp, s)]).then(r => r.stdout.trim())));
const browser = chromium.launch();
test.after(async () => { await (await browser).close(); rmSync(tmp, { recursive: true, force: true }); });

async function open(stage) {
  const file = (await built)[STAGES.indexOf(stage)]; if (file === 'skip') return null;
  const p = await (await browser).newPage({ viewport: { width: 1280, height: 900 } });
  p.errs = []; let at = 'load'; p.on('pageerror', e => p.errs.push(`${at}: ${e.message}`));
  await p.route(/^https?:/, r => r.abort()); await p.goto(pathToFileURL(file).href); await p.waitForTimeout(300);
  p.go = async h => { at = h; await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(/sim|betting|live|larky/.test(h) ? 350 : 80); return p.$eval('#app', e => e.innerText); };
  return p;
}
const stage = (name, what, fn) => test(`${name}: ${what}`, async t => {
  const p = await open(name); if (!p) return t.skip('regular season still going');
  try { await fn(p); assert.deepEqual(p.errs, []); } finally { await p.close(); }
});

describe('rehearsal', { concurrency: 4 }, () => {
for (const s of STAGES) stage(s, 'every page opens, with no errors or broken text', async p => {
  const hs = await p.evaluate(() => { const Y = [CUR, CUR - 1], T = Object.keys(F).filter(f => F[f][CUR]).slice(0, 4);
    return [...new Set(['home', ...HUBS.flatMap(h => h.tabs.map(t => t[0])), ...Y.flatMap(y => ['season-' + y, 'draft-' + y, 'playoffs-brackets-' + y]), ...T.flatMap(f => ['team-' + f, ...Y.map(y => `team-${f}-${y}`)]), 'compare', 'trophies'])]; });
  for (const h of hs) { const m = (await p.go(h)).match(/.{0,50}(undefined|\bNaN\b|\bnull\b|Infinity|\[object).{0,40}/); assert.equal(m && m[0], null, h); }
});
stage('semis', 'only the two finalists are left, and nobody is told a win makes them 100%', async p => {
  assert.equal(await p.evaluate(() => SIM.teams.filter(f => BK.get().o[f].cf > 0).length), 2);
  const t = await p.go('live-preview'); assert.match(t, /Larkybowl chance:/); assert.doesNotMatch(t, /100% with a win/);
});
stage('upsets', 'the lower seeds take it: champion everywhere, books settled, simulator closed', async p => {
  const c = await p.evaluate(() => fname(CHAMPS.find(c => c.y === CUR).fid, CUR));
  assert.ok((await p.go('home')).includes(`Defending champion: ${c}`));
  assert.match(await p.go('betting-outright'), /settled/i);
  const s = await p.go('live-sim'); assert.ok(s.includes(`${c} won Larkybowl`)); assert.doesNotMatch(s, /simulations/);
  const pic = await p.go('live-picture'); assert.match(pic, /Larkybowl champion/); assert.match(pic, /Lost the Larkybowl/);
});
stage('newseason', 'MFL has opened next year but the draft is to come: the site stays on the finished season', async p => {
  assert.equal(await p.evaluate(() => CHAMPS.at(-1).y === CUR), true);
  const t = await p.go('live-picture'); assert.match(t, /ROOKIE DRAFT ORDER/i); assert.match(t, /Larkybowl champion/);
});
stage('draft', 'drafted, no fixtures: next season is shown as not started', async p => {
  assert.equal(await p.evaluate(() => CHAMPS.at(-1).y), await p.evaluate(() => CUR - 1));
  assert.match(await p.go('live-picture'), /hasn't kicked off yet/); assert.doesNotMatch(await p.go('live-sim'), /regular season is (over|finished)/);
  assert.doesNotMatch(await p.go('betting-outright'), /CHANCE/); assert.match(await p.go('live-preview'), /fixtures/);
  const d = await p.go(`draft-${await p.evaluate(() => CUR)}`); assert.match(d, /^1\t1\t1\t\S/m); assert.doesNotMatch(d, /draft redo/i);
  assert.doesNotMatch(await p.go(`season-${await p.evaluate(() => CUR)}`), /NFL\.com, which stopped/);
});
stage('fixtures', 'the preview and the odds open for week 1', async p => {
  assert.match(await p.go('live-preview'), /WEEK 1 PREVIEW/i); assert.match(await p.go('betting-week'), /WEEK 1/);
  assert.match(await p.go('home'), /hasn't kicked off yet/);
});
stage('week1', 'one week in, nobody is certain of anything', async p => {
  const r = await p.evaluate(() => ({ sd: SIM.sd, po: SIM.teams.map(f => BK.get().o[f].po) }));
  assert.ok(r.sd > 10, `spread ${r.sd}`); assert.ok(Math.max(...r.po) < 0.95); assert.ok(Math.min(...r.po) > 0.03);
});
});
