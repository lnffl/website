  /*RB-EXTRA: records added Dec 2026 (MFL History parity) */
  const divOf = (f, y) => F[f]?.[y]?.div || null;
  const regDone = y => y !== LIVE || !(DB.schedule || []).some(s => s[0] === y);
  const recS = (w, l, t) => `${w}-${l}${t ? '-' + t : ''}`;
  const wp = (w, l, t) => (w + l + t) ? (w + t / 2) / (w + l + t) : 0;
  add(S, 'Most Ties', SD, r => r.t, { ...sopt, fmt: int });
  add(S, 'Season Win Percent', SD, r => (r.w + r.t / 2) / r.g, { ...sopt, fmt: dec3, alt: 'Lowest', ctx: r => `${r.y} · ${recS(r.w, r.l, r.t)}` });
  add(L, 'Most Ties', CA, r => r.t, { fmt: int });
  add(L, 'Points per Game', CA.filter(r => r.g >= 28), r => r.pf / r.g, { fmt: dec1, alt: 'Lowest', note: 'Regular season, min. 28 games' });
  { const ps = {}; for (const r of SEAS.filter(r => r.done || regDone(r.y))) { const o = ps[r.fid] ||= { fid: r.fid, pf: 0, n: 0 }; o.pf += r.pf; o.n++; }
    add(L, 'Points per Season', Object.values(ps), r => r.pf / r.n, { fmt: dec1, alt: 'Lowest', note: 'Regular season, seasons with the regular season finished', ctx: r => `${r.n} season${r.n > 1 ? 's' : ''}` }); }
  add(PO, 'Playoff Win Percent', CA.filter(r => r.pw + r.pl >= 3), r => r.pw / (r.pw + r.pl), { fmt: dec3, alt: 'Lowest', note: 'Min. 3 playoff games', ctx: r => recS(r.pw, r.pl, 0) });
  add(PO, 'Playoff Points per Game', CA.filter(r => r.pw + r.pl >= 3), r => r.ppf / (r.pw + r.pl), { fmt: dec1, alt: 'Lowest', note: 'Min. 3 playoff games', ctx: r => `${r.pw + r.pl} games` });
  add(PO, 'Playoff Points per Appearance', CA.filter(r => r.po >= 1), r => r.ppf / r.po, { fmt: dec1, alt: 'Lowest', ctx: r => `${r.po} appearance${r.po > 1 ? 's' : ''}` });
  { const sd = {}; for (const y of YEARS) { const seen = {}; for (const br of BR[y] || []) for (const rd of br.rounds) for (const g of rd.games) for (const s of [g.h, g.a]) if (s && s.seed && s.f && seen[s.f] == null) seen[s.f] = s.seed;
      for (const [f, s] of Object.entries(seen)) { const o = sd[f] ||= { fid: f, n: 0, sum: 0 }; o.n++; o.sum += s; } }
    add(PO, 'Average Playoff Seed', Object.values(sd).filter(r => r.n >= 2), r => -r.sum / r.n, { fmt: x => (-x).toFixed(1), alt: 'Worst', ctx: r => `${r.n} appearances`, note: 'Min. 2 playoff appearances' }); }
  /* division and conference splits (regular season) */
  const SP = 'Splits';
  { const car = {}, sea = {};
    for (const g of G) { if (g.t !== 'R') continue;
      for (const f of [g.a, g.b]) { const s = side(g, f), o = s.opp, r = s.pf > s.pa ? 'w' : s.pf < s.pa ? 'l' : 't';
        const dv = divOf(f, g.y) && divOf(f, g.y) === divOf(o, g.y), cf = confOf(f, g.y) && confOf(f, g.y) === confOf(o, g.y);
        const c = car[f] ||= { fid: f, dw: 0, dl: 0, dt: 0, dpf: 0, cw: 0, cl: 0, ct: 0, cpf: 0 };
        const z = sea[f + '|' + g.y] ||= { fid: f, y: g.y, dw: 0, dl: 0, dt: 0, nw: 0, nl: 0, nt: 0 };
        if (dv) { c['d' + r]++; c.dpf += s.pf; z['d' + r]++; } else if (divOf(f, g.y)) z['n' + r]++;
        if (cf) { c['c' + r]++; c.cpf += s.pf; } } }
    const C = Object.values(car), Z = Object.values(sea).filter(z => regDone(z.y));
    const dg = r => r.dw + r.dl + r.dt, cg = r => r.cw + r.cl + r.ct;
    add(SP, 'Division Win Percent', C.filter(r => dg(r) >= 12), r => wp(r.dw, r.dl, r.dt), { fmt: dec3, alt: 'Lowest', ctx: r => recS(r.dw, r.dl, r.dt), note: 'Career, min. 12 division games' });
    add(SP, 'Division Wins', C, r => r.dw, { fmt: int, alt: 'Fewest', ctx: r => recS(r.dw, r.dl, r.dt) });
    add(SP, 'Division Losses', C, r => r.dl, { fmt: int, alt: 'Fewest', ctx: r => recS(r.dw, r.dl, r.dt) });
    add(SP, 'Division Ties', C, r => r.dt, { fmt: int });
    add(SP, 'Division Points', C, r => r.dpf, { fmt: dec1, ctx: r => `${dg(r)} games` });
    add(SP, 'Conference Win Percent', C.filter(r => cg(r) >= 12), r => wp(r.cw, r.cl, r.ct), { fmt: dec3, alt: 'Lowest', ctx: r => recS(r.cw, r.cl, r.ct), note: 'Career, min. 12 conference games (division games included), 2014 on' });
    add(SP, 'Conference Wins', C, r => r.cw, { fmt: int, alt: 'Fewest', ctx: r => recS(r.cw, r.cl, r.ct) });
    add(SP, 'Conference Losses', C, r => r.cl, { fmt: int, alt: 'Fewest', ctx: r => recS(r.cw, r.cl, r.ct) });
    add(SP, 'Conference Ties', C, r => r.ct, { fmt: int });
    add(SP, 'Conference Points', C, r => r.cpf, { fmt: dec1, ctx: r => `${cg(r)} games` });
    add(SP, 'Season Division Win Percent', Z.filter(z => z.dw + z.dl + z.dt >= 4), z => wp(z.dw, z.dl, z.dt), { fmt: dec3, alt: 'Lowest', ctx: z => `${z.y} · ${recS(z.dw, z.dl, z.dt)}` });
    add(SP, 'Season Non-Division Win Percent', Z.filter(z => z.nw + z.nl + z.nt >= 4), z => wp(z.nw, z.nl, z.nt), { fmt: dec3, alt: 'Lowest', ctx: z => `${z.y} · ${recS(z.nw, z.nl, z.nt)}` }); }
  /* streaks inside one season, and to start or end a season */
  { const runs = [];
    for (const [f, list] of Object.entries(regGL)) { const by = {}; for (const x of list) (by[x.y] ||= []).push(x);
      for (const [yy, l] of Object.entries(by)) { const y = +yy; l.sort((a, b) => a.w - b.w);
        const best = test => { let b = { n: 0 }, cur = 0, from = null; for (const x of l) { if (test(x)) { if (!cur) from = x; cur++; if (cur > b.n) b = { n: cur, from, to: x }; } else cur = 0; } return b; };
        const lead = test => { let n = 0; for (const x of l) { if (test(x)) n++; else break; } return n; };
        const tail = test => { let n = 0; for (let i = l.length - 1; i >= 0; i--) { if (test(l[i])) n++; else break; } return n; };
        const W = x => x.m > 0, Lz = x => x.m < 0, bw = best(W), bl = best(Lz);
        runs.push({ fid: f, y, bw, bl, ws: lead(W), ls: lead(Lz), we: regDone(y) ? tail(W) : 0, le: regDone(y) ? tail(Lz) : 0, last: l[l.length - 1].w }); } }
    const g_ = x => `${x} games`, wk = b => b.from.w === b.to.w ? `wk ${b.from.w}` : `wks ${b.from.w}–${b.to.w}`;
    const NEW = [
      ['Win Streak (One Season)', runs.filter(r => r.bw.n), r => r.bw.n, r => `${r.y} · ${wk(r.bw)}`],
      ['Loss Streak (One Season)', runs.filter(r => r.bl.n), r => r.bl.n, r => `${r.y} · ${wk(r.bl)}`],
      ['Win Streak to Start a Season', runs.filter(r => r.ws), r => r.ws, r => `${r.y}`],
      ['Loss Streak to Start a Season', runs.filter(r => r.ls), r => r.ls, r => `${r.y}`],
      ['Win Streak to End a Season', runs.filter(r => r.we), r => r.we, r => `${r.y}`],
      ['Loss Streak to End a Season', runs.filter(r => r.le), r => r.le, r => `${r.y}`]];
    const at = R.findIndex(r => r.cat === ST && r.title === 'Loss Streak (Multi-Season)') + 1;
    R.splice(at, 0, ...NEW.map(([title, rows, v, ctx]) => ({ cat: ST, title, rows, v, fmt: g_, ctx, note: 'Regular season. In double-header weeks the two games count in the order MFL lists them.' }))); }
  /* bench scores */
  { const bench = PW.filter(r => !r.st && !r.dnp);
    add(RO, 'Top Bench Score', bench, r => r.pts, { fmt: dec1, ctx: r => `${r.y} wk ${r.w} · ${plink(r.pid)}`, note: 'Most points by a player left on the bench' });
    for (const p of POS) add(RO, `${p === 'PK' ? 'K' : p === 'Def' ? 'DEF' : p} Top Bench Score`, bench.filter(r => P[r.pid]?.pos === p), r => r.pts, { fmt: dec1, ctx: r => `${r.y} wk ${r.w} · ${plink(r.pid)}` }); }
  /*RB-EXTRA-END*/
