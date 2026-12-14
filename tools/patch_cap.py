"""Add the Cap Penalties page (#cap) to the site. Rows live in the artifact database:
cap/<docId> = {fid, team, player, pos, nfl, salary, years, amount, ts, row, src, mflId}
capmeta/status = {checked: <unix>, added: n, note}
Run once from the kit root after tools/patch_menu.py:  python3 -I tools/patch_cap.py  (no-op if already applied)"""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
t = open('template.html').read()
if 'function viewCap(' in t:
    print('cap page already added'); raise SystemExit

# menu: last item in the Franchises dropdown, and #cap highlights that group
a = '<a href="#afc-nfc"><b>AFC v NFC</b><small>The conference rivalry</small></a>'
assert a in t
t = t.replace(a, a + '<a href="#cap"><b>Cap Penalties</b><small>Next season\'s cap hits from dropped contracts</small></a>')
a = ": /^(teams?|team-|coach|compare|h2h|afc-nfc)/.test(h) ? 'teams'"
assert a in t
t = t.replace(a, ": /^(teams?|team-|coach|compare|h2h|afc-nfc|cap)/.test(h) ? 'teams'")

# route
a = "  else if (h==='trophies') html=viewTrophies();"
assert a in t
t = t.replace(a, "  else if (h==='cap') { html=viewCap(); after=capAfter; }\n" + a)

js = r'''
/* ================= CAP PENALTIES ================= */
/* Dropping a contracted player costs 25% of his salary for each year left on the deal, charged to next season's cap.
   The ledger lives in the artifact database (collection "cap"); a daily job copies new drops in from MFL's salary adjustments. */
const CAP_BASE = 3012, CAP_NEXT = CUR + 1;
const CAP = { db: null, rows: [], meta: null, ready: false, err: null, started: false, fid: '' };
const capMoney = v => (Math.round(Number(v || 0) * 100) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const capDate = ts => ts ? new Date(ts * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
function capRerender() { if (location.hash === '#cap') { const y = scrollY; route(); scrollTo(0, y); } }
async function capInit() {
  if (CAP.started) return; CAP.started = true;
  try {
    const use = window.claude?.use; if (!use) throw 0; const db = await use('db'); if (!db) throw 0; CAP.db = db;
    db.collection('cap').onSnapshot(s => { CAP.rows = s.docs.map(d => ({ id: d.id, ...(d.data() || {}) })); CAP.ready = true; capRerender(); },
      e => { CAP.err = e?.message || 'unavailable'; capRerender(); });
    db.doc('capmeta/status').onSnapshot(d => { CAP.meta = d.data() || null; if (CAP.ready) capRerender(); }, () => {});
  } catch { CAP.err = 'off'; capRerender(); }
}
function viewCap() {
  capInit();
  const head = `<div><h1>Cap Penalties</h1><p class="sub">Dropping a player under contract costs a quarter of his salary for every year left on the deal, charged against the ${CAP_NEXT} cap. Drops are copied in from MFL every day.</p></div>`;
  if (!CAP.ready) return head + `<section><p class="note">${CAP.err ? 'The penalty ledger can’t be loaded here. Open the site in Claude while signed in to see it.' : 'Loading the penalty ledger…'}</p></section>`;
  const cur = Object.keys(F).filter(f => F[f][CUR]);
  const rows = CAP.rows.map(r => ({ ...r, salary: Number(r.salary) || 0, years: Number(r.years) || 0, amount: Number(r.amount) || 0 }));
  const by = {}; for (const f of cur) by[f] = { fid: f, n: 0, pen: 0, big: null };
  for (const r of rows) { const o = by[r.fid]; if (!o) continue; o.n++; o.pen += r.amount; if (!o.big || r.amount > o.big.amount) o.big = r; }
  const sum = Object.values(by);
  const total = sum.reduce((s, o) => s + o.pen, 0);
  const last = CAP.meta?.checked ? `MFL last checked ${new Date(CAP.meta.checked * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '';
  const counts = {}; for (const r of rows) { const k = String(r.player || ''); counts[k] = (counts[k] || 0) + 1; }
  const multi = Object.entries(counts).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const shown = CAP.fid ? rows.filter(r => r.fid === CAP.fid) : rows;
  const opts = `<option value="">All franchises</option>` + cur.slice().sort((a, b) => fname(a, CUR).localeCompare(fname(b, CUR))).map(f => `<option value="${f}" ${CAP.fid === f ? 'selected' : ''}>${esc(fname(f, CUR))}</option>`).join('');
  return head + `<section><div class="meta"><span><b>${rows.length}</b> drops</span><span><b>${capMoney(total)}</b> in ${CAP_NEXT} penalties</span>${last ? `<span class="note">${esc(last)}</span>` : ''}</div></section>
  <section><h2>${CAP_NEXT} Cap Hits by Franchise</h2><p class="note">Cap space assumes the cap stays at ${CAP_BASE.toLocaleString('en-GB')}, the ${CUR} figure.</p>${table([
    { h: 'Franchise', l: 1, v: o => fname(o.fid, CUR), f: o => flink(o.fid, CUR) },
    { h: 'Drops', v: o => o.n },
    { h: `${CAP_NEXT} penalty`, v: o => o.pen, f: o => capMoney(o.pen) },
    { h: 'Cap space', v: o => CAP_BASE - o.pen, f: o => capMoney(CAP_BASE - o.pen), tip: `${CAP_BASE} less the penalties` },
    { h: 'Biggest hit', l: 1, v: o => o.big ? o.big.amount : 0, f: o => o.big ? `${esc(o.big.player)} <span class="note">${capMoney(o.big.amount)}</span>` : '' }
  ], sum, { sort: 2 })}</section>
  <section><h2>Every Drop</h2><div class="ctrl"><label for="capf" class="note">Show</label><select id="capf">${opts}</select><span class="note">${shown.length} drop${shown.length === 1 ? '' : 's'}, ${capMoney(shown.reduce((s, r) => s + r.amount, 0))} in penalties</span></div>${table([
    { h: 'Dropped', l: 1, v: r => r.ts || 0, sv: r => r.ts ? 1e10 + r.ts : (r.row || 0), f: r => r.ts ? esc(capDate(r.ts)) : '<span class="note">from spreadsheet</span>' },
    { h: 'Franchise', l: 1, v: r => r.fid ? fname(r.fid, CUR) : (r.team || ''), f: r => r.fid && F[r.fid] ? flink(r.fid, CUR) : esc(r.team || '') },
    { h: 'Player', l: 1, v: r => r.player || '', f: r => `${esc(r.player || '')}${r.pos ? ` <span class="note">${esc(r.pos)}${r.nfl ? ' ' + esc(r.nfl) : ''}</span>` : ''}` },
    { h: 'Salary', v: r => r.salary, f: r => capMoney(r.salary) },
    { h: 'Years left', v: r => r.years },
    { h: 'Penalty', v: r => r.amount, f: r => capMoney(r.amount) + (r.note ? ` <span class="note">${esc(r.note)}</span>` : '') }
  ], shown, { sort: 0 })}</section>
  ${multi.length ? `<section><h2>Dropped More Than Once</h2><p class="note">${multi.map(([p, n]) => `${esc(p)} (${n})`).join(', ')}</p></section>` : ''}`;
}
function capAfter() {
  const s = document.getElementById('capf'); if (s) s.addEventListener('change', () => { CAP.fid = s.value; capRerender(); });
}
'''
a = "/* ---------- router ---------- */"
assert a in t
t = t.replace(a, js + a)
open('template.html', 'w').write(t)
print('cap page added')
