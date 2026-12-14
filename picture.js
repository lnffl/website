/* ================= LIVE: PLAYOFF PICTURE (LNFFL rule book tiebreakers, split by conference) ================= */
const PIC = (() => {
  const y = CUR, teams = Object.keys(F).filter(f => F[f][y]);
  const div = f => F[f][y].div, conf = f => confOf(f, y);
  const S = {}; for (const f of teams) S[f] = { fid: f, w: 0, l: 0, t: 0, pf: 0, dw: 0, dl: 0, dt: 0, cw: 0, cl: 0, ct: 0, opp: [], gl: [], rem: 0 };
  const h2h = {}; const k2 = (a, b) => a + '|' + b;
  for (const g of G) { if (g.y !== y || g.t !== 'R') continue;
    for (const [me, op, pf, pa] of [[g.a, g.b, g.pa, g.pb], [g.b, g.a, g.pb, g.pa]]) { const s = S[me]; if (!s) continue; const r = pf > pa ? 'w' : pf < pa ? 'l' : 't';
      s[r]++; s.pf += pf; s.opp.push(op); s.gl.push([op, r]); if (div(me) === div(op)) s['d' + r]++; if (conf(me) === conf(op)) s['c' + r]++;
      const h = h2h[k2(me, op)] ||= { w: 0, l: 0, t: 0 }; h[r]++; } }
  for (const s of SCHED) { if (S[s.a]) S[s.a].rem++; if (S[s.b]) S[s.b].rem++; }
  const pct = (w, l, t) => w + l + t ? (w + t / 2) / (w + l + t) : 0;
  const P = f => pct(S[f].w, S[f].l, S[f].t), DP = f => pct(S[f].dw, S[f].dl, S[f].dt), CP = f => pct(S[f].cw, S[f].cl, S[f].ct);
  const SOS = f => { const o = S[f].opp; let w = 0, n = 0; for (const x of o) { w += S[x].w + S[x].t / 2; n += S[x].w + S[x].l + S[x].t; } return n ? w / n : 0; };
  const H2H = (f, group) => { let w = 0, l = 0, t = 0; for (const o of group) if (o !== f) { const h = h2h[k2(f, o)]; if (h) { w += h.w; l += h.l; t += h.t; } } return { w, l, t, n: w + l + t, p: pct(w, l, t) }; };
  const coin = f => -mflRank(y, f); /* the rule book's coin toss: MFL's own standings order stands in for it */
  /* pick the top club of a tied group; returns [club, reason] */
  const best = (group, steps) => { let g = group.slice();
    for (let i = 0; i < steps.length; i++) { const [name, fn, only] = steps[i]; if (only && !only(g)) continue;
      const vals = g.map(f => [f, fn(f, g)]); const top = Math.max(...vals.map(v => v[1])); const keep = vals.filter(v => v[1] >= top - 1e-9).map(v => v[0]);
      if (keep.length === 1) return [keep[0], name];
      if (keep.length < g.length) { g = keep; if (g.length === 2 && group.length > 2) return best(g, steps.twoClub || steps); }
    }
    return [g.slice().sort((a, b) => coin(b) - coin(a))[0], 'MFL order (coin toss)']; };
  /* record in games against opponents every tied club has played (each club needs at least 4 such games) */
  const commonOpp = g => { const sets = g.map(f => new Set(S[f].opp)); return [...sets[0]].filter(o => !g.includes(o) && sets.every(s => s.has(o))); };
  const COMMON = (f, g) => { const c = new Set(commonOpp(g)); const gl = S[f].gl.filter(([o]) => c.has(o)); return gl.length ? pct(gl.filter(x => x[1] === 'w').length, gl.filter(x => x[1] === 'l').length, gl.filter(x => x[1] === 't').length) : 0; };
  const commonOK = g => { const c = new Set(commonOpp(g)); return g.every(f => S[f].gl.filter(([o]) => c.has(o)).length >= 4); };
  /* strength of victory: combined record of the clubs beaten */
  const SOV = f => { let w = 0, n = 0; for (const [o, r] of S[f].gl) if (r === 'w') { w += S[o].w + S[o].t / 2; n += S[o].w + S[o].l + S[o].t; } return n ? w / n : 0; };
  const PF = f => S[f].pf;
  const divSteps2 = [['head-to-head', (f, g) => H2H(f, g).p], ['division record', DP], ['record in common games', COMMON, commonOK], ['conference record', CP], ['strength of victory', SOV], ['strength of schedule', SOS], ['points scored', PF]];
  const divSteps3 = Object.assign([['head-to-head among the tied clubs', (f, g) => H2H(f, g).p], ...divSteps2.slice(1)], { twoClub: divSteps2 });
  const wcSteps2 = [['head-to-head', (f, g) => H2H(f, g).p, g => g.every(f => H2H(f, g).n > 0)], ['division record', DP, g => g.every(f => div(f) === div(g[0]))], ['conference record', CP], ['record in common games', COMMON, commonOK], ['strength of victory', SOV], ['strength of schedule', SOS], ['points scored', PF]];
  const sweep = (f, g) => { const o = g.filter(x => x !== f); const beat = o.every(x => (h2h[k2(f, x)]?.w || 0) > 0 && !(h2h[k2(f, x)]?.l)); const lost = o.every(x => (h2h[k2(f, x)]?.l || 0) > 0 && !(h2h[k2(f, x)]?.w)); return beat ? 1 : lost ? -1 : 0; };
  const wcSteps3 = Object.assign([['head-to-head sweep', sweep], ...wcSteps2.slice(1)], { twoClub: wcSteps2 });
  const orderBy = (list, pickFn) => { const out = [], why = {}; let rest = list.slice();
    while (rest.length) { const top = Math.max(...rest.map(P)); const tied = rest.filter(f => P(f) >= top - 1e-9);
      if (tied.length === 1) { out.push(tied[0]); rest = rest.filter(f => f !== tied[0]); continue; }
      const [w, reason] = pickFn(tied); why[w] = { reason, over: tied.filter(f => f !== w) }; out.push(w); rest = rest.filter(f => f !== w); }
    return { out, why }; };
  const divTie = g => best(g, g.length > 2 ? divSteps3 : divSteps2);
  const divs = {}; for (const f of teams) (divs[div(f)] ||= []).push(f);
  const divOrder = {}, divWhy = {}; for (const [d, l] of Object.entries(divs)) { const r = orderBy(l, divTie); divOrder[d] = r.out; Object.assign(divWhy, r.why); }
  const rankInDiv = f => divOrder[div(f)].indexOf(f);
  /* clubs from different divisions: keep only the top-ranked club per division, then the wild card steps */
  const crossTie = g => { const byDiv = {}; for (const f of g) { const d = div(f); if (!byDiv[d] || rankInDiv(f) < rankInDiv(byDiv[d])) byDiv[d] = f; }
    const g2 = Object.values(byDiv); if (g2.length === 1) return [g2[0], 'division tiebreaker'];
    return best(g2, g2.length > 2 ? wcSteps3 : wcSteps2); };
  const out = {};
  for (const c of ['AFC', 'NFC']) {
    const cl = teams.filter(f => conf(f) === c); const champs = Object.entries(divOrder).filter(([d, l]) => conf(l[0]) === c).map(([, l]) => l[0]);
    const seedsDiv = orderBy(champs, crossTie); const others = cl.filter(f => !champs.includes(f)); const wc = orderBy(others, crossTie);
    const order = [...seedsDiv.out, ...wc.out]; const why = { ...seedsDiv.why, ...wc.why };
    /* clinching and elimination: safe bounds only (a team's worst case against every rival's best case) */
    const maxW = f => S[f].w + S[f].t / 2 + S[f].rem, minW = f => S[f].w + S[f].t / 2;
    const divOut = f => divs[div(f)].some(x => x !== f && minW(x) > maxW(f));
    const flag = f => { if (!SCHED.length) { const i = order.indexOf(f); return i === 0 ? 'z' : i < 4 ? 'y' : i < 7 ? 'x' : 'e'; } /* season over: the final seeds decide, tiebreakers included */
      const rivals = cl.filter(x => x !== f), drv = rivals.filter(x => div(x) === div(f));
      if (rivals.every(x => maxW(x) < minW(f))) return 'z';
      if (drv.every(x => maxW(x) < minW(f))) return 'y';
      if (rivals.filter(x => maxW(x) >= minW(f)).length < 4) return 'x'; /* at worst 4th in the conference, so at worst the 3rd wild card */
      if (divOut(f) && rivals.filter(x => minW(x) > maxW(f)).length >= 7) return 'e'; /* can't win the division and 7 clubs are already out of reach, at least 3 of them not division winners */
      return ''; };
    out[c] = { order, why, flag, divOut, cl };
  }
  return { S, out, P, DP, CP, SOS, SOV, H2H, div, conf, divWhy, divOrder };
})();
const FLAG = { z: ['z', 'Clinched the No. 1 seed and the bye'], y: ['y', 'Clinched the division'], x: ['x', 'Clinched a playoff spot'], e: ['e', 'Eliminated'] };
const p3 = v => v.toFixed(3).replace(/^0/, '');
function viewPicture() {
  const odds = SIM.res || runSim(2000); const od = Object.fromEntries(odds.map(r => [r.fid, r]));
  const rec = s => `${s.w}-${s.l}${s.t ? '-' + s.t : ''}`, drec = s => `${s.dw}-${s.dl}${s.dt ? '-' + s.dt : ''}`, crec = s => `${s.cw}-${s.cl}${s.ct ? '-' + s.ct : ''}`;
  const tag = f => { const fl = PIC.out[PIC.conf(f)].flag(f); return fl ? ` <span class="pflag f${fl}" title="${FLAG[fl][1]}">${fl}</span>` : ''; };
  const whyTxt = (f, c) => { const w = PIC.out[c].why[f] || PIC.divWhy[f]; return w ? `<div class="note">Ahead of ${w.over.map(o => esc(fname(o, CUR))).join(', ')} on ${esc(w.reason)}</div>` : ''; };
  const conf = c => { const { order } = PIC.out[c]; const seven = order.slice(0, 7), hunt = order.slice(7);
    const cut = PIC.S[order[6]], gb = f => { const s = PIC.S[f]; return ((cut.w - s.w) + (s.l - cut.l)) / 2; };
    const row = (f, i) => { const s = PIC.S[f]; const o = od[f];
      return `<tr class="${i === 0 ? 'champ' : ''}"><td>${i + 1}</td><td class="l">${flink(f, CUR)}${tag(f)}${whyTxt(f, c)}</td><td class="l">${esc(PIC.div(f) || '')}</td><td>${rec(s)}</td><td>${drec(s)}</td><td>${crec(s)}</td><td>${fmt(round1(s.pf))}</td><td>${p3(PIC.SOV(f))}</td><td>${p3(PIC.SOS(f))}</td><td>${o ? pctS(o.po) : ''}</td></tr>`; };
    const head = `<thead><tr><th class="ns">Seed</th><th class="ns l">Franchise</th><th class="ns l">Division</th><th class="ns">W-L-T</th><th class="ns">Div</th><th class="ns">Conf</th><th class="ns">PF</th><th class="ns" title="Strength of victory: combined win % of the teams beaten">SOV</th><th class="ns" title="Strength of schedule: combined win % of all opponents">SOS</th><th class="ns">Playoff odds</th></tr></thead>`;
    const m = (a, b) => `<div class="game"><div><span><small>${a}</small>${flink(order[a - 1], CUR)}</span><span>${rec(PIC.S[order[a - 1]])}</span></div><div><span><small>${b}</small>${flink(order[b - 1], CUR)}</span><span>${rec(PIC.S[order[b - 1]])}</span></div></div>`;
    return `<section><h2>${c} Playoff Picture</h2>
    <div><div class="divh">Division leaders</div><div class="tw"><table>${head}<tbody>${seven.slice(0, 4).map(row).join('')}</tbody></table></div>
      <div class="divh" style="margin-top:12px">Wild cards</div><div class="tw"><table>${head}<tbody>${seven.slice(4).map((f, i) => row(f, i + 4)).join('')}</tbody></table></div></div>
    <div class="grid2" style="margin-top:14px"><div><div class="divh">${SCHED.length ? 'If the season ended today' : 'Wild card round'}</div><div class="mgrid pmatch"><div class="game"><div><span><small>1</small>${flink(order[0], CUR)}</span><span>Bye</span></div></div>${m(2, 7)}${m(3, 6)}${m(4, 5)}</div>
      </div><div><div class="divh">In the hunt</div><div class="tw"><table><thead><tr><th class="ns l">Franchise</th><th class="ns">W-L-T</th><th class="ns" title="Games behind the 7th seed">GB</th><th class="ns">SOV</th><th class="ns">SOS</th><th class="ns">Odds</th></tr></thead><tbody>${hunt.map(f => `<tr><td class="l">${flink(f, CUR)}${tag(f)}</td><td>${rec(PIC.S[f])}</td><td>${gb(f) <= 0 ? '–' : gb(f).toFixed(1).replace('.0', '')}</td><td>${p3(PIC.SOV(f))}</td><td>${p3(PIC.SOS(f))}</td><td>${od[f] ? pctS(od[f].po) : ''}</td></tr>`).join('')}</tbody></table></div></div></div></section>`; };
  return `<section><h2>${CUR} Playoff Picture</h2><p class="note">${SCHED.length ? `Where every team would be seeded if the regular season ended today, after week ${LASTW} of ${LASTREG}.` : `The regular season is over: these are the final seeds under the league's tiebreakers, and the playoff field.`} Seven teams per conference go through: the four division winners take seeds 1–4, and the next three take the wild cards. Ties are broken with the league's current tiebreakers:</p>
  <ul class="note tbl"><li>Teams are ordered by overall win %, then ties are broken in order.</li><li><b>Within a division:</b> head-to-head, division record, record in common games (at least 4), conference record, strength of victory, strength of schedule, points scored.</li><li><b>Wild cards:</b> only the top club from each division can be compared. Then head-to-head (a sweep when three or more are tied), division record (only when the tied clubs share a division), conference record, record in common games (at least 4), strength of victory, strength of schedule, points scored.</li><li>MFL's own standings order stands in for the coin flip.</li></ul>
  <p class="note legend">${Object.values(FLAG).map(([k, t]) => `<span><span class="pflag f${k}">${k}</span> ${t}</span>`).join('')}</p>
  <p class="note">A team is only marked clinched or eliminated once no combination of the remaining results could change it. Playoff odds come from the simulator.</p></section>
  ${conf('AFC')}${conf('NFC')}`;
}
