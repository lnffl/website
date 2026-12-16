/* Builds lnffl.html once with test Supabase settings and opens it in Playwright with the Supabase CDN and API stubbed,
   so the page's online features can be tested without a network or a real project. */
import { execFileSync } from 'node:child_process';
import { readFileSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)), '..');
export const SB_URL = 'https://test.supabase.co';
const UMD = readFileSync(path.join(path.dirname(require.resolve('@supabase/supabase-js/package.json')), 'dist/umd/supabase.js'));

let built = null;
export function buildSite() {
  if (built) return built;
  const py = process.env.PYTHON || 'python';
  for (const s of ['build.py', 'yahoo.py']) execFileSync(py, ['-I', '-X', 'utf8', s], { cwd: ROOT, stdio: 'ignore' });
  execFileSync(py, ['-I', '-X', 'utf8', 'assemble.py'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, SUPABASE_URL: SB_URL, SUPABASE_ANON_KEY: 'anon-test-key', LNFFL_SKIP_ODDS: '1' } });
  built = path.join(ROOT, 'tests', '.site-test.html');
  copyFileSync(path.join(ROOT, 'lnffl.html'), built);
  return built;
}

/* a signed-in session in supabase-js's storage format */
export function session(email, id = '00000000-0000-0000-0000-0000000000b1') {
  const now = Math.floor(Date.now() / 1000);
  return { access_token: 'h.' + Buffer.from(JSON.stringify({ sub: id, email, exp: now + 3600, role: 'authenticated' })).toString('base64url') + '.s',
    token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'r',
    user: { id, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
}

/* the site's own web fonts, from the @fontsource packages, so layout tests measure what visitors see on any computer
   (blocked fonts fall back to whatever the machine has: Segoe UI on Windows, a much wider font on GitHub's Linux) */
const FONTS = [['Barlow', 'barlow', [400, 500, 600, 700]], ['Saira Condensed', 'saira-condensed', [500, 600, 700, 800]]];
const fontFile = (pkg, w) => path.join(path.dirname(require.resolve(`@fontsource/${pkg}/package.json`)), 'files', `${pkg}-latin-${w}-normal.woff2`);
const FONT_CSS = FONTS.flatMap(([fam, pkg, ws]) => ws.map(w =>
  `@font-face{font-family:'${fam}';font-style:normal;font-weight:${w};font-display:block;src:url(https://fonts.gstatic.com/t/${pkg}/${w}.woff2) format('woff2')}`)).join('\n');

/* api(route, request) -> {status, json} | undefined. Records every Supabase request in page.sbCalls.
   realFonts: serve the site's fonts instead of blocking them (for tests that measure widths). */
export async function openSite({ hash = 'home', signedIn = null, api = () => undefined, realFonts = false } = {}) {
  const file = buildSite();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5000); page.errors = []; page.sbCalls = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|net::/.test(m.text())) page.errors.push(m.text()); });
  await page.route(/^https:\/\/fonts\./, r => {
    if (!realFonts) return r.abort();
    const u = new URL(r.request().url());
    if (u.host === 'fonts.googleapis.com') return r.fulfill({ status: 200, contentType: 'text/css', body: FONT_CSS });
    const m = u.pathname.match(/^\/t\/([\w-]+)\/(\d+)\.woff2$/);
    return m ? r.fulfill({ status: 200, contentType: 'font/woff2', body: readFileSync(fontFile(m[1], m[2])) }) : r.abort();
  });
  await page.route(/^https:\/\/cdn\.jsdelivr\.net\//, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: UMD }));
  await page.route(SB_URL + '/**', async r => {
    const req = r.request(); const u = new URL(req.url());
    let body = null; try { body = req.postDataJSON(); } catch {}
    const call = { method: req.method(), path: u.pathname, query: Object.fromEntries(u.searchParams), body, headers: req.headers() };
    page.sbCalls.push(call);
    const res = api(call) ?? { status: 200, json: [] };
    await r.fulfill({ status: res.status || 200, contentType: 'application/json', body: JSON.stringify(res.json ?? []) });
  });
  if (signedIn) await page.addInitScript(s => localStorage.setItem('sb-test-auth-token', s), JSON.stringify(signedIn));
  await page.goto(pathToFileURL(file).href + '#' + hash);
  await page.waitForTimeout(600);
  if (realFonts) await page.evaluate(() => document.fonts.ready);
  page.close2 = () => browser.close();
  return page;
}
