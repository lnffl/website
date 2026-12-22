/* Records new player-drop penalties from MFL into the Cap Penalties ledger (data/cap.json). Runs in "Update from MFL".
   Needs no MFL login and no database key: MFL's salary adjustments list is public, Supabase is read with the public key.
     1. adds any drop the commissioner decided on in Admin (rows in Supabase's cap table) that the file doesn't have
     2. reads MFL's salary adjustments: one already in the ledger is "waiting" to be cleared from MFL (the Admin page's
        Clear button does that); a new one is checked against MFL's own player status, from the pull that runs just
        before (data/pull: the player list and the injury report, which marks players RETIRED or Suspended), and run
        through tools/capsync.py. A retired or suspended player's drop is waived. A clean drop goes straight into the
        ledger; one capsync flags, or any drop when the status can't be read, goes to "pending" for the commissioner to
        Charge or Waive on the Admin page. Pending is worked out afresh each run.
   Spotrac blocks automated browsers, so it isn't used here (tools/spotrac.js is for checking by hand). The status is
   MFL's at the time of the check, normally within a day of the drop.
   If MFL can't be read, the file is left as it was. Usage: node tools/capcheck.mjs [data/cap.json] [data/pull] */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LEAGUE } from './pull.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];
export const capId = a => `m${a.timestamp}-${a.id}`;

/* capsync.py on some adjustments: {ok: [{doc id, ...}], flagged: [...], rows: {id: doc}} */
export function capsync(adj, spot) {
  const d = mkdtempSync(path.join(tmpdir(), 'cap-'));
  try {
    const src = path.join(d, 'adj.json'), out = path.join(d, 'out');
    writeFileSync(src, JSON.stringify({ salaryAdjustments: { salaryAdjustment: adj } }));
    const args = ['-I', '-X', 'utf8', path.join(ROOT, 'tools/capsync.py'), src, out];
    if (spot) { writeFileSync(path.join(d, 'spot.json'), JSON.stringify(spot)); args.push(path.join(d, 'spot.json')); }
    const res = JSON.parse(execFileSync(process.env.PYTHON || 'python', args, { encoding: 'utf8' }));
    res.rows = Object.fromEntries(JSON.parse(readFileSync(path.join(out, 'import.json'), 'utf8')).rows.map(r => [r.id, r.doc]));
    return res;
  } finally { rmSync(d, { recursive: true, force: true }); }
}

/* capsync's status list (Spotrac's format) for the new drops whose player MFL lists as RETIRED or Suspended.
   players: {id: [name "Last, First", pos, team]}; inj: {id: [status, details]} */
export function mflStatus(fresh, players, inj) {
  const out = [];
  for (const a of fresh) {
    const m = String(a.description || '').match(/^Dropped (.+?) ([A-Z]{2,3}) ([A-Za-z]{1,4}) \(/);
    if (!m) continue;
    const hits = Object.entries(players).filter(([, p]) => p[0] === m[1] && p[1] === m[3]);
    const pick = hits.length > 1 ? hits.filter(([, p]) => p[2] === m[2]) : hits;
    if (pick.length !== 1) continue;
    const st = (inj[pick[0][0]] || [])[0];
    if (st !== 'RETIRED' && st !== 'Suspended') continue;
    const [last, first] = m[1].split(', ');
    const date = new Date((+a.timestamp - 5 * 3600) * 1000).toISOString().slice(0, 10);
    out.push({ date, type: st === 'RETIRED' ? 'Retirement' : 'Suspension', name: `${first} ${last}`, pos: m[3], games: st === 'RETIRED' ? null : 'indef',
               note: `${st === 'RETIRED' ? 'Retired' : 'Suspended'} on MFL when the drop was recorded` });
  }
  return out;
}

/* the new ledger file from the old one, Admin's decisions, MFL's adjustments and the player status list (spot, in
   Spotrac's format; null if it couldn't be read) */
export function update({ ledger, decided = [], adj, spot, spotErr = null, now = Math.floor(Date.now() / 1000) }) {
  const rows = [...(ledger.rows || [])], have = new Set(rows.map(r => r.id));
  for (const r of decided) if (r?.id && r.doc && !have.has(r.id)) { rows.push({ id: r.id, ...r.doc }); have.add(r.id); }
  const fresh = adj.filter(a => !have.has(capId(a)));
  const pending = [];
  if (fresh.length) {
    const parsed = capsync(fresh, null).rows;          // every readable drop, so Admin can Charge one it holds
    const res = spot ? capsync(fresh, spot) : { ok: [], flagged: [], rows: {} };
    for (const id of Object.keys(res.rows)) { rows.push({ id, ...res.rows[id] }); have.add(id); }
    for (const a of fresh) {
      const id = capId(a);
      if (have.has(id)) continue;
      const f = res.flagged.find(x => String(x.mflId) === String(a.id));
      pending.push({ id, mflId: String(a.id), fid: a.franchise_id, ts: +a.timestamp, amount: +a.amount, desc: a.description || '',
                     why: f ? f.why : `MFL's player status couldn't be checked${spotErr ? ` (${spotErr})` : ''}`, doc: parsed[id] || null });
    }
  }
  const waiting = adj.map(capId).filter(id => have.has(id));
  rows.sort((a, b) => (a.ts || 0) - (b.ts || 0) || String(a.id).localeCompare(String(b.id)));
  return { checked: now, rows, waiting, pending, status: fresh.length ? (spot ? 'ok' : spotErr || 'not read') : null };
}

async function decided() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  const r = await fetch(`${url}/rest/v1/cap?select=id,doc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`Supabase cap ${r.status}`);
  return r.json();
}

async function main() {
  const file = process.argv[2] || path.join(ROOT, 'data/cap.json'), pull = process.argv[3] || path.join(ROOT, 'data/pull');
  const ledger = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { rows: [] };
  const { year } = JSON.parse(readFileSync(path.join(pull, 'lnffl.json'), 'utf8'));   // the season the pull before this used
  const r = await fetch(`https://api.myfantasyleague.com/${year}/export?TYPE=salaryAdjustments&L=${LEAGUE}&JSON=1`, { headers: { 'User-Agent': 'lnffl-site' } });
  if (!r.ok) throw new Error(`MFL salary adjustments ${r.status}`);
  const adj = arr((await r.json()).salaryAdjustments?.salaryAdjustment);
  let dec = []; try { dec = await decided(); } catch (e) { console.log('Admin decisions not read:', e.message); }
  const have = new Set([...(ledger.rows || []).map(x => x.id), ...dec.map(x => x.id)]);
  let spot = null, spotErr = null;
  const fresh = adj.filter(a => !have.has(capId(a)));
  if (fresh.length) {
    try {
      const players = JSON.parse(readFileSync(path.join(pull, 'lnffl.json'), 'utf8')).players;
      const inj = JSON.parse(readFileSync(path.join(pull, 'lnffl_injuries.json'), 'utf8')).live.p;
      if (!players || !inj) throw new Error('no player list or injury report in the pull');
      spot = mflStatus(fresh, players, inj);
    } catch (e) { spotErr = String(e.message || e).slice(0, 120); }
  }
  const out = update({ ledger, decided: dec, adj, spot, spotErr });
  writeFileSync(file, JSON.stringify({ ...out, year }, null, 1) + '\n');
  console.log(JSON.stringify({ rows: out.rows.length, added: out.rows.length - (ledger.rows || []).length, waiting: out.waiting, pending: out.pending.map(p => `${p.id}: ${p.why}`), status: out.status }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch(e => { console.log('cap check skipped:', e.message); });
