/* ================= LIVE: LINEUP WATCH ================= */
/* The obvious lineup red flags only: starting players listed Out/IR/suspended, players on a bye, starters who didn't
   play, empty slots, and a top-12 player at his position left on the bench for someone who isn't close. */
const LW = (() => {
  const W = DB.watch || {}; if (!W.y || !W.inj) return null;
  const y = W.y, BAD = /^(Out|IR|Susp|Holdout)/, FLEX = ['RB', 'WR', 'TE'];
  const stat = (w, pid) => (W.inj[w] || {})[pid];
  const bye = (w, pid) => W.byes[P[pid]?.nfl] === w;
  const rows = PW.filter(r => r.y === y);
  /* points per game before a given week, from weeks the player actually played */
  const ppgBefore = w => { const m = {}; const seen = new Set();
    for (const r of rows) { if (r.w >= w || r.dnp) continue; const k = r.pid + '|' + r.w; if (seen.has(k)) continue; seen.add(k); const o = m[r.pid] ||= { s: 0, n: 0 }; o.s += r.pts; o.n++; }
    const rank = {}; const byPos = {};
    for (const [pid, o] of Object.entries(m)) if (o.n >= 3) (byPos[P[pid]?.pos] ||= []).push([pid, o.s / o.n]);
    for (const l of Object.values(byPos)) l.sort((a, b) => b[1] - a[1]).forEach(([pid, v], i) => rank[pid] = { r: i + 1, ppg: v });
    return rank; };
  const ranks = {};
  const rankAt = w => ranks[w] ||= ppgBefore(w);
  /* starters a benched player could have replaced without breaking the lineup rules */
  const swappable = (bpos, starters) => starters.filter(s => { const sp = P[s.pid]?.pos;
    if (bpos === 'QB') return sp === 'QB';
    if (!FLEX.includes(bpos) || !FLEX.includes(sp)) return false;
    return sp === bpos || starters.filter(x => P[x.pid]?.pos === sp).length > 1; });
  const flags = [];
  const add = (w, fid, kind, pid, detail, extra) => flags.push({ w, fid, kind, pid, detail, ...extra });
  /* completed weeks */
  const weeks = [...new Set(G.filter(g => g.y === y).map(g => g.w))].sort((a, b) => a - b);
  for (const w of weeks) {
    const rk = rankAt(w); const teams = new Set(G.filter(g => g.y === y && g.w === w).flatMap(g => [g.a, g.b]));
    for (const fid of teams) {
      const mine = rows.filter(r => r.w === w && r.fid === fid); const st = mine.filter(r => r.st == 1), bn = mine.filter(r => r.st != 1);
      if (st.length < 9) add(w, fid, 'empty', null, st.length ? `${9 - st.length} empty slot${9 - st.length > 1 ? 's' : ''}` : 'No lineup at all');
      for (const s of st) { const sx = stat(w, s.pid);
        if (sx && BAD.test(sx[0]) && s.pts === 0) add(w, fid, 'out', s.pid, `${sx[0]}${sx[1] ? ' (' + sx[1].toLowerCase() + ')' : ''}`);
        else if (bye(w, s.pid) && (s.dnp || s.pts === 0)) add(w, fid, 'bye', s.pid, 'On a bye'); /* team is today's team, so only trust it when he didn't score */
        else if (s.dnp) add(w, fid, 'dnp', s.pid, "Didn't play"); }
      for (const b of bn) { const bp = P[b.pid]?.pos; const br = rk[b.pid]; if (!br || br.r > 12 || !['QB', ...FLEX].includes(bp)) continue;
        const bx = stat(w, b.pid); if ((bx && BAD.test(bx[0])) || b.dnp) continue;
        const cand = swappable(bp, st).filter(s => !(rk[s.pid] && rk[s.pid].r <= 36)).sort((a, c) => a.pts - c.pts)[0];
        if (cand && b.pts >= cand.pts + 10) add(w, fid, 'bench', b.pid, `${posLabel(bp)}${br.r} benched for ${pname(cand.pid)} (${rk[cand.pid] ? posLabel(P[cand.pid]?.pos) + rk[cand.pid].r : 'unranked'})`, { other: cand.pid, gain: round1(b.pts - cand.pts) }); }
    }
  }
  /* next week, from the lineups as they stood when the data was pulled */
  const now = []; const cw = W.cw;
  if (cw) { const rk = rankAt(cw);
    for (const [fid, [st, bn]] of Object.entries(W.lineups)) {
      if (!st.length) { now.push({ fid, kind: 'nolineup', detail: 'No lineup submitted yet' }); continue; }
      if (st.length < 9) now.push({ fid, kind: 'empty', detail: `${9 - st.length} empty slot${9 - st.length > 1 ? 's' : ''}` });
      const S = st.map(pid => ({ pid, pts: W.proj[pid] || 0 }));
      for (const s of S) { const sx = stat(cw, s.pid);
        if (sx && BAD.test(sx[0])) now.push({ fid, kind: 'out', pid: s.pid, detail: `${sx[0]}${sx[1] ? ' (' + sx[1].toLowerCase() + ')' : ''}` });
        else if (bye(cw, s.pid)) now.push({ fid, kind: 'bye', pid: s.pid, detail: 'On a bye' });
        else if (sx && /^Doubt/.test(sx[0])) now.push({ fid, kind: 'doubt', pid: s.pid, detail: `Doubtful${sx[1] ? ' (' + sx[1].toLowerCase() + ')' : ''}` }); }
      for (const pid of bn) { const bp = P[pid]?.pos; const br = rk[pid]; if (!br || br.r > 12 || !['QB', ...FLEX].includes(bp)) continue;
        const bx = stat(cw, pid); if ((bx && BAD.test(bx[0])) || bye(cw, pid)) continue;
        const cand = swappable(bp, S).filter(s => !(rk[s.pid] && rk[s.pid].r <= 36)).sort((a, c) => a.pts - c.pts)[0];
        if (cand && (W.proj[pid] || 0) >= cand.pts + 8) now.push({ fid, kind: 'bench', pid, detail: `${posLabel(bp)}${br.r}, projected ${fmt(W.proj[pid])}, benched for ${pname(cand.pid)} (projected ${fmt(cand.pts)})` }); }
    } }
  return { y, cw, flags, now, pulled: W.pulled };
})();
const LW_KIND = { out: ['Started an Out/IR player', 'fe'], bye: ['Started a player on a bye', 'fe'], dnp: ["Starter didn't play", 'fq'], empty: ['Empty lineup slot', 'fe'], bench: ['Top-12 player benched', 'fq'], doubt: ['Starting a Doubtful player', 'fq'], nolineup: ['No lineup yet', 'fn'] };
function viewWatch() {
  if (!LW) return `<section><h2>Lineup Watch</h2><p class="note">No injury data for this season yet. It arrives with the next update.</p></section>`;
  const y = LW.y, rec = f => PIC.S[f] ? `${PIC.S[f].w}-${PIC.S[f].l}${PIC.S[f].t ? '-' + PIC.S[f].t : ''}` : '';
  const seed = f => { const o = PIC.out[PIC.conf(f)]?.order || []; const i = o.indexOf(f); return i < 0 ? '' : i < 7 ? `${PIC.conf(f)} ${i + 1}` : 'Out of a spot'; };
  const chip = k => `<span class="pflag f${LW_KIND[k][1].slice(1)} lwk">${LW_KIND[k][0]}</span>`;
  const coach = f => esc(fowner(f, y) || '');
  /* this week */
  const byTeam = {}; for (const n of LW.now) (byTeam[n.fid] ||= []).push(n);
  const serious = Object.entries(byTeam).filter(([, l]) => l.some(n => n.kind !== 'nolineup'));
  const pending = Object.entries(byTeam).filter(([, l]) => l.every(n => n.kind === 'nolineup')).map(([f]) => f);
  const nowHTML = LW.cw ? `<section><h2>Week ${LW.cw}: Lineups as They Stand</h2><p class="note">Checked ${LW.pulled ? new Date(LW.pulled).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + ' UK' : 'at the last update'} against the NFL injury report, bye weeks and MFL's projections. Managers can still change lineups until each game kicks off.</p>
    ${serious.length ? `<div class="tw"><table><thead><tr><th class="ns l">Franchise</th><th class="ns l">Coach</th><th class="ns">Record</th><th class="ns l">Seed</th><th class="ns l">Red flags</th></tr></thead><tbody>${serious.sort((a, b) => b[1].length - a[1].length).map(([f, l]) => `<tr><td class="l">${flink(f, y)}</td><td class="l">${coach(f)}</td><td>${rec(f)}</td><td class="l">${seed(f)}</td><td class="l lwcell">${l.filter(n => n.kind !== 'nolineup').map(n => `<div>${chip(n.kind)} ${n.pid ? plink(n.pid) + ' · ' : ''}${esc(n.detail)}</div>`).join('')}</td></tr>`).join('')}</tbody></table></div>` : '<p>No red flags in the lineups submitted so far.</p>'}
    ${pending.length ? `<p class="note">No lineup submitted yet: ${pending.map(f => esc(fname(f, y))).join(', ')}.</p>` : ''}</section>` : '';
  /* season */
  const T = {}; for (const f of LW.flags) { const o = T[f.fid] ||= { fid: f.fid, out: 0, bye: 0, dnp: 0, empty: 0, bench: 0 }; o[f.kind] += f.kind === 'empty' ? (f.detail.startsWith('No lineup') ? 9 : +f.detail[0]) : 1; }
  const list = Object.values(T).map(o => ({ ...o, total: o.out + o.bye + o.dnp + o.empty + o.bench }));
  return `<section><h2>Lineup Watch</h2><p class="note">Only the obvious ones: starting a player listed Out, on IR or suspended, starting someone on a bye, a starter who didn't play, an empty slot, or a top-12 player at his position left on the bench for a starter ranked outside the top 36 when he would have scored 10+ more. Rankings use points per game before that week (3 games minimum). Injury status is the NFL report going into each week.</p></section>
  ${nowHTML}
  <section><h2>${y} Red Flags by Team</h2>${table([
    { h: 'Franchise', l: 1, v: r => fname(r.fid, y), f: r => flink(r.fid, y) }, { h: 'Coach', l: 1, v: r => fowner(r.fid, y) || '' }, { h: 'Record', l: 1, v: r => PIC.S[r.fid] ? PIC.P(r.fid) : 0, f: r => rec(r.fid) }, { h: 'Seed', l: 1, v: r => seed(r.fid) },
    { h: 'Out/IR', v: r => r.out, tip: 'Started a player listed Out, IR or suspended' }, { h: 'Bye', v: r => r.bye }, { h: "Didn't play", v: r => r.dnp }, { h: 'Empty', v: r => r.empty, tip: 'Empty lineup slots' }, { h: 'Top-12 benched', v: r => r.bench }, { h: 'Total', v: r => r.total }
  ], list, { sort: 9 })}</section>
  <section><h2>Every Flag</h2>${table([
    { h: 'Wk', v: r => r.w }, { h: 'Franchise', l: 1, v: r => fname(r.fid, y), f: r => flink(r.fid, y) }, { h: 'Flag', l: 1, v: r => LW_KIND[r.kind][0], f: r => chip(r.kind) },
    { h: 'Player', l: 1, v: r => r.pid ? pname(r.pid) : '', f: r => r.pid ? plink(r.pid) : '' }, { h: 'Detail', l: 1, v: r => r.detail }, { h: 'Pts lost', v: r => r.gain || 0, f: r => r.gain ? '+' + fmt(r.gain) : '', tip: 'For a benched top-12 player: how many more he scored than the starter' }
  ], LW.flags, { sort: 0 })}</section>`;
}
