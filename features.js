/* ================= SHARED FOR NEW PAGES ================= */
const LASTW = Math.max(0, ...G.filter(g => g.y === CUR).map(g => g.w));
const LASTREG = DB.seasons[CUR]?.settings?.lastReg || 13;
const SCHED = (DB.schedule || []).filter(s => s[0] === CUR).map(([y, w, a, b]) => ({ y, w, a, b }));
const posLabel = p => p === 'PK' ? 'K' : p === 'Def' ? 'DEF' : (p || '');
const pctS = (p, d = 0) => p >= 0.9995 ? '100%' : p > 0 && p < 0.0005 ? '<0.1%' : (p * 100).toFixed(d) + '%';
const recOf = r => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;
function tabLinks(base, tabs, cur) { return `<div class="tabs" role="group">${tabs.map(([k, n]) => `<a class="tablink ${k === cur ? 'on' : ''}" href="#${base}-${k}">${n}</a>`).join('')}</div>`; }
function copyText(text, btn) {
  const done = ok => { if (btn) { const t = btn.textContent; btn.textContent = ok ? 'Copied' : 'Select the text and copy'; setTimeout(() => btn.textContent = t, 1800); } };
  const fallback = () => { const ta = document.getElementById('recaptext'); if (ta) { ta.focus(); ta.select(); try { done(document.execCommand('copy')); } catch { done(false); } } else done(false); };
  try { navigator.clipboard.writeText(text).then(() => done(true), fallback); } catch { fallback(); }
}

/* ================= LIVE: PLAYOFF SIMULATOR ================= */
/* once the regular season is over, the playoff field is the Playoff Picture's final seeds (league tiebreakers, not MFL's bracket) */
const FSEEDS = () => SCHED.length || typeof PIC === 'undefined' ? null : { AFC: PIC.out.AFC.order.slice(0, 7), NFC: PIC.out.NFC.order.slice(0, 7) };
/* playoff results already in: locked in when the same two teams met in MFL's bracket */
const MFLWON = (() => { const o = {}; for (const b of DB.seasons[CUR]?.brackets || []) for (const r of b.rounds) for (const g of r.games) if (g.h && g.a && (g.h.win || g.a.win)) o[[g.h.f, g.a.f].sort().join('|')] = g.h.win ? g.h.f : g.a.f; return o; })();
const SIM = (() => {
  const teams = Object.keys(F).filter(fid => F[fid][CUR]);
  const scores = {}; for (const g of G) if (g.y === CUR && g.t === 'R') for (const fid of [g.a, g.b]) (scores[fid] ||= []).push(side(g, fid).pf);
  const all = Object.values(scores).flat(); const mu = all.length ? all.reduce((s, x) => s + x, 0) / all.length : 100;
  let ss = 0, n = 0; for (const fid in scores) { const m = scores[fid].reduce((s, x) => s + x, 0) / scores[fid].length; for (const x of scores[fid]) { ss += (x - m) ** 2; n++; } }
  const sd = n > 1 ? Math.sqrt(ss / (n - 1)) : 20; const K = 4;
  const rating = {}; for (const fid of teams) { const s = scores[fid] || []; rating[fid] = (s.reduce((a, x) => a + x, 0) + K * mu) / (s.length + K); }
  return { teams, rating, mu, sd, force: {}, res: null };
})();
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function runSim(N = 4000) {
  const R = rng(20261), T = SIM.teams, idx = Object.fromEntries(T.map((f, i) => [f, i])), n = T.length;
  const norm = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const score = i => SIM.rating[T[i]] + SIM.sd * norm();
  const base = T.map(f => STAND[CUR][f] || { w: 0, l: 0, t: 0, pf: 0 });
  const conf = T.map(f => confOf(f, CUR)), div = T.map(f => F[f][CUR].div);
  const out = T.map(() => ({ po: 0, div: 0, bye: 0, conf: 0, title: 0, w: 0, seed: 0 }));
  const games = SCHED.map(s => ({ a: idx[s.a], b: idx[s.b], f: SIM.force[`${s.w}-${s.a}-${s.b}`] }));
  const W = new Float64Array(n), PF = new Float64Array(n), GP = new Float64Array(n);
  for (let it = 0; it < N; it++) {
    for (let i = 0; i < n; i++) { W[i] = base[i].w + base[i].t / 2; PF[i] = base[i].pf; GP[i] = base[i].w + base[i].l + base[i].t; }
    for (const g of games) { if (g.a == null || g.b == null) continue; let sa = score(g.a), sb = score(g.b);
      if (g.f === 'a' && sa < sb) [sa, sb] = [sb, sa]; else if (g.f === 'b' && sb < sa) [sa, sb] = [sb, sa];
      PF[g.a] += sa; PF[g.b] += sb; GP[g.a]++; GP[g.b]++; if (sa > sb) W[g.a]++; else W[g.b]++; }
    const by = (a, b) => W[b] / GP[b] - W[a] / GP[a] || PF[b] - PF[a];
    const champs = {};
    for (const c of ['AFC', 'NFC']) {
      const ids = []; for (let i = 0; i < n; i++) if (conf[i] === c) ids.push(i);
      const divs = {}; for (const i of ids) (divs[div[i]] ||= []).push(i);
      let dw = Object.values(divs).map(l => l.sort(by)[0]).sort(by);
      let rest = ids.filter(i => !dw.includes(i)).sort(by).slice(0, 3);
      const FS = FSEEDS(); if (FS && FS[c].every(f => idx[f] != null)) { const m = FS[c].map(f => idx[f]); dw = m.slice(0, 4); rest = m.slice(4); }
      const s = [...dw, ...rest]; if (s.length < 7) continue;
      s.forEach((i, k) => { out[i].po++; out[i].seed += k + 1; }); dw.forEach(i => out[i].div++); out[s[0]].bye++;
      const play = (x, y) => { const k = MFLWON[[T[x], T[y]].sort().join('|')]; return k != null ? idx[k] : score(x) >= score(y) ? x : y; };
      const g1 = play(s[1], s[6]), g2 = play(s[2], s[5]), g3 = play(s[3], s[4]);
      const cw = play(play(g1, g2), play(s[0], g3)); out[cw].conf++; champs[c] = cw;
    }
    if (champs.AFC != null && champs.NFC != null) { const k = MFLWON[[T[champs.AFC], T[champs.NFC]].sort().join('|')]; out[k != null ? idx[k] : score(champs.AFC) >= score(champs.NFC) ? champs.AFC : champs.NFC].title++; }
    for (let i = 0; i < n; i++) out[i].w += W[i];
  }
  SIM.res = T.map((fid, i) => ({ fid, ...base[i], conf: conf[i], div: div[i], rating: SIM.rating[fid], pW: out[i].w / N, po: out[i].po / N, dv: out[i].div / N, bye: out[i].bye / N, cf: out[i].conf / N, title: out[i].title / N, seed: out[i].po ? out[i].seed / out[i].po : null }));
  SIM.N = N; return SIM.res;
}
function viewSimulator() {
  if (!SCHED.length && FSEEDS()) return `<section><h2>${CUR} Playoff Simulator</h2><p class="note">The regular season is over, so this plays out the playoff bracket (seeded under the league's tiebreakers, as on the Playoff Picture) thousands of times, with any playoff results already in locked in. Each team's scores are drawn from its ${CUR} scoring, pulled a little towards the league average (${SIM.mu.toFixed(1)} a week, spread ±${SIM.sd.toFixed(1)}).</p><div id="simtable"><p class="note">Simulating…</p></div></section>`;
  if (!SCHED.length) return `<section><h2>Playoff Simulator</h2><p class="note">The ${CUR} regular season is finished, so there is nothing left to simulate.</p></section>`;
  const weeks = [...new Set(SCHED.map(s => s.w))];
  return `<section><h2>${CUR} Playoff Simulator</h2><p class="note">Plays out the rest of the ${CUR} regular season (${weeks.length === 1 ? 'week ' + weeks[0] : 'weeks ' + weeks[0] + '–' + weeks[weeks.length - 1]}) and the playoffs thousands of times. Each team's scores are drawn from its ${CUR} scoring so far, pulled a little towards the league average (${SIM.mu.toFixed(1)} a week, spread ±${SIM.sd.toFixed(1)}). Seven teams per conference make it: four division winners, then three wild cards; ties are broken on points for, so MFL's own tiebreakers may differ at the margins.</p>
  <div id="simtable"><p class="note">Simulating…</p></div></section>
  <section><h2>Pick the Week ${weeks[0]} Winners</h2><p class="note">Force a result and the odds above update. Leave a game on "Sim" to let the model decide.</p><div class="mgrid" id="simpicks"></div>
  <p><button type="button" class="tbtn" id="simreset">Clear all picks</button></p></section>`;
}
function simulatorAfter() {
  if (!SCHED.length && FSEEDS()) { const FS = FSEEDS(); setTimeout(() => { const r = runSim(20000).filter(x => x.po > 0); const el = document.getElementById('simtable'); if (!el) return; el.innerHTML = table([
    { h: 'Franchise', l: 1, v: x => fname(x.fid, CUR), f: x => flink(x.fid, CUR) }, { h: 'Conf', l: 1, v: x => x.conf }, { h: 'Seed', v: x => -(FS[x.conf].indexOf(x.fid) + 1), f: x => FS[x.conf].indexOf(x.fid) + 1 },
    { h: 'Record', l: 1, v: x => x.w + x.t / 2 - x.l / 100, f: x => recOf(x) }, { h: 'Conf Title', v: x => x.cf, f: x => pctS(x.cf, 1) }, { h: 'Larkybowl', v: x => x.title, f: x => pctS(x.title, 1) }
  ], r, { sort: 5 }) + `<p class="note">${SIM.N.toLocaleString('en-GB')} simulations.</p>`; }, 20); return; }
  const wk = SCHED[0]?.w; if (wk == null) return;
  const picks = document.getElementById('simpicks');
  const drawPicks = () => { picks.innerHTML = SCHED.filter(s => s.w === wk).map(s => { const k = `${s.w}-${s.a}-${s.b}`, f = SIM.force[k] || '';
    return `<div class="game simpick"><div><span>${flink(s.a, CUR)} <small>${recOf(STAND[CUR][s.a])}</small></span></div><div><span>${flink(s.b, CUR)} <small>${recOf(STAND[CUR][s.b])}</small></span></div>
    <div class="tabs" role="group" aria-label="Pick">${[['a', fname(s.a, CUR).split(' ').pop()], ['', 'Sim'], ['b', fname(s.b, CUR).split(' ').pop()]].map(([v, n]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${f === v}">${esc(n)}</button>`).join('')}</div></div>`; }).join(''); };
  const drawTable = () => { const r = runSim(); document.getElementById('simtable').innerHTML = table([
    { h: 'Franchise', l: 1, v: x => fname(x.fid, CUR), f: x => flink(x.fid, CUR) }, { h: 'Div', l: 1, v: x => x.div || '' }, { h: 'Record', l: 1, v: x => x.w + x.t / 2 - x.l / 100, f: x => recOf(x) },
    { h: 'Proj W', v: x => x.pW, f: x => x.pW.toFixed(1), tip: 'Average wins at the end of the regular season' }, { h: 'Avg Seed', v: x => x.seed ? -x.seed : -99, f: x => x.seed ? x.seed.toFixed(1) : '—' },
    { h: 'Playoffs', v: x => x.po, f: x => pctS(x.po) }, { h: 'Division', v: x => x.dv, f: x => pctS(x.dv) }, { h: 'Bye', v: x => x.bye, f: x => pctS(x.bye), tip: 'Top seed in the conference' },
    { h: 'Conf Title', v: x => x.cf, f: x => pctS(x.cf) }, { h: 'Larkybowl', v: x => x.title, f: x => pctS(x.title, 1) }
  ], r, { sort: 5 }) + `<p class="note">${SIM.N.toLocaleString('en-GB')} simulations${Object.keys(SIM.force).length ? ` with ${Object.keys(SIM.force).length} forced result${Object.keys(SIM.force).length > 1 ? 's' : ''}` : ''}.</p>`; };
  picks.onclick = e => { const b = e.target.closest('button[data-k]'); if (!b) return; if (b.dataset.v) SIM.force[b.dataset.k] = b.dataset.v; else delete SIM.force[b.dataset.k]; drawPicks(); drawTable(); };
  document.getElementById('simreset').onclick = () => { SIM.force = {}; drawPicks(); drawTable(); };
  drawPicks(); setTimeout(drawTable, 20);
}

/* ================= LIVE: WEEKLY RECAP ================= */
const ALLSCORES = G.flatMap(g => [{ y: g.y, w: g.w, fid: g.a, s: g.pa, t: g.t }, { y: g.y, w: g.w, fid: g.b, s: g.pb, t: g.t }]).sort((a, b) => b.s - a.s);
let RECAP_Y = CUR, RECAP_W = LASTW;
function recapData(y, w) {
  const gs = G.filter(g => g.y === y && g.w === w); if (!gs.length) return null;
  const prior = {}; for (const g of G) if (g.y === y && g.w < w && g.t === 'R') for (const f of [g.a, g.b]) { const o = prior[f] ||= { s: 0, n: 0 }; o.s += side(g, f).pf; o.n++; }
  const ppg = f => prior[f]?.n ? prior[f].s / prior[f].n : null;
  const rows = gs.map(g => { const win = g.pa >= g.pb ? g.a : g.b, lose = win === g.a ? g.b : g.a; const ws = Math.max(g.pa, g.pb), ls = Math.min(g.pa, g.pb);
    return { g, win, lose, ws, ls, m: ws - ls, up: ppg(win) != null && ppg(lose) != null ? ppg(lose) - ppg(win) : null }; });
  const sc = gs.flatMap(g => [[g.a, g.pa, g], [g.b, g.pb, g]]).sort((a, b) => b[1] - a[1]);
  const pl = PW.filter(r => r.y === y && r.w === w && r.st); const seenP = new Set(); const tops = pl.slice().sort((a, b) => b.pts - a.pts).filter(r => !seenP.has(r.pid) && seenP.add(r.pid));
  const bench = []; for (const r of rows) for (const f of [r.win, r.lose]) { const o = DB.optimal[`${y}-${w}-${f}`]; const act = f === r.win ? r.ws : r.ls; if (o) bench.push({ f, lost: o - act, cost: f === r.lose && o > r.ws, r }); }
  bench.sort((a, b) => b.lost - a.lost);
  const rankOf = s => ALLSCORES.findIndex(x => x.s <= s) + 1;
  const st = {}; for (const g of G) if (g.y === y && g.w <= w && g.t === 'R') for (const f of [g.a, g.b]) { const o = st[f] ||= { fid: f, w: 0, l: 0, t: 0, pf: 0, seq: [] }; const s = side(g, f); const r = res(s.pf, s.pa); o[r.toLowerCase()]++; o.pf += s.pf; o.seq.push(r); }
  for (const o of Object.values(st)) { let k = 0; const last = o.seq[o.seq.length - 1]; for (let i = o.seq.length - 1; i >= 0 && o.seq[i] === last; i--) k++; o.streak = last + k; }
  const leaders = {}; for (const o of Object.values(st)) { const d = F[o.fid]?.[y]?.div; if (!d) continue; const cur = leaders[d]; const k = x => (x.w + x.t / 2) * 1e5 + x.pf; if (!cur || k(o) > k(cur)) leaders[d] = o; }
  const unbeaten = Object.values(st).filter(o => o.l === 0 && o.t === 0 && o.w > 1), winless = Object.values(st).filter(o => o.w === 0 && o.t === 0 && o.l > 1);
  const streaks = Object.values(st).filter(o => o.streak[0] === 'W' && +o.streak.slice(1) >= 4).sort((a, b) => b.streak.slice(1) - a.streak.slice(1));
  return { y, w, gs, rows, sc, tops, bench, rankOf, leaders, unbeaten, winless, streaks, playoff: gs.every(g => g.t === 'P') };
}
function recapText(d) {
  const fn = f => fname(f, d.y), L = [];
  const title = d.playoff ? (d.gs.length === 1 ? 'Larkybowl' : 'Playoffs') : 'Week ' + d.w;
  L.push(`LNFFL ${d.y} · ${title} recap`, '');
  const hi = d.sc[0], lo = d.sc[d.sc.length - 1], rk = d.rankOf(hi[1]);
  L.push(`Top score: ${fn(hi[0])} ${fmt(hi[1])}${rk <= 25 ? ` (${rk === 1 ? 'the highest' : ordinal(rk) + ' highest'} in league history)` : ''}`);
  L.push(`Low score: ${fn(lo[0])} ${fmt(lo[1])}`);
  const close = d.rows.slice().sort((a, b) => a.m - b.m)[0], blow = d.rows.slice().sort((a, b) => b.m - a.m)[0];
  L.push(`Closest game: ${fn(close.win)} ${fmt(close.ws)}–${fmt(close.ls)} ${fn(close.lose)}`);
  if (blow !== close) L.push(`Biggest win: ${fn(blow.win)} by ${fmt(round1(blow.m))} over ${fn(blow.lose)}`);
  const up = d.rows.filter(r => r.up > 0).sort((a, b) => b.up - a.up)[0];
  if (up) L.push(`Upset of the week: ${fn(up.win)} beat ${fn(up.lose)}, who were averaging ${fmt(round1(up.up))} more a week`);
  if (d.tops.length) L.push(`Player of the week: ${pname(d.tops[0].pid)} (${posLabel(P[d.tops[0].pid]?.pos)}) ${fmt(d.tops[0].pts)} for ${fn(d.tops[0].fid)}`);
  const b = d.bench.find(x => x.cost) || d.bench[0];
  if (b && b.lost > 0) L.push(`Worst bench call: ${fn(b.f)} left ${fmt(round1(b.lost))} on the bench${b.cost ? ' and it cost them the game' : ''}`);
  if (!d.playoff) {
    L.push('', 'Results:'); for (const r of d.rows) L.push(`${fn(r.win)} ${fmt(r.ws)} – ${fmt(r.ls)} ${fn(r.lose)}`);
    L.push('', 'Division leaders:'); for (const [dv, o] of Object.entries(d.leaders).sort()) L.push(`${dv}: ${fn(o.fid)} ${recOf(o)}`);
    if (d.unbeaten.length) L.push('', `Still unbeaten: ${d.unbeaten.map(o => `${fn(o.fid)} (${o.w}-0)`).join(', ')}`);
    if (d.winless.length) L.push(`Still looking for a win: ${d.winless.map(o => `${fn(o.fid)} (0-${o.l})`).join(', ')}`);
    if (d.streaks.length) L.push(`Hot streaks: ${d.streaks.slice(0, 4).map(o => `${fn(o.fid)} ${o.streak}`).join(', ')}`);
  } else { L.push(''); for (const r of d.rows) L.push(`${fn(r.win)} ${fmt(r.ws)} – ${fmt(r.ls)} ${fn(r.lose)}`); }
  return L.join('\n');
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
function viewRecap() {
  const ys = YEARS.filter(y => G.some(g => g.y === y));
  const wks = [...new Set(G.filter(g => g.y === RECAP_Y).map(g => g.w))].sort((a, b) => a - b);
  if (!wks.includes(RECAP_W)) RECAP_W = wks[wks.length - 1];
  const d = recapData(RECAP_Y, RECAP_W);
  return `<section><h2>Weekly Recap</h2><p class="note">A write-up of any week, ready to paste into the group chat.</p>
  <div class="ctrl"><label>Season <select id="rcy">${ys.map(y => `<option ${y === RECAP_Y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
  <label>Week <select id="rcw">${wks.map(w => `<option value="${w}" ${w === RECAP_W ? 'selected' : ''}>${w}${G.some(g => g.y === RECAP_Y && g.w === w && g.t === 'P') ? ' (playoffs)' : ''}</option>`).join('')}</select></label>
  <button type="button" class="tbtn" id="rccopy">Copy recap</button></div>
  <textarea id="recaptext" class="recap" readonly rows="18">${esc(recapText(d))}</textarea></section>
  <div class="grid2"><section><h2>Scores</h2>${table([{ h: 'Franchise', l: 1, v: x => fname(x[0], RECAP_Y), f: x => flink(x[0], RECAP_Y) }, { h: 'Pts', v: x => x[1] }, { h: 'Result', l: 1, v: x => { const s = side(x[2], x[0]); return res(s.pf, s.pa); }, f: x => { const s = side(x[2], x[0]); const r = res(s.pf, s.pa); return `<span class="r${r}">${r}</span> <a href="#game-${gameId(x[2])}">box</a>`; } }, { h: 'Bench Pts Lost', v: x => { const o = DB.optimal[`${RECAP_Y}-${RECAP_W}-${x[0]}`]; return o ? round1(o - x[1]) : ''; }, tip: 'Best possible lineup minus actual' }], d.sc, { sort: 1 })}</section>
  <section><h2>Top Players</h2>${d.tops.length ? table([{ h: 'Player', l: 1, v: r => pname(r.pid), f: r => plink(r.pid) }, { h: 'Pos', l: 1, v: r => posLabel(P[r.pid]?.pos) }, { h: 'Franchise', l: 1, v: r => fname(r.fid, RECAP_Y), f: r => flink(r.fid, RECAP_Y) }, { h: 'Pts', v: r => r.pts }], d.tops, { sort: 3, limit: 15 }) : '<p class="note">No lineups on file for this week.</p>'}</section></div>`;
}
function recapAfter() {
  document.getElementById('rcy').onchange = e => { RECAP_Y = +e.target.value; RECAP_W = 99; route(); };
  document.getElementById('rcw').onchange = e => { RECAP_W = +e.target.value; route(); };
  document.getElementById('rccopy').onclick = e => copyText(document.getElementById('recaptext').value, e.target);
}

/* ================= LIVE: ON THIS DAY ================= */
let OTD_W = null;
function viewOnThisDay() {
  const maxW = Math.max(...G.map(g => g.w)); const w = OTD_W ?? Math.min(LASTW + 1, maxW);
  const ys = YEARS.filter(y => G.some(g => g.y === y && g.w === w)).reverse();
  const card = y => { const gs = G.filter(g => g.y === y && g.w === w); const sc = gs.flatMap(g => [[g.a, g.pa, g], [g.b, g.pb, g]]).sort((a, b) => b[1] - a[1]);
    const close = gs.slice().sort((a, b) => Math.abs(a.pa - a.pb) - Math.abs(b.pa - b.pb))[0];
    const tp = PW.filter(r => r.y === y && r.w === w && r.st).sort((a, b) => b.pts - a.pts)[0];
    const kind = gs.every(g => g.t === 'P') ? (gs.length === 1 && CHAMPS.some(c => c.y === y) && (BR[y] || []).find(b => b.main)?.rounds.slice(-1)[0]?.week === w ? 'Larkybowl week' : 'Playoffs') : '';
    const champ = kind === 'Larkybowl week' ? CHAMPS.find(c => c.y === y) : null;
    return `<div class="otd"><h3 class="divh"><a href="#season-${y}">${y}</a>${kind ? ` · ${kind}` : ''} <span class="note">${CUR - y ? (CUR - y) + ' year' + (CUR - y > 1 ? 's' : '') + ' ago' : 'this season'}</span></h3>
    ${champ ? `<p><b>${flink(champ.fid, y)} won ${esc(champ.title)}</b>, ${esc(champ.score || '')} over ${flink(champ.ru, y)}.</p>` : ''}
    <p>Top score: ${flink(sc[0][0], y)} <b>${fmt(sc[0][1])}</b>${sc.length > 2 ? ` · Low: ${flink(sc[sc.length - 1][0], y)} ${fmt(sc[sc.length - 1][1])}` : ''}</p>
    ${gs.length > 1 ? `<p>Closest: ${flink(close.pa >= close.pb ? close.a : close.b, y)} ${fmt(Math.max(close.pa, close.pb))}–${fmt(Math.min(close.pa, close.pb))} ${flink(close.pa >= close.pb ? close.b : close.a, y)} <a href="#game-${gameId(close)}">box</a></p>` : `<p><a href="#game-${gameId(gs[0])}">Box score</a></p>`}
    ${tp ? `<p>Top player: ${plink(tp.pid)} <span class="note">${posLabel(P[tp.pid]?.pos)}</span> <b>${fmt(tp.pts)}</b> for ${flink(tp.fid, y)}</p>` : ''}</div>`; };
  return `<section><h2>On This Day: Week ${w}</h2><p class="note">The same week in every LNFFL season. Week ${Math.min(LASTW + 1, maxW)} is the one being played now.</p>
  <div class="tabs" role="group" aria-label="Week">${Array.from({ length: maxW }, (_, i) => i + 1).map(k => `<button type="button" data-otd="${k}" aria-pressed="${k === w}">${k}</button>`).join('')}</div>
  <div class="mgrid otdgrid">${ys.map(card).join('')}</div></section>`;
}
function onThisDayAfter() { document.querySelectorAll('[data-otd]').forEach(b => b.onclick = () => { OTD_W = +b.dataset.otd; route(); }); }

const LIVE_TABS = [['sim', 'Playoff Simulator'], ['recap', 'Weekly Recap'], ['onthisday', 'On This Day']];
function viewLive(tab) {
  const body = tab === 'recap' ? viewRecap() : tab === 'onthisday' ? viewOnThisDay() : viewSimulator();
  return `<div><h1>${CUR} Live</h1><p class="sub">Updated to week ${LASTW} of ${LASTREG} in the regular season.</p></div><section>${tabLinks('live', LIVE_TABS, tab)}</section>${body}`;
}
function liveAfter(tab) { if (tab === 'recap') recapAfter(); else if (tab === 'onthisday') onThisDayAfter(); else simulatorAfter(); }

/* ================= TROPHY CABINET ================= */
const CUP = '<svg viewBox="0 0 24 24" aria-hidden="true" class="cup"><path d="M7 3h10v3h3v2a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V6h3V3zm10 5v2a2 2 0 0 0 1-2v0h-1zM6 8a2 2 0 0 0 1 2V8H6z" fill="currentColor"/></svg>';
function trophiesOf(fid) {
  const t = []; for (const y of fyears(fid)) { const r = STAND[y]?.[fid]; if (!r || !r.hon) continue; const h = r.hon;
    if (h.title) t.push({ k: 'title', y, n: CHAMPS.find(c => c.y === y)?.title || 'Larkybowl' });
    if (h.conf) t.push({ k: 'conf', y, n: (h.conf === 1 ? 'Conference' : h.conf) + ' Champion' });
    if (h.div) t.push({ k: 'div', y, n: h.div });
    if (h.rs) t.push({ k: 'rs', y, n: 'Regular Season' }); }
  return t;
}
function cabinetHTML(fid, opts = {}) {
  const t = trophiesOf(fid); const wc = fyears(fid).filter(y => STAND[y]?.[fid]?.hon?.wc).length;
  if (!t.length && !wc) return opts.quiet ? '' : '<p class="note">The cabinet is empty so far.</p>';
  const shelf = (k, label) => { const l = t.filter(x => x.k === k); return l.length ? `<div class="shelf"><div class="shelfh">${label} <b>${l.length}</b></div><div class="tro">${l.map(x => `<a class="trophy ${k}" href="#season-${x.y}" title="${esc(x.n)} ${x.y}">${k === 'title' || k === 'conf' ? CUP : ''}<span class="ty">${x.y}</span><span class="tn">${esc(k === 'title' ? x.n.replace('Larkybowl ', '') : k === 'conf' ? x.n.split(' ')[0] : k === 'div' ? x.n.replace(/^(AFC|NFC) /, '') : 'RS')}</span></a>`).join('')}</div></div>` : ''; };
  return `<div class="cabinet">${shelf('title', 'Larkybowls')}${shelf('conf', 'Conference titles')}${shelf('div', 'Division titles')}${shelf('rs', 'Regular season titles')}${wc ? `<div class="shelf"><div class="shelfh">Wild cards <b>${wc}</b></div></div>` : ''}</div>`;
}
function viewTrophies() {
  const fids = Object.keys(F).map(fid => ({ fid, t: trophiesOf(fid), active: fyears(fid).includes(CUR) }))
    .sort((a, b) => b.t.filter(x => x.k === 'title').length - a.t.filter(x => x.k === 'title').length || b.t.length - a.t.length || fname(a.fid).localeCompare(fname(b.fid)));
  return `<div><h1>Trophy Room</h1><p class="sub">Every franchise's cabinet: Larkybowls, conference titles (from 2014), division titles and regular season titles. Click a trophy for that season.</p></div>
  <section><div class="cabgrid">${fids.map(x => `<div class="cabcard ${x.active ? '' : 'gone'}"><h3><a href="#team-${x.fid}">${esc(fname(x.fid))}</a> <span class="note">${esc(fowner(x.fid))}${x.active ? '' : ' · defunct'}</span></h3>${cabinetHTML(x.fid)}</div>`).join('')}</div></section>`;
}

/* ================= COMPARE ================= */
let CMP = { mode: 'f', a: null, b: null, y: 'all' };
function cmpEntity(mode, id, y) {
  const seas = mode === 'f' ? RB.SEAS.filter(s => s.fid === id) : (CO.by[id]?.seasons || []);
  const S = seas.filter(s => y === 'all' || s.y === +y);
  const owns = (g, s) => mode === 'f' ? s === id : cslug(fowner(s, g.y)) === id;
  const gl = []; for (const g of G) { if (y !== 'all' && g.y !== +y) continue; for (const f of [g.a, g.b]) if (owns(g, f) && S.some(s => s.y === g.y && s.fid === f)) gl.push({ g, f, ...side(g, f) }); }
  const sm = k => S.reduce((t, s) => t + (s[k] || 0), 0);
  const reg = gl.filter(x => x.g.t === 'R'); const best = gl.slice().sort((a, b) => b.pf - a.pf)[0], worst = reg.slice().sort((a, b) => a.pf - b.pf)[0];
  const done = S.filter(s => s.done); const h = honCount(done.map(s => ({ hon: s.hon })));
  return { S, gl, n: S.length, w: sm('w'), l: sm('l'), t: sm('t'), g: sm('g'), pf: sm('pf'), pa: sm('pa'), apw: sm('apw'), apl: sm('apl'), luck: sm('luck'), po: done.filter(s => s.po).length, pw: sm('pw'), pl: sm('pl'), h, winS: done.filter(s => s.w > s.l).length, done: done.length, best, worst };
}
function viewCompare() {
  const opts = CMP.mode === 'f' ? Object.keys(F).map(f => [f, fname(f)]).sort((a, b) => a[1].localeCompare(b[1])) : CO.list.map(c => [c.slug, c.name]).sort((a, b) => a[1].localeCompare(b[1]));
  if (!opts.some(o => o[0] === CMP.a)) CMP.a = opts[0][0]; if (!opts.some(o => o[0] === CMP.b) || CMP.b === CMP.a) CMP.b = opts.find(o => o[0] !== CMP.a)[0];
  const sel = (id, v) => `<select id="${id}">${opts.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  return `<div><h1>Compare</h1><p class="sub">Put any two franchises or coaches side by side, over their whole LNFFL history or one season.</p></div>
  <section><div class="tabs" role="group" aria-label="Compare">${[['f', 'Franchises'], ['c', 'Coaches']].map(([k, n]) => `<button type="button" data-cm="${k}" aria-pressed="${k === CMP.mode}">${n}</button>`).join('')}</div>
  <div class="ctrl">${sel('cma', CMP.a)}<span class="vs">v</span>${sel('cmb', CMP.b)}<label>Span <select id="cmy"><option value="all">All time</option>${YEARS.slice().reverse().map(y => `<option ${String(y) === String(CMP.y) ? 'selected' : ''}>${y}</option>`).join('')}</select></label></div></section>
  <section id="cmpout"></section>`;
}
function compareAfter() {
  const draw = () => {
    const A = cmpEntity(CMP.mode, CMP.a, CMP.y), B = cmpEntity(CMP.mode, CMP.b, CMP.y);
    const nm = id => CMP.mode === 'f' ? flink(id) : clink(CO.by[id]?.name);
    const ap = x => x.apw + x.apl ? x.apw / (x.apw + x.apl) : null, wp = x => x.g ? (x.w + x.t / 2) / x.g : null;
    const rows = [
      ['Seasons', x => x.n, x => x.n, 0], ['Record', x => recOf(x), wp, 1], ['Win %', x => x.g ? pct(x.w, x.l, x.t) : '—', wp, 1],
      ['Points per game', x => x.g ? (x.pf / x.g).toFixed(1) : '—', x => x.g ? x.pf / x.g : null, 1], ['Allowed per game', x => x.g ? (x.pa / x.g).toFixed(1) : '—', x => x.g ? -x.pa / x.g : null, 1],
      ['All-play %', x => ap(x) != null ? (ap(x) * 100).toFixed(1) + '%' : '—', ap, 1], ['Luck (wins v expected)', x => (x.luck >= 0 ? '+' : '') + x.luck.toFixed(1), x => x.luck, 0],
      ['Playoff seasons', x => `${x.po}${x.done ? ` of ${x.done}` : ''}`, x => x.po, 1], ['Playoff record', x => `${x.pw}-${x.pl}`, x => x.pw - x.pl, 1],
      ...HON_KEYS.map(([k, one, many]) => [many, x => x.h[k], x => x.h[k], 1]), ['Winning seasons', x => x.winS, x => x.winS, 1],
      ['Best score', x => x.best ? `${fmt(x.best.pf)} <span class="note">${x.best.g.y} wk ${x.best.g.w}</span>` : '—', x => x.best?.pf, 1],
      ['Worst score', x => x.worst ? `${fmt(x.worst.pf)} <span class="note">${x.worst.g.y} wk ${x.worst.g.w}</span>` : '—', x => x.worst ? -x.worst.pf : null, 0]];
    const cell = (v, o, better) => `<td class="${better ? 'cbest' : ''}">${v}</td>`;
    let h = `<div class="tw"><table class="cmp"><thead><tr><th class="ns l"></th><th class="ns">${nm(CMP.a)}</th><th class="ns">${nm(CMP.b)}</th></tr></thead><tbody>`;
    for (const [lab, f, k, hl] of rows) { const ka = k(A), kb = k(B); const ba = hl && ka != null && kb != null && ka > kb, bb = hl && ka != null && kb != null && kb > ka; h += `<tr><td class="l">${lab}</td>${cell(f(A), 0, ba)}${cell(f(B), 0, bb)}</tr>`; }
    h += '</tbody></table></div>';
    /* head to head */
    const hh = A.gl.filter(x => B.gl.some(z => z.g === x.g && z.f !== x.f));
    const hw = hh.filter(x => x.pf > x.pa).length, hl2 = hh.filter(x => x.pf < x.pa).length, ht = hh.length - hw - hl2;
    h += `<h2 style="margin-top:18px">Head-to-Head</h2>${hh.length ? `<p><b>${nm(CMP.a)}</b> ${hw}-${hl2}${ht ? '-' + ht : ''} <b>${nm(CMP.b)}</b>${hh.some(x => x.g.t === 'P') ? ` <span class="note">(includes ${hh.filter(x => x.g.t === 'P').length} playoff game${hh.filter(x => x.g.t === 'P').length > 1 ? 's' : ''})</span>` : ''}</p>` + table([
      { h: 'Year', v: x => x.g.y }, { h: 'Wk', v: x => x.g.w }, { h: 'Type', l: 1, v: x => x.g.t === 'P' ? 'Playoff' : '' }, { h: 'Winner', l: 1, v: x => x.pf > x.pa ? 'a' : 'b', f: x => x.pf > x.pa ? nm(CMP.a) : x.pf < x.pa ? nm(CMP.b) : 'Tie' },
      { h: 'Score', l: 1, v: x => x.pf, f: x => `${fmt(x.pf)}–${fmt(x.pa)}` }, { h: '', l: 1, v: () => '', f: x => `<a href="#game-${gameId(x.g)}">box</a>` }
    ], hh, { sort: 0 }) : '<p class="note">They have never met in this span.</p>'}`;
    if (CMP.y === 'all' && (A.S.length > 1 || B.S.length > 1)) {
      const yrs = [...new Set([...A.S, ...B.S].map(s => s.y))].sort((a, b) => a - b);
      h += `<h2 style="margin-top:18px">Win % by Season</h2>${lineChart([{ name: CMP.mode === 'f' ? fname(CMP.a) : CO.by[CMP.a]?.name, color: 'var(--turf)', pts: A.S.map(s => [s.y, (s.w + s.t / 2) / s.g]) }, { name: CMP.mode === 'f' ? fname(CMP.b) : CO.by[CMP.b]?.name, color: 'var(--red)', pts: B.S.map(s => [s.y, (s.w + s.t / 2) / s.g]) }], { label: 'Win percentage by season', y0: 0 })}`;
    }
    document.getElementById('cmpout').innerHTML = h;
  };
  document.querySelectorAll('[data-cm]').forEach(b => b.onclick = () => { CMP.mode = b.dataset.cm; CMP.a = CMP.b = null; route(); });
  document.getElementById('cma').onchange = e => { CMP.a = e.target.value; draw(); };
  document.getElementById('cmb').onchange = e => { CMP.b = e.target.value; draw(); };
  document.getElementById('cmy').onchange = e => { CMP.y = e.target.value; draw(); };
  draw();
}

/* ================= DRAFT REDO ================= */
const DR = (() => {
  const out = {};
  for (const [y, picks] of Object.entries(DB.drafts)) { if (+y < 2015 || !picks.length) continue;
    const val = pid => Object.entries(PSEAS[pid] || {}).filter(([yy]) => +yy >= +y).reduce((s, [, a]) => s + a.pts, 0);
    const rows = picks.map((p, i) => ({ y: +y, rd: p[0], pick: p[1], ov: i + 1, fid: p[2], pid: p[3], pts: round1(val(p[3])), first: round1(PSEAS[p[3]]?.[y]?.pts || 0) }));
    rows.slice().sort((a, b) => b.pts - a.pts || a.ov - b.ov).forEach((r, i) => r.redo = i + 1);
    for (const r of rows) r.gain = r.ov - r.redo;
    out[y] = rows; }
  const fr = {}; for (const rows of Object.values(out)) for (const r of rows) { const o = fr[r.fid] ||= { fid: r.fid, n: 0, gain: 0, pts: 0, steals: 0, busts: 0 }; o.n++; o.gain += r.gain; o.pts += r.pts; if (r.gain >= 12) o.steals++; if (r.ov <= 12 && r.redo > 36) o.busts++; }
  return { years: out, fr: Object.values(fr) };
})();
function redoHTML(y) {
  const rows = DR.years[y]; if (!rows) return '';
  const board = rows.slice().sort((a, b) => a.ov - b.ov).map(r => ({ ...r, take: rows.find(x => x.redo === r.ov) }));
  return `<section><h2>Draft Redo</h2><p class="note">The ${y} rookie draft re-run with hindsight: players re-ranked by every LNFFL point they have scored since (${y}–${CUR}). Recent drafts will keep moving as careers play out.</p>
  <div class="grid2"><div>${table([
    { h: 'Redo', v: r => r.ov }, { h: 'Franchise', l: 1, v: r => fname(r.fid, y), f: r => flink(r.fid, +y) }, { h: 'Should Take', l: 1, v: r => pname(r.take.pid), f: r => PSEAS[r.take.pid] ? plink(r.take.pid) : esc(pname(r.take.pid)) },
    { h: 'Went', v: r => r.take.ov, tip: 'Where he actually went' }, { h: 'Pts', v: r => r.take.pts }], board, { sort: 0, dir: 1 })}</div>
  <div>${table([
    { h: 'Pick', v: r => r.ov }, { h: 'Player', l: 1, v: r => pname(r.pid), f: r => PSEAS[r.pid] ? plink(r.pid) : esc(pname(r.pid)) }, { h: 'Pos', l: 1, v: r => posLabel(P[r.pid]?.pos) },
    { h: 'Pts Since', v: r => r.pts }, { h: 'Redo', v: r => r.redo }, { h: '+/-', v: r => r.gain, f: r => `<span class="${r.gain > 0 ? 'rW' : r.gain < 0 ? 'rL' : ''}">${r.gain > 0 ? '+' : ''}${r.gain}</span>`, tip: 'Picks gained against where he went' }], rows, { sort: 0, dir: 1 })}</div></div></section>`;
}
function viewDraftRedo() {
  const all = Object.values(DR.years).flat();
  const yrs = Object.keys(DR.years).sort();
  const best = yrs.map(y => { const r = DR.years[y]; return { y, steal: r.slice().sort((a, b) => b.gain - a.gain || b.pts - a.pts)[0], top: r.slice().sort((a, b) => b.pts - a.pts)[0], bust: r.filter(x => x.ov <= Math.ceil(r.length / 4)).sort((a, b) => a.pts - b.pts)[0], n: r.length }; }).reverse();
  return `<div><h1>Draft Redo</h1><p class="sub">Every rookie draft since 2015 re-run with hindsight. A player's value is all the LNFFL points he has scored from his draft year to now; "+/-" is how many spots better (or worse) he turned out than where he went.</p></div>
  <section><h2>Draft by Draft</h2>${table([
    { h: 'Draft', v: r => r.y, f: r => `<a href="#draft-${r.y}">${r.y}</a>` }, { h: 'Picks', v: r => r.n },
    { h: 'Should Have Gone 1st', l: 1, v: r => pname(r.top.pid), f: r => `${plink(r.top.pid)} <span class="note">went ${r.top.ov} · ${fmt(r.top.pts)} pts</span>` },
    { h: 'Biggest Steal', l: 1, v: r => r.steal.gain, f: r => `${plink(r.steal.pid)} <span class="note">pick ${r.steal.ov} → redo ${r.steal.redo}</span>` },
    { h: 'Biggest Miss (1st quarter)', l: 1, v: r => r.bust ? -r.bust.pts : 0, f: r => r.bust ? `${PSEAS[r.bust.pid] ? plink(r.bust.pid) : esc(pname(r.bust.pid))} <span class="note">pick ${r.bust.ov} · ${fmt(r.bust.pts)} pts</span>` : '' }
  ], best, { sort: 0 })}</section>
  <div class="grid2"><section><h2>Best Drafters</h2>${table([
    { h: 'Franchise', l: 1, v: r => fname(r.fid), f: r => flink(r.fid) }, { h: 'Picks', v: r => r.n }, { h: 'Avg +/-', v: r => r.gain / r.n, f: r => (r.gain / r.n > 0 ? '+' : '') + (r.gain / r.n).toFixed(1), tip: 'Average spots gained per pick' },
    { h: 'Steals', v: r => r.steals, tip: 'Picks that turned out 12+ spots better' }, { h: 'Misses', v: r => r.busts, tip: 'Top-12 picks who fell outside the top 36' }, { h: 'Pts Drafted', v: r => round1(r.pts) }], DR.fr, { sort: 2 })}</section>
  <section><h2>Best Value Picks Ever</h2>${table([
    { h: 'Draft', v: r => r.y }, { h: 'Pick', v: r => r.ov }, { h: 'Player', l: 1, v: r => pname(r.pid), f: r => plink(r.pid) }, { h: 'Franchise', l: 1, v: r => fname(r.fid, r.y), f: r => flink(r.fid, r.y) }, { h: 'Pts', v: r => r.pts }, { h: '+/-', v: r => r.gain }
  ], all.filter(r => r.gain > 0), { sort: 5, limit: 20 })}</section></div>`;
}

/* ================= SCORING RULES HISTORY ================= */
/* From MFL's rules export for each season (2014 on). The 2009 Yahoo and 2011–2013 NFL.com rules were never stored on MFL. */
const SCORING = {
  base: [
    ['Passing', [['Touchdown pass', '6'], ['Passing yards', '1 per 20'], ['300–399 yard game', '+5'], ['400+ yard game', '+6'], ['50+ yard TD pass', '+1'], ['Interception', '−2'], ['Pick-six thrown', '−4'], ['Sacked', '−1'], ['2-point pass', '2']]],
    ['Rushing', [['Rushing touchdown', '6'], ['Rushing yards', '1 per 10'], ['100–199 yard game', '+5'], ['200+ yard game', '+7'], ['50+ yard TD run', '+1'], ['2-point run', '2']]],
    ['Receiving', [['Receiving touchdown', '6'], ['Receiving yards', '1 per 10'], ['100–199 yard game', '+5'], ['200+ yard game', '+7'], ['50+ yard TD catch', '+1'], ['2-point catch', '2'], ['Receptions', '0 (no PPR)']]],
    ['Returns & fumbles', [['Kick or punt return TD', '6'], ['Return yards', '1 per 20'], ['Fumble recovered for TD', '6'], ['Fumble', '−1'], ['Fumble lost', '−3']]],
    ['Kicker', [['FG 0–39 yards', '3'], ['FG 40–49', '4'], ['FG 50+', '5'], ['Extra point', '1'], ['Missed extra point', '−2'], ['Missed FG', 'see below']]],
    ['Defence', [['Shutout', '10'], ['1–6 points allowed', '7'], ['7–13', '5'], ['14–20', '2'], ['21–27', '0'], ['28–34', '−1'], ['35+', '−4'], ['Under 100 yards allowed', '5'], ['100–199', '4'], ['200–299', '3'], ['300–399', '0'], ['400–449', '−3'], ['450–499', '−4'], ['500+', '−5'], ['Sack', '1'], ['Interception', '2'], ['Fumble recovery', '2'], ['Forced fumble', '1'], ['Safety', '2'], ['Blocked kick (FG, punt, XP)', '2'], ['Defensive or return TD', '6']]]],
  eras: [
    { from: 2009, to: 2009, name: 'Yahoo', note: 'Yahoo league scoring; the settings were not kept.' },
    { from: 2011, to: 2013, name: 'NFL.com', note: 'NFL.com league scoring; the settings went with the old site.' },
    { from: 2014, to: 2015, name: 'MFL', note: 'The scoring system above, set up on the move to MFL.', mg: 'Missed FG 0–35 yards −3; 36+ no penalty' },
    { from: 2016, to: 2020, name: 'MFL', note: 'Missed field goals now cost more the shorter they are.', mg: 'Missed FG 0–29 −5 · 30–39 −3 · 40–45 −1 · 46+ no penalty' },
    { from: 2021, to: 2023, name: 'MFL', note: 'Defences lose points when their own players fumble: −1 per fumble, −2 more if lost.', mg: 'Missed FG 0–29 −5 · 30–39 −3 · 40–45 −1 · 46+ no penalty' },
    { from: 2024, to: CUR, name: 'MFL', note: 'Defences score 2 for returning a 2-point attempt.', mg: 'Missed FG 0–29 −5 · 30–39 −3 · 40–45 −1 · 46+ no penalty' }]
};
function lineupText(st) { if (!st || !st.pos?.length) return ''; return st.pos.map(([p, l]) => `${l} ${posLabel(p)}`).join(', ') + ` (${st.starters} starters)`; }
function viewRules() {
  const per = YEARS.map(y => { const s = DB.seasons[y].settings || {}; const reg = G.filter(g => g.y === y && g.t === 'R'); const avg = reg.length ? reg.reduce((t, g) => t + g.pa + g.pb, 0) / (2 * reg.length) : null;
    const pos = {}; for (const r of PW) if (r.y === y && r.st) { const p = P[r.pid]?.pos; const o = pos[p] ||= { s: 0, n: 0 }; o.s += r.pts; o.n++; }
    return { y, s, avg, pos, era: SCORING.eras.find(e => y >= e.from && y <= e.to) }; });
  const PO = ['QB', 'RB', 'WR', 'TE', 'PK', 'Def'];
  return `<section><h2>Scoring Rules</h2><p class="note">The league's MFL scoring system, from MFL's own settings for each season. Changes are listed by era below.</p>
  <div class="grid3">${SCORING.base.map(([h, l]) => `<div><div class="divh">${h}</div>${table([{ h: 'Event', l: 1, ns: 1, v: r => r[0] }, { h: 'Pts', ns: 1, v: r => r[1] }], l)}</div>`).join('')}</div></section>
  <section><h2>Rule Changes</h2><div class="tl">${SCORING.eras.map(e => `<div class="tli"><div class="tly">${e.from}${e.to !== e.from ? '–' + (e.to === CUR ? 'now' : e.to) : ''}</div><div><b>${esc(e.name)}</b> · ${esc(e.note)}${e.mg ? `<br><span class="note">${esc(e.mg)}</span>` : ''}</div></div>`).join('')}</div></section>
  <section><h2>Lineups and Their Effect on Scoring</h2><p class="note">Starting lineup rules by season, with the average team score and average points per start at each position. Flex limits show the range allowed (for example 1-4 RB).</p>${table([
    { h: 'Year', v: r => r.y, f: r => `<a href="#season-${r.y}">${r.y}</a>` }, { h: 'Platform', l: 1, v: r => r.era?.name || '' }, { h: 'Teams', v: r => r.s.teams }, { h: 'Reg Wks', v: r => r.s.lastReg || '' },
    { h: 'Lineup', l: 1, v: r => lineupText(r.s) }, { h: 'Avg Score', v: r => r.avg == null ? -1 : r.avg, f: r => r.avg == null ? '' : r.avg.toFixed(1) },
    ...PO.map(p => ({ h: posLabel(p) + '/Start', v: r => r.pos[p] ? r.pos[p].s / r.pos[p].n : -1, f: r => r.pos[p] ? (r.pos[p].s / r.pos[p].n).toFixed(1) : '' }))
  ], per, { sort: 0 })}<p class="note">Per-start averages need lineups, so 2011–2013 are blank. ${CUR} is the season so far.</p>
  ${lineChart([{ name: 'Average team score', color: 'var(--turf)', pts: per.filter(r => r.avg != null).map(r => [r.y, r.avg]) }], { label: 'Average team score by season', y0: 0 })}</section>`;
}

/* ================= LEAGUE TIMELINE ================= */
const TL = (() => {
  const ev = []; let prev = null;
  const plat = y => y === 2009 ? 'Yahoo' : y <= 2013 ? 'NFL.com' : 'MyFantasyLeague';
  const dual = (() => { const m = {}; for (const r of PW) { const k = r.pid + '|' + r.y + '|' + r.w; (m[k] ||= new Set()).add(r.fid); } let first = 9999; for (const [k, s] of Object.entries(m)) if (s.size > 1) first = Math.min(first, +k.split('|')[1]); return first < 9999 ? first : null; })();
  const pb = Math.min(...(DB.probowl || []).map(p => p.y)); const auc = Math.min(...Object.keys(DB.auctions || {}).map(Number));
  const rookie = Math.min(...Object.keys(DR.years).map(Number));
  for (const y of YEARS) { const s = DB.seasons[y].settings || {};
    const add = (k, t) => ev.push({ y, k, t });
    if (!prev) add('start', `The league kicks off on ${plat(y)} with ${s.teams} teams.`);
    else {
      if (y - prev.y > 1) for (let g = prev.y + 1; g < y; g++) ev.push({ y: g, k: 'gap', t: 'No season on file.' });
      if (plat(y) !== plat(prev.y)) add('move', `The league moves to ${plat(y)}.`);
      if (s.teams !== prev.s.teams) add('size', `${s.teams > prev.s.teams ? 'Expansion' : 'Contraction'} to ${s.teams} teams (from ${prev.s.teams}).`);
      if (s.confs && !prev.s.confs) add('conf', 'The AFC and NFC are born: two conferences, each with its own playoff bracket and the winners meeting in the Larkybowl.');
      if (s.divs !== prev.s.divs && s.divs) add('div', `${s.divs} divisions${prev.s.divs ? ` (was ${prev.s.divs})` : ''}.`);
      if (s.lastReg && prev.s.lastReg && s.lastReg !== prev.s.lastReg) add('len', `Regular season ${s.lastReg > prev.s.lastReg ? 'lengthened' : 'shortened'} to ${s.lastReg} weeks.`);
      if (lineupText(s) !== lineupText(prev.s)) add('lineup', `New lineup: ${lineupText(s)}.`);
    }
    if (y === dual) add('dual', 'Dual ownership arrives: a player can be held by one franchise in each conference.');
    if (y === auc) add('auc', 'First player auction on record.');
    if (y === rookie) add('draft', 'First rookie draft on record.');
    if (y === pb) add('pb', 'First AFC v NFC Pro Bowl.');
    const era = SCORING.eras.find(e => e.from === y && y >= 2016); if (era) add('rule', `Scoring change: ${era.note}`);
    const c = CHAMPS.find(c => c.y === y); if (c) add('title', `${c.title}: ${fname(c.fid, y)}${fowner(c.fid, y) ? ` (${fowner(c.fid, y)})` : ''} beat ${fname(c.ru, y)} ${c.score || ''}.`, c);
    else if (y === CUR) add('now', `Season in progress: week ${LASTW} of ${LASTREG} played.`);
    prev = { y, s };
  }
  return ev;
})();
function viewTimeline() {
  const ys = [...new Set(TL.map(e => e.y))].sort((a, b) => a - b);
  const icon = { title: CUP, start: '●', move: '➜', size: '+', conf: '◆', dual: '⇄' };
  return `<section><h2>League Timeline</h2><p class="note">From the 2009 Yahoo season to today, built from the league's own records.</p>
  <div class="tl">${ys.map(y => `<div class="tli"><div class="tly"><a href="#season-${y}">${y}</a></div><div class="tlev">${TL.filter(e => e.y === y).map(e => `<div class="tle ${e.k}">${e.k === 'title' ? `<span class="tlcup">${CUP}</span>` : ''}${e.k === 'title' ? `<b>${esc(e.t.split(':')[0])}</b>:${esc(e.t.slice(e.t.indexOf(':') + 1))}` : esc(e.t)}</div>`).join('')}</div></div>`).join('')}</div></section>`;
}
const HIST_TABS = [['timeline', 'Timeline'], ['rules', 'Scoring & Lineups']];
function viewHistory(tab) { return `<div><h1>League History</h1><p class="sub">How the LNFFL got here: platforms, expansions, format and scoring changes, and every Larkybowl.</p></div><section>${tabLinks('history', HIST_TABS, tab)}</section>${tab === 'rules' ? viewRules() : viewTimeline()}`; }

/* ================= AWARDS VOTING & HALL OF FAME ================= */
/* Ballots live in the artifact's shared database: votes/<viewer id> = { awards: { <season>: {mvp, coy, roy, flop} }, hof: { <class>: [ids] } }.
   Everyone signed in can read the tallies; each person can only write their own ballot. */
const AW = { db: null, uid: null, ballots: [], ready: false, err: null, mine: null };
const AWARDS = [['mvp', 'Most Valuable Player', 'p'], ['roy', 'Rookie of the Year', 'p'], ['coy', 'Coach of the Year', 'c'], ['flop', 'Flop of the Year', 'f']];
const HOF_CLASS = String(CUR), HOF_MAX = 5, HOF_PCT = 0.75, HOF_MIN = 4;
let AW_Y = String(YEARS.filter(y => seasonDone(y)).slice(-1)[0]);
function awardCands(y, kind, key) {
  y = +y;
  if (kind === 'c') return Object.keys(STAND[y] || {}).map(f => fowner(f, y)).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).sort().map(n => [cslug(n), n]);
  if (kind === 'f') return Object.keys(STAND[y] || {}).filter(f => STAND[y][f].games).map(f => [f, fname(f, y)]).sort((a, b) => a[1].localeCompare(b[1]));
  const ps = Object.values(PBYYEAR[y] || {}).filter(a => key !== 'roy' || Math.min(...Object.keys(PSEAS[a.pid]).map(Number)) === y).sort((a, b) => b.pts - a.pts).slice(0, key === 'roy' ? 20 : 30);
  return ps.map(a => [a.pid, `${pname(a.pid)} (${posLabel(P[a.pid]?.pos)}, ${fmt(round1(a.pts))} pts)`]);
}
const awName = (kind, id, y) => kind === 'p' ? pname(id) : kind === 'c' ? (CO.by[id]?.name || id) : fname(id, +y);
const awLink = (kind, id, y) => kind === 'p' ? plink(id) : kind === 'c' ? clink(CO.by[id]?.name || id) : flink(id, +y);
const HOF_NOM = (() => {
  const pl = CAREER.filter(c => c.seasons >= 4).sort((a, b) => b.pts - a.pts).slice(0, 30).map(c => ({ id: 'p:' + c.pid, kind: 'p', ref: c.pid, name: pname(c.pid), line: `${posLabel(P[c.pid]?.pos)} · ${c.first}–${c.last} · ${fmt(round1(c.pts))} pts${ringsOf(c.pid)?.rings ? ` · ${ringsOf(c.pid).rings} ring${ringsOf(c.pid).rings > 1 ? 's' : ''}` : ''}` }));
  const co = CO.list.filter(c => c.seasons.length >= 5).sort((a, b) => b.champ - a.champ || b.pct - a.pct).map(c => ({ id: 'c:' + c.slug, kind: 'c', ref: c.slug, name: c.name, line: `Coach · ${c.seasons.length} seasons · ${c.w}-${c.l}${c.t ? '-' + c.t : ''} · ${c.champ} Larkybowl${c.champ === 1 ? '' : 's'}` }));
  return [...co, ...pl];
})();
function awTally() {
  const t = {}; for (const b of AW.ballots) for (const [y, a] of Object.entries(b.awards || {})) for (const [k, v] of Object.entries(a || {})) if (v) { const o = ((t[y] ||= {})[k] ||= {}); o[v] = (o[v] || 0) + 1; }
  const h = {}; for (const b of AW.ballots) for (const [c, ids] of Object.entries(b.hof || {})) { const o = h[c] ||= { n: 0, v: {} }; if (Array.isArray(ids) && ids.length) { o.n++; for (const id of ids.slice(0, HOF_MAX)) o.v[id] = (o.v[id] || 0) + 1; } }
  return { t, h };
}
function hofInductees() { const { h } = awTally(); const out = []; for (const [c, o] of Object.entries(h)) if (o.n >= HOF_MIN) for (const [id, n] of Object.entries(o.v)) if (n / o.n >= HOF_PCT) out.push({ id, cls: c, pct: n / o.n }); return out; }
async function awInit() {
  if (AW.started) return; AW.started = true;
  try { const use = window.claude?.use; if (!use) throw 0; const [db, user] = await Promise.all([use('db'), use('user')]); if (!db || !user) throw 0;
    AW.db = db; AW.uid = await user.id(); if (!AW.uid) throw 0;
    db.collection('votes').onSnapshot(s => { AW.ballots = s.docs.map(d => ({ id: d.id, ...(d.data() || {}) })); AW.mine = AW.ballots.find(b => b.id === AW.uid) || null; const first = !AW.ready; AW.ready = true; const h = location.hash; if (/^#awards/.test(h) && (first || AW.saved || !/^#awards(-vote)?$/.test(h))) { AW.saved = false; const y = scrollY; route(); scrollTo(0, y); } },
      e => { AW.err = e?.message || 'unavailable'; if (/^#awards/.test(location.hash)) route(); });
  } catch { AW.err = 'off'; if (/^#awards/.test(location.hash)) route(); }
}
async function awSave(patch, btn) {
  if (!AW.db || !AW.uid) return; const cur = AW.mine || {};
  const next = { awards: { ...(cur.awards || {}), ...(patch.awards || {}) }, hof: { ...(cur.hof || {}), ...(patch.hof || {}) }, at: Date.now() };
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  try { AW.saved = true; await AW.db.doc('votes/' + AW.uid).set(next); if (btn) btn.textContent = 'Saved'; }
  catch (e) { if (btn) { btn.disabled = false; btn.textContent = e?.code === 'not_granted' ? 'You can view but not vote here' : 'Could not save, try again'; } }
}
function awStatus() {
  if (AW.err === 'off') return `<p class="note banner">Voting works when the page is opened on claude.ai while signed in. You can still browse the candidates and the Hall of Fame here.</p>`;
  if (AW.err) return `<p class="note banner">Voting is unavailable right now (${esc(AW.err)}).</p>`;
  if (!AW.ready) return `<p class="note banner">Connecting to the ballot box…</p>`;
  return `<p class="note">${AW.ballots.length} ballot${AW.ballots.length === 1 ? '' : 's'} cast so far. Everyone who can open this page sees the totals, and your ballot can only be changed by you.</p>`;
}
function viewAwardsVote() {
  const ys = YEARS.filter(y => seasonDone(y)).map(String).reverse(); const mine = AW.mine?.awards?.[AW_Y] || {};
  return `<section><h2>${AW_Y} Season Awards Ballot</h2>${awStatus()}
  <div class="ctrl"><label>Season <select id="awy">${ys.map(y => `<option ${y === AW_Y ? 'selected' : ''}>${y}</option>`).join('')}</select></label></div>
  <div class="grid2 awballot">${AWARDS.map(([k, n, kind]) => `<label class="awq"><span class="divh">${n}</span><select data-aw="${k}"><option value="">No vote</option>${awardCands(AW_Y, kind, k).map(([id, nm]) => `<option value="${esc(id)}" ${mine[k] === id ? 'selected' : ''}>${esc(nm)}</option>`).join('')}</select></label>`).join('')}</div>
  <p><button type="button" class="tbtn" id="awsave" ${AW.db ? '' : 'disabled'}>${AW.mine?.awards?.[AW_Y] ? 'Update my ballot' : 'Cast my ballot'}</button></p>
  <p class="note">MVP lists the season's top 30 scorers; Rookie of the Year lists players in their first LNFFL season. Flop of the Year is for the franchise that most let everyone down.</p></section>
  <section><h2>${HOF_CLASS} Hall of Fame Ballot</h2><p class="note">Pick up to ${HOF_MAX}. A nominee goes in with ${HOF_PCT * 100}% of Hall of Fame ballots once at least ${HOF_MIN} people have voted. Nominees: coaches with 5+ seasons and the top 30 career scorers with 4+ seasons.</p>
  <div class="hofgrid">${HOF_NOM.filter(n => !hofInductees().some(i => i.id === n.id)).map(n => `<label class="hofn"><input type="checkbox" data-hof="${n.id}" ${(AW.mine?.hof?.[HOF_CLASS] || []).includes(n.id) ? 'checked' : ''} ${AW.db ? '' : 'disabled'}><span><b>${esc(n.name)}</b><br><span class="note">${esc(n.line)}</span></span></label>`).join('')}</div>
  <p><button type="button" class="tbtn" id="hofsave" ${AW.db ? '' : 'disabled'}>Save Hall of Fame ballot</button> <span class="note" id="hofcount"></span></p></section>`;
}
function viewAwardsResults() {
  const { t } = awTally(); const ys = Object.keys(t).sort().reverse();
  return `<section><h2>Award Results</h2>${awStatus()}${ys.length ? ys.map(y => `<h3 class="confh"><a href="#season-${y}">${y}</a></h3><div class="grid3">${AWARDS.map(([k, n, kind]) => { const o = t[y][k] || {}; const rows = Object.entries(o).sort((a, b) => b[1] - a[1]); const tot = rows.reduce((s, r) => s + r[1], 0);
    return `<div><div class="divh">${n}</div>${rows.length ? `<ol class="awres">${rows.slice(0, 5).map(([id, v], i) => `<li class="${i === 0 ? 'win' : ''}">${awLink(kind, id, y)} <span class="note">${v} vote${v > 1 ? 's' : ''} · ${Math.round(v / tot * 100)}%</span></li>`).join('')}</ol>` : '<p class="note">No votes yet.</p>'}</div>`; }).join('')}</div>`).join('') : '<p class="note">No ballots yet. Be the first on the Vote tab.</p>'}</section>`;
}
function viewHallOfFame() {
  const ind = hofInductees(); const { h } = awTally(); const cls = h[HOF_CLASS];
  const plaque = i => { const n = HOF_NOM.find(x => x.id === i.id); const [kind, ref] = i.id.split(':'); return `<div class="plaque"><div class="pcls">Class of ${i.cls}</div><div class="pname">${kind === 'p' ? plink(ref) : clink(CO.by[ref]?.name || ref)}</div><div class="note">${esc(n?.line || '')}</div><div class="note">${Math.round(i.pct * 100)}% of ballots</div></div>`; };
  return `<section><h2>Hall of Fame</h2>${awStatus()}${ind.length ? `<div class="plaques">${ind.map(plaque).join('')}</div>` : `<p class="note">Nobody has been inducted yet. The ${HOF_CLASS} class needs at least ${HOF_MIN} ballots and ${HOF_PCT * 100}% support.</p>`}</section>
  <section><h2>${HOF_CLASS} Voting So Far</h2>${cls ? table([{ h: 'Nominee', l: 1, v: r => r.name, f: r => r.kind === 'p' ? plink(r.ref) : clink(r.name) }, { h: 'Details', l: 1, v: r => r.line }, { h: 'Votes', v: r => cls.v[r.id] || 0 }, { h: 'Share', v: r => (cls.v[r.id] || 0) / cls.n, f: r => pctS((cls.v[r.id] || 0) / cls.n) }], HOF_NOM.filter(n => cls.v[n.id]), { sort: 2 }) + `<p class="note">${cls.n} Hall of Fame ballot${cls.n > 1 ? 's' : ''}.</p>` : '<p class="note">No Hall of Fame ballots yet.</p>'}</section>`;
}
const AW_TABS = [['vote', 'Vote'], ['results', 'Results'], ['hof', 'Hall of Fame']];
function viewAwards(tab) { awInit(); return `<div><h1>Awards &amp; Hall of Fame</h1><p class="sub">The league votes: season awards for every completed season, and a Hall of Fame for the LNFFL's greats.</p></div><section>${tabLinks('awards', AW_TABS, tab)}</section>${tab === 'results' ? viewAwardsResults() : tab === 'hof' ? viewHallOfFame() : viewAwardsVote()}`; }
function awardsAfter(tab) {
  if (tab !== 'vote') return;
  document.getElementById('awy').onchange = e => { AW_Y = e.target.value; route(); };
  document.getElementById('awsave').onclick = e => { const a = {}; document.querySelectorAll('[data-aw]').forEach(s => { if (s.value) a[s.dataset.aw] = s.value; }); awSave({ awards: { [AW_Y]: a } }, e.target); };
  const cnt = () => { const n = document.querySelectorAll('[data-hof]:checked').length; document.getElementById('hofcount').textContent = `${n} of ${HOF_MAX} picked`; document.querySelectorAll('[data-hof]').forEach(c => { if (!c.checked) c.disabled = !AW.db || n >= HOF_MAX; }); };
  document.querySelectorAll('[data-hof]').forEach(c => c.onchange = cnt); cnt();
  document.getElementById('hofsave').onclick = e => awSave({ hof: { [HOF_CLASS]: [...document.querySelectorAll('[data-hof]:checked')].map(c => c.dataset.hof) } }, e.target);
}
