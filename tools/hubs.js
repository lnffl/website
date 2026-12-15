/* ================= SITE MAP: one menu item per topic, each a hub of tabs ================= */
/* Every stat lives in one hub. Existing pages keep their own #links (old links still work); a hub wraps them
   with its own title and tab bar, and drops the page's old Fact Book / Insights tab bars. */
const HUBS = [
  { id: 'live', own: true, title: `${CUR} Live`, tabs: [['live-picture', 'Playoff Picture', 'Standings and seeds as they stand'], ['live-preview', 'Matchup Preview', "This week's games by the numbers"], ['live-watch', 'Lineup Watch', 'Injured, bye-week and benched starters'], ['live-sim', 'Playoff Simulator', 'Odds for every team; pick the winners'], ['live-recap', 'Weekly Recap', 'Ready to paste into the group chat'], ['live-onthisday', 'On This Day', 'This week in past seasons'], ['live-dates', 'Important Dates', 'Key dates for the season']] },
  { id: 'betting', own: true, title: 'Odds', tabs: [['betting-outright', 'Larkybowl', 'Outright winner, final pairing, winning seed'], ['betting-conference', 'Conference Champions', 'AFC and NFC winners'], ['betting-division', 'Division Winners', 'All eight divisions'], ['betting-playoffs', 'Playoff Places', 'To make the playoffs, top seed'], ['betting-week', 'This Week', 'Match odds, handicap and total points']] },
  { id: 'playoffs', title: 'Playoffs', sub: 'Every Larkybowl, every bracket and every playoff record in one place.', tabs: [['larkybowls', 'Larkybowl History', 'Every final, its MVP and every ring'], ['larkybowl-stats', 'Larkybowl Stats', 'Records, champions, droughts and near misses'], ['playoffs-brackets', 'Brackets', 'Every season\'s playoff bracket'], ['rb-playoffs', 'Playoff Records', 'Appearances, wins, seeds and every round'], ['insights-playoffs', 'Playoff Insights', 'What it takes to go deep'], ['odds', 'Odds by Record', 'How often each record makes it']] },
  { id: 'teams', title: 'Franchises', sub: 'Every franchise and coach: records, rivalries, comparisons and future schedules.', tabs: [['teams', 'All Franchises', 'All-time records, through name changes'], ['coaches', 'Coaches', 'Every manager and their record'], ['compare', 'Compare', 'Two franchises or coaches side by side'], ['h2h', 'Head-to-Head & Rivalries', 'Every meeting, and the league\'s rivalries'], ['afc-nfc', 'AFC v NFC', 'The conference rivalry and its records'], ['future', 'Future Opponents', 'Who plays who in the years ahead'], ['cap', 'Cap Penalties', 'Next season\'s cap hits']] },
  { id: 'players', title: 'Players', sub: 'Every player who has scored a point for an LNFFL franchise.', tabs: [['players', 'All Players', 'Career and season points'], ['rb-players', 'Player Records', 'Best games and seasons, starters and bench'], ['insights-players', 'Player Insights & Pro Bowl', 'MVPs, loyalty, journeymen, Pro Bowl']] },
  { id: 'drafts', title: 'Drafts', sub: 'Every rookie draft, auction, trade and waiver claim.', tabs: [['drafts', 'Drafts & Auctions', 'Every pick and auction win'], ['draft-redo', 'Draft Redo', 'Rookie drafts re-run with hindsight'], ['insights-drafts', 'Draft Records & Insights', 'Hits, busts, spending and records'], ['insights-transactions', 'Trades & Waivers', 'Who deals, who wins the deal']] },
  { id: 'records', title: 'Records', sub: 'League, season and game records, milestones, luck, lineup calls and oddities.', tabs: [['records', 'Record Book', 'Careers, seasons, splits, games, streaks'], ['milestones', 'Milestones', 'When each franchise reached each landmark'], ['insights-luck', 'Luck & Schedule', 'Luck records and schedule swaps'], ['insights-lineups', 'Lineups', 'Coach score and lineup calls'], ['factbook-standings', 'Oddities', 'Odd standings, games and weeks'], ['doubleheaders', 'Double Headers', 'Two games, one score: sweeps and splits'], ['factbook-splits', 'Splits & Calendar', 'Eras, kickoff weekend, months, home and road'], ['insights-trends', 'Season Trends', 'How scoring has changed']] },
  { id: 'honours', title: 'Honours', sub: 'Trophies, season awards and the Hall of Fame.', tabs: [['trophies', 'Trophy Room', 'Every franchise\'s cabinet'], ['awards-vote', 'Awards Vote', 'Cast your ballot'], ['awards-results', 'Award Results', 'Winners and vote counts'], ['awards-hof', 'Hall of Fame', 'The LNFFL\'s greats']] },
  { id: 'history', title: 'History', sub: 'Every season, and how the league got here.', tabs: [['seasons', 'Seasons', 'Honours, standings and brackets by year'], ['history-timeline', 'Timeline', 'Platforms, expansions and format changes']] },
  { id: 'rules', title: 'Rules', sub: 'The LNFFL rule book, and how the rules have changed.', tabs: [['rulebook', 'Rule Book', 'This season\'s rules, article by article'], ['history-rules', 'Scoring & Lineups', 'How scoring and lineups have changed']] },
];
/* tabs that combine several pages (first page's link is the tab's link) */
const COMPOSE = {
  larkybowls: ['factbook-larkybowl', 'larkybowls'], 'rb-playoffs': ['rb-playoffs', 'factbook-playoffs'], h2h: ['h2h', 'insights-rivalries'], 'afc-nfc': ['afc-nfc', 'rb-afc-v-nfc'],
  'insights-players': ['insights-players', 'factbook-probowl'], 'insights-drafts': ['rb-draft-auction', 'insights-drafts'], 'insights-luck': ['rb-luck', 'insights-luck'],
  'insights-lineups': ['rb-lineups', 'insights-lineups'], 'factbook-standings': ['factbook-standings', 'factbook-games'], 'factbook-splits': ['calendar', 'factbook-splits'] };
const HUB_REDIRECT = { live: 'live-picture', betting: 'betting-outright', playoffs: 'larkybowls', factbook: 'factbook-larkybowl', insights: 'insights-luck', history: 'history-timeline', awards: 'awards-vote',
  'factbook-larkybowl': 'larkybowls', 'factbook-playoffs': 'rb-playoffs', 'insights-rivalries': 'h2h', 'rb-afc-v-nfc': 'afc-nfc', 'factbook-probowl': 'insights-players', 'rb-draft-auction': 'insights-drafts',
  'rb-luck': 'insights-luck', 'rb-lineups': 'insights-lineups', 'factbook-games': 'factbook-standings', 'rb-roster': 'rb-players', calendar: 'factbook-splits' };
/* Record Book: luck and lineup records move to their own topics; Roster becomes Player records */
(() => { const LUCK = ['Luckiest', 'Season Luckiest', 'Luckiest Coach', 'Strength of Schedule'];
  for (const r of RB.R) { if (LUCK.includes(r.title)) r.cat = 'Luck';
    else if ((r.cat === 'Roster' && /Coach Score|Perfect Games|Optimal Points/.test(r.title)) || (r.cat === 'Coaches' && ['Coach Score', 'Perfect Lineups'].includes(r.title))) r.cat = 'Lineups';
    else if (r.cat === 'Roster') r.cat = 'Players'; }
  const i = RB.cats.indexOf('Roster'); if (i >= 0) RB.cats[i] = 'Players';
  for (const c of ['Luck', 'Lineups']) if (!RB.cats.includes(c)) RB.cats.push(c); })();
const hubOf = h => HUBS.find(hb => hb.tabs.some(([k]) => k === h || h.startsWith(k + '-'))) || null;
const hubGroup = h => { const hb = hubOf(h); if (hb) return hb.id;
  return /^(team-|coach-)/.test(h) ? 'teams' : /^player-/.test(h) ? 'players' : /^draft-\d/.test(h) ? 'drafts' : /^(season-|game-)/.test(h) ? 'history' : ''; };
function hubWrap(h, html) {
  const hb = hubOf(h); if (!hb || hb.own) return html;
  const cur = hb.tabs.find(([k]) => k === h || h.startsWith(k + '-'))[0];
  return `<div><h1>${esc(hb.title)}</h1><p class="sub">${esc(hb.sub)}</p></div><section><div class="tabs hubtabs" role="tablist" aria-label="${esc(hb.title)}">${hb.tabs.map(([k, l]) => `<a class="tablink${k === cur ? ' on' : ''}" href="#${k}">${esc(l)}</a>`).join('')}</div></section><div class="hubbody" data-hub="${hb.id}">${html}</div>`;
}
function hubTidy() {
  const body = $app.querySelector('.hubbody'); if (!body) return;
  const hub = HUBS.find(x => x.id === body.dataset.hub);
  const GENERIC = ['fact book', 'insights', 'league history', 'awards & hall of fame', hub.title.toLowerCase()];
  body.querySelectorAll('h1').forEach(h1 => {
    if (GENERIC.includes(h1.textContent.trim().toLowerCase())) { const box = h1.parentElement; h1.remove(); if (box && box !== body && box.tagName === 'DIV' && !box.querySelector('table,section,.tabs')) box.remove(); }
    else { const d = document.createElement('h2'); d.innerHTML = h1.innerHTML; h1.replaceWith(d); } });
  /* the old in-page tab bars (Fact Book, Insights, History, Awards) are replaced by the hub's */
  body.querySelectorAll('.tabs').forEach(t => { const as = [...t.querySelectorAll('a[href^="#"]')];
    if (as.length && as.every(a => /^#(factbook|insights|live|history|awards)(-|$)/.test(a.getAttribute('href')))) { const s = t.closest('section'); (s && s.children.length === 1 ? s : t).remove(); } });
}
function navBuild() {
  const nav = document.getElementById('mainnav'); if (!nav) return;
  nav.innerHTML = HUBS.map(hb => `<details class="nm" data-grp="${hb.id}"><summary>${esc(hb.id === 'live' ? 'Live' : hb.title)}</summary><div class="dd">${hb.tabs.map(([k, l, s]) => `<a href="#${k}"><b>${esc(l)}</b><small>${esc(s || '')}</small></a>`).join('')}</div></details>`).join('');
}
navBuild();
document.head.insertAdjacentHTML('beforeend', `<style>
nav.main details[data-grp="records"] .dd,nav.main details[data-grp="honours"] .dd,nav.main details[data-grp="history"] .dd,nav.main details[data-grp="rules"] .dd{left:auto;right:0}
nav.main{font-size:16px}nav.main summary{padding:4px 8px}
.hubtabs{margin-bottom:2px}
.hubbody{display:flex;flex-direction:column;gap:22px}
.price{font:700 16px var(--display);letter-spacing:.02em;font-variant-numeric:tabular-nums}
.price.fav{color:var(--win)}
.bkgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,520px),1fr));gap:14px}
.bkgame td,.bkgame th{text-align:center}.bkgame td.l,.bkgame th.l{text-align:left}
.bkgame .ln{color:var(--muted);font-size:13px;margin-right:4px}
.chip.won{background:var(--win);color:#fff}
</style>`);

/* playoff brackets: the current season is seeded from the Playoff Picture (league tiebreakers), not MFL's bracket */
const PLAYED = (() => { const m = {}; for (const g of G) if (g.y === CUR && g.t === 'P' && (g.pa || g.pb)) m[[g.a, g.b].sort().join('|')] = g; return m; })();
const playedWin = (a, b) => { const g = a && b && PLAYED[[a, b].sort().join('|')]; if (!g) return null; return { w: g.pa > g.pb ? g.a : g.pb > g.pa ? g.b : null, g }; };
function bracketState() {
  const FS = FSEEDS(); if (!FS) return null;
  const game = (h, a) => { const r = playedWin(h, a); return { h, a, r, w: r ? r.w : null }; };
  const conf = {}; for (const c of ['AFC', 'NFC']) { const s = FS[c];
    const r1 = [game(s[1], s[6]), game(s[2], s[5]), game(s[3], s[4])];
    const r2 = [game(r1[0].w, r1[1].w), game(s[0], r1[2].w)];
    const r3 = [game(r2[1].w, r2[0].w)];
    conf[c] = { seeds: s, rounds: [r1, r2, r3], champ: r3[0].w }; }
  const fin = game(conf.NFC.champ, conf.AFC.champ);
  return { conf, fin, champ: fin.w };
}
function brFor(y) {
  if (String(y) !== String(CUR)) return BR[y];
  const B = bracketState(); if (!B) return BR[y];
  const seedOf = f => { for (const c of ['AFC', 'NFC']) { const i = B.conf[c].seeds.indexOf(f); if (i >= 0) return i + 1; } return null; };
  const side = (f, gm) => f ? { f, p: gm.r ? (gm.r.g.a === f ? gm.r.g.pa : gm.r.g.pb) : null, seed: seedOf(f), win: gm.w === f } : null;
  const conv = gm => ({ h: side(gm.h, gm), a: side(gm.a, gm) });
  const W = LASTREG + 1;
  const out = ['AFC', 'NFC'].map(c => ({ title: `${c} Playoffs`, conf: true, main: false, rounds: B.conf[c].rounds.map((r, i) => ({ week: W + i, games: r.map(conv) })) }));
  const main = (BR[y] || []).find(b => b.main);
  out.push({ title: main?.title || 'Larkybowl', main: true, conf: false, rounds: [{ week: W + 3, games: [conv(B.fin)] }] });
  return out;
}
function viewBrackets(y) {
  const ys = YEARS.filter(v => (brFor(v) || []).some(b => b.rounds.length));
  y = ys.find(v => String(v) === String(y)) || ys[ys.length - 1];
  return `<div><h1>Playoff Brackets</h1><p class="sub">Every playoff bracket the league has played. ${String(y) === String(CUR) ? `The ${CUR} bracket is seeded under the league's tiebreakers, as on the Playoff Picture.` : ''}</p></div>
  <div class="yearbar">${ys.map(v => `<a class="${v === y ? 'on' : ''}" href="#playoffs-brackets-${v}">${v}</a>`).join('')}</div>
  ${(brFor(y) || []).filter(b => b.rounds.length).map(b => `<section>${bracketHTML(b, y)}</section>`).join('')}<p class="note"><a href="#season-${y}">The full ${y} season →</a></p>`;
}
/* Record Book categories that now live in other hubs */
const RB_AWAY = ['Playoffs', 'Players', 'Draft & Auction', 'AFC v NFC', 'Luck', 'Lineups'];
const rbSlug = c => c.toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let RB_SCOPE = null;

/* ================= ODDS: a just-for-fun book, priced from the site's own numbers ================= */
const BK = (() => {
  let cache = null;
  const LADDER = '1/100 1/50 1/33 1/25 1/20 1/16 1/14 1/12 1/11 1/10 1/9 1/8 1/7 1/6 1/5 2/9 1/4 2/7 3/10 1/3 4/11 2/5 4/9 1/2 8/15 4/7 8/13 4/6 8/11 4/5 5/6 10/11 1/1 11/10 6/5 5/4 11/8 6/4 13/8 7/4 15/8 2/1 9/4 5/2 11/4 3/1 10/3 7/2 4/1 9/2 5/1 11/2 6/1 13/2 7/1 15/2 8/1 17/2 9/1 10/1 11/1 12/1 14/1 16/1 18/1 20/1 22/1 25/1 28/1 33/1 40/1 50/1 66/1 80/1 100/1 125/1 150/1 200/1 250/1 500/1 1000/1'.split(' ').map(s => { const [a, b] = s.split('/').map(Number); return [a / b, s]; });
  /* the bookmaker rounds down to the nearest standard price */
  const frac = q => { const t = 1 / q - 1; let best = LADDER[0][1]; for (const [v, s] of LADDER) if (v <= t + 1e-9) best = s; return best === '1/1' ? 'Evens' : best; };
  const book = (probs, over) => { const tot = Object.values(probs).reduce((s, v) => s + v, 0) || 1; const o = {}; for (const [k, v] of Object.entries(probs)) o[k] = v > 0 ? frac(Math.min(0.995, v / tot * over)) : null; return o; };
  const phi = x => 0.5 * (1 + erf(x / Math.SQRT2));
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }

  /* team strength: 50% season scoring (shrunk to the league average), 20% last five games, 30% this week's best projected lineup */
  function ratings() {
    const W = DB.watch || {}, T = SIM.teams, R = {}, parts = {};
    const nextW = SCHED.length ? Math.min(...SCHED.map(s => s.w)) : LASTW + 1 + Object.keys(PLAYED).length * 0;
    const useProj = W.y === CUR && W.proj && W.cw >= nextW - 0 && W.cw > LASTW;
    const set = DB.seasons[CUR]?.settings || {}, slots = set.starters || 9;
    const lim = Object.fromEntries((set.pos || []).map(([p, r]) => { const [lo, hi] = String(r).split('-').map(Number); return [p, [lo, hi || lo]]; }));
    const BAD = /^(Out|IR|Susp|Holdout)/;
    const proj = {};
    /* a player can be on one roster per conference, so 'still on the team' is judged within the team's conference */
    const LATEST = {}; { const lw = {}; for (const r of PW) { if (r.y !== CUR) continue; const k = r.pid + '|' + confOf(r.fid, CUR); if (lw[k] == null || r.w > lw[k]) { lw[k] = r.w; LATEST[k] = r.fid; } } }
    if (useProj) for (const f of T) {
      let pids = [...(W.rosters?.[f] || [])];
      if (!pids.length) { /* no lineup in yet: the roster is everyone on the team in its last three weeks who hasn't since turned up elsewhere */
        const last = Math.max(0, ...PW.filter(r => r.y === CUR && r.fid === f).map(r => r.w));
        pids = [...new Set(PW.filter(r => r.y === CUR && r.fid === f && r.w >= last - 2).map(r => r.pid))].filter(pid => LATEST[pid + '|' + confOf(f, CUR)] === f); }
      if (!pids.length) continue;
      const st = pid => (W.inj?.[W.cw] || {})[pid]?.[0] || '';
      const pl = pids.map(pid => { const s = st(pid); const v = BAD.test(s) ? 0 : (W.proj[pid] || 0) * (s === 'Doubtful' ? 0.25 : s === 'Questionable' ? 0.85 : 1); return { pid, pos: P[pid]?.pos, v }; }).sort((a, b) => b.v - a.v);
      const used = new Set(), cnt = {}; let tot = 0, n = 0;
      for (const [p, [lo]] of Object.entries(lim)) for (const x of pl.filter(x => x.pos === p).slice(0, lo)) { used.add(x.pid); cnt[p] = (cnt[p] || 0) + 1; tot += x.v; n++; }
      for (const x of pl) { if (n >= slots) break; if (used.has(x.pid) || !lim[x.pos] || (cnt[x.pos] || 0) >= lim[x.pos][1]) continue; used.add(x.pid); cnt[x.pos] = (cnt[x.pos] || 0) + 1; tot += x.v; n++; }
      if (tot > 0) proj[f] = tot;
    }
    const pf = Object.keys(proj); const k = pf.length ? pf.reduce((s, f) => s + SIM.rating[f], 0) / pf.reduce((s, f) => s + proj[f], 0) : 1;
    for (const f of T) {
      const season = SIM.rating[f];
      const gl = G.filter(g => g.y === CUR && (g.a === f || g.b === f) && (g.pa || g.pb)).sort((a, b) => b.w - a.w).slice(0, 5).map(g => g.a === f ? g.pa : g.pb);
      const form = gl.length ? gl.reduce((s, x) => s + x, 0) / gl.length : season; const wf = 0.2 * Math.min(gl.length, 5) / 5;
      const wp = proj[f] ? 0.3 : 0; const pr = proj[f] ? proj[f] * k : season;
      R[f] = season * (1 - wf - wp) + form * wf + pr * wp; parts[f] = { season, form, proj: proj[f] ? pr : null };
    }
    return { R, parts, useProj, cw: W.cw };
  }

  function run(N = 20000) {
    const { R, parts, useProj, cw } = ratings();
    const rand = rng(77701), T = SIM.teams, sd = SIM.sd;
    const norm = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const sc = f => R[f] + sd * norm();
    const play = (a, b) => { if (!a) return b; if (!b) return a; const r = playedWin(a, b); if (r && r.w) return r.w; return sc(a) >= sc(b) ? a : b; };
    const base = Object.fromEntries(T.map(f => [f, STAND[CUR][f] || { w: 0, l: 0, t: 0, pf: 0 }]));
    const conf = f => confOf(f, CUR), div = f => F[f][CUR].div;
    const o = Object.fromEntries(T.map(f => [f, { po: 0, dv: 0, bye: 0, cf: 0, title: 0 }]));
    const pairs = {}, seedWin = {}, confWin = { AFC: 0, NFC: 0 };
    const FS = FSEEDS();
    for (let it = 0; it < N; it++) {
      let seeds;
      if (FS) seeds = FS;
      else {
        const Wn = {}, PFn = {}, GP = {}; for (const f of T) { Wn[f] = base[f].w + base[f].t / 2; PFn[f] = base[f].pf; GP[f] = base[f].w + base[f].l + base[f].t; }
        for (const s of SCHED) { const a = sc(s.a), b = sc(s.b); PFn[s.a] += a; PFn[s.b] += b; GP[s.a]++; GP[s.b]++; if (a >= b) Wn[s.a]++; else Wn[s.b]++; }
        const by = (a, b) => Wn[b] / Math.max(1, GP[b]) - Wn[a] / Math.max(1, GP[a]) || PFn[b] - PFn[a];
        seeds = {}; for (const c of ['AFC', 'NFC']) { const ids = T.filter(f => conf(f) === c); const dv = {}; for (const f of ids) (dv[div(f)] ||= []).push(f);
          const dw = Object.values(dv).map(l => l.sort(by)[0]).sort(by); const rest = ids.filter(f => !dw.includes(f)).sort(by).slice(0, 3); seeds[c] = [...dw, ...rest]; }
      }
      const champ = {};
      for (const c of ['AFC', 'NFC']) { const s = seeds[c]; if (!s || s.length < 7) continue;
        s.forEach((f, i) => { o[f].po++; if (i < 4) o[f].dv++; }); o[s[0]].bye++;
        const g1 = play(s[1], s[6]), g2 = play(s[2], s[5]), g3 = play(s[3], s[4]);
        const cw_ = play(play(s[0], g3), play(g1, g2)); o[cw_].cf++; champ[c] = cw_; }
      if (champ.AFC && champ.NFC) { const w = play(champ.NFC, champ.AFC); o[w].title++; const k = champ.AFC + '|' + champ.NFC; pairs[k] = (pairs[k] || 0) + 1;
        const sd_ = seeds[conf(w)].indexOf(w) + 1; seedWin[sd_] = (seedWin[sd_] || 0) + 1; confWin[conf(w)]++; }
    }
    for (const f of T) for (const k in o[f]) o[f][k] /= N;
    for (const k in pairs) pairs[k] /= N; for (const k in seedWin) seedWin[k] /= N; for (const k in confWin) confWin[k] /= N;
    return { R, parts, useProj, cw, o, pairs, seedWin, confWin, N, sd };
  }
  const get = () => cache ||= run();
  /* every market's prices, shared by the page and the weekly snapshot (data/odds_history.json) */
  function prices() { const B = get(), T = SIM.teams, o = { title: {}, cf: {}, dv: {}, bye: {}, po: {} };
    const pick = (k, flt = () => true) => Object.fromEntries(T.filter(f => B.o[f][k] > 0 && flt(f)).map(f => [f, B.o[f][k]]));
    Object.assign(o.title, book(pick('title'), 1.2));
    for (const c of ['AFC', 'NFC']) { Object.assign(o.cf, book(pick('cf', f => confOf(f, CUR) === c), 1.15)); Object.assign(o.bye, book(pick('bye', f => confOf(f, CUR) === c), 1.12)); }
    const divs = {}; for (const f of T) (divs[F[f][CUR].div] ||= []).push(f);
    for (const l of Object.values(divs)) { const p = Object.fromEntries(l.filter(f => B.o[f].dv > 0 && B.o[f].dv < 0.9995).map(f => [f, B.o[f].dv])); if (Object.keys(p).length > 1) Object.assign(o.dv, book(p, 1.12)); }
    for (const f of T) { const p = B.o[f].po; if (p > 0.002 && p < 0.998) o.po[f] = [frac(Math.min(0.995, p * 1.06)), frac(Math.min(0.995, (1 - p) * 1.06))]; }
    return o; }
  /* the last snapshot from an earlier week, for "was" prices */
  function prev() { const H = (DB.oddsHist || {})[CUR] || {}; const ks = Object.keys(H).map(Number).filter(w => w < LASTW).sort((a, b) => b - a); return ks.length ? { w: ks[0], ...H[ks[0]] } : null; }
  return { get, frac, book, phi, prices, prev };
})();

const BK_TABS = HUBS.find(h => h.id === 'betting').tabs.map(([k, l]) => [k.replace('betting-', ''), l]);
const fracVal = s => s === 'Evens' ? 1 : (([a, b]) => a / b)(String(s).split('/').map(Number));
const bkWas = (now, was) => { if (!was || !now) return ''; const a = fracVal(now), b = fracVal(was); const mv = a < b ? '<span class="rW" title="Shortened">▼</span>' : a > b ? '<span class="rL" title="Drifted">▲</span>' : ''; return `${mv} <span class="note">${esc(was)}</span>`; };
function bkTable(rows, opts = {}) {
  /* rows: [{fid, p, price, note, was}] */
  const was = rows.some(r => r.was);
  return `<div class="tw"><table><thead><tr><th class="ns l">${opts.h || 'Selection'}</th><th class="ns">Odds</th>${was ? `<th class="ns" title="Price at the last update, and which way it has moved">Was</th>` : ''}<th class="ns" title="The model's chance, before the bookmaker's margin">Chance</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td class="l">${r.label || flink(r.fid, CUR)}${r.note ? ` <span class="note">${r.note}</span>` : ''}</td><td><span class="price${i === 0 && !opts.nofav ? ' fav' : ''}">${r.price || '–'}</span></td>${was ? `<td>${bkWas(r.price, r.was)}</td>` : ''}<td>${pctS(r.p, 1)}</td></tr>`).join('')}</tbody></table></div>`;
}
const bkSeedNote = f => { const FS = FSEEDS(); if (!FS) return ''; for (const c of ['AFC', 'NFC']) { const i = FS[c].indexOf(f); if (i >= 0) return `${c} ${i + 1}`; } return ''; };
function viewBetting(tab) {
  tab = BK_TABS.some(t => t[0] === tab) ? tab : 'outright';
  const B = BK.get(), T = SIM.teams, done = DB.seasons[CUR]?.complete; const PX = BK.prices(), PV = BK.prev();
  const st = bracketState();
  const head = `<div><h1>Odds</h1><p class="sub">A just-for-fun book on the ${CUR} season in UK fractional odds, repriced every time the site updates (now after week ${LASTW}). Not betting advice, and nobody is taking bets.${PV ? ` Arrows compare with the prices after week ${PV.w}: ▼ shortened, ▲ drifted.` : ''}</p></div><section>${tabLinks('betting', BK_TABS, tab)}</section>`;
  const how = `<p class="note">How the prices are made: each team gets a rating that is 50% its ${CUR} scoring (pulled a little towards the league average), 20% its last five games${B.useProj ? ` and 30% the best lineup it can field in week ${B.cw} on MFL's projections, with players on the injury report marked down` : ''}. The rest of the season and the playoffs are then played out ${B.N.toLocaleString('en-GB')} times, with each score drawn around the rating (spread ±${B.sd.toFixed(0)} points). ${FSEEDS() ? 'The playoff field is the Playoff Picture\'s, seeded under the league\'s tiebreakers. ' : ''}Prices carry a bookmaker's margin, so they are a little shorter than the model's chance, and are rounded down to standard prices.</p>`;
  if (done && st?.champ) return head + `<section><h2>Settled</h2><p>${flink(st.champ, CUR)} won the ${CUR} Larkybowl. The book reopens for ${CUR + 1}.</p></section>`;
  let body = '';
  const sorted = (key, filter = () => true) => T.filter(f => B.o[f][key] > 0 && filter(f)).sort((a, b) => B.o[b][key] - B.o[a][key]);
  if (tab === 'outright') {
    const fs = sorted('title'); const pr = PX.title;
    const pairs = Object.entries(B.pairs).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const seeds = { 'A 1 seed': B.seedWin[1] || 0, 'A 2 seed': B.seedWin[2] || 0, 'A 3 seed': B.seedWin[3] || 0, 'A 4–7 seed': [4, 5, 6, 7].reduce((s, k) => s + (B.seedWin[k] || 0), 0) };
    const sp = BK.book(seeds, 1.08), cp = BK.book(B.confWin, 1.06);
    body = `<div class="grid2"><section><h2>Larkybowl Winner</h2>${bkTable(fs.map(f => ({ fid: f, p: B.o[f].title, price: pr[f], note: bkSeedNote(f), was: PV?.title?.[f] })))}</section>
      <div class="stack"><section><h2>Winning Conference</h2>${bkTable(['AFC', 'NFC'].map(c => ({ label: c, p: B.confWin[c], price: cp[c] })), { nofav: 1 })}</section>
      <section><h2>Winning Seed</h2>${bkTable(Object.keys(seeds).map(k => ({ label: k, p: seeds[k], price: sp[k] })), { nofav: 1 })}</section>
      <section><h2>Larkybowl Pairing</h2><p class="note">Straight forecast: the AFC and NFC champions who meet in the final.</p>${bkTable(pairs.map(([k, p]) => { const [a, n] = k.split('|'); return { label: `${flink(a, CUR)} v ${flink(n, CUR)}`, p, price: BK.frac(Math.min(0.995, p * 1.25)) }; }), { h: 'Final' })}</section></div></div>`;
  }
  if (tab === 'conference') {
    body = `<div class="grid2">${['AFC', 'NFC'].map(c => { const fs = sorted('cf', f => confOf(f, CUR) === c); const pr = PX.cf;
      return `<section><h2>${c} Champion</h2>${bkTable(fs.map(f => ({ fid: f, p: B.o[f].cf, price: pr[f], note: bkSeedNote(f), was: PV?.cf?.[f] })))}</section>`; }).join('')}</div>`;
  }
  if (tab === 'division') {
    const divs = {}; for (const f of T) (divs[F[f][CUR].div] ||= []).push(f);
    const names = Object.keys(divs).sort();
    const P_ = f => { const FS = FSEEDS(); if (FS) return FS[confOf(f, CUR)].slice(0, 4).includes(f) ? 1 : 0; return B.o[f].dv / Math.max(1e-9, 1) ; };
    /* during the season a team wins its division in the sims when it is one of the top four seeds */
    body = `<div class="grid2">${names.map(d => { const fs = divs[d].slice().sort((a, b) => P_(b) - P_(a)); const won = fs.find(f => P_(f) >= 0.9995);
      if (won) return `<section><h2>${esc(d)}</h2><p>${flink(won, CUR)} <span class="chip won">Won</span> <span class="note">${recOf(STAND[CUR][won])}</span></p></section>`;
      const live = fs.filter(f => P_(f) > 0); const pr = PX.dv;
      return `<section><h2>${esc(d)}</h2>${bkTable(live.map(f => ({ fid: f, p: P_(f), price: pr[f], note: recOf(STAND[CUR][f]), was: PV?.dv?.[f] })))}</section>`; }).join('')}</div>`;
  }
  if (tab === 'playoffs') {
    const FS = FSEEDS();
    if (FS) body = `<section><h2>Playoff Places</h2><p>The regular season is over, so these markets are settled. The field, seeded under the league's tiebreakers:</p><div class="grid2">${['AFC', 'NFC'].map(c => `<div><div class="divh">${c}</div><ol>${FS[c].map(f => `<li>${flink(f, CUR)} <span class="note">${recOf(STAND[CUR][f])}</span></li>`).join('')}</ol></div>`).join('')}</div></section>`;
    else {
      const yn = f => ({ y: PX.po[f][0], n: PX.po[f][1] });
      const live = T.filter(f => B.o[f].po > 0.002 && B.o[f].po < 0.998).sort((a, b) => B.o[b].po - B.o[a].po);
      body = `<section><h2>To Make the Playoffs</h2><div class="tw"><table><thead><tr><th class="ns l">Franchise</th><th class="ns">Record</th><th class="ns">Yes</th><th class="ns">No</th><th class="ns">Chance</th></tr></thead><tbody>${live.map(f => { const q = yn(f); return `<tr><td class="l">${flink(f, CUR)}</td><td>${recOf(STAND[CUR][f])}</td><td><span class="price">${q.y}</span></td><td><span class="price">${q.n}</span></td><td>${pctS(B.o[f].po, 1)}</td></tr>`; }).join('')}</tbody></table></div><p class="note">Teams already certain to make it, or to miss out, aren't priced.</p></section>
      <div class="grid2">${['AFC', 'NFC'].map(c => { const fs = sorted('bye', f => confOf(f, CUR) === c); const pr = PX.bye; return `<section><h2>${c} Top Seed</h2><p class="note">The No. 1 seed and the week-one bye.</p>${bkTable(fs.map(f => ({ fid: f, p: B.o[f].bye, price: pr[f], note: recOf(STAND[CUR][f]), was: PV?.bye?.[f] })))}</section>`; }).join('')}</div>`;
    }
  }
  if (tab === 'week') {
    let games = [], wk = null, label = '';
    if (SCHED.length) { wk = Math.min(...SCHED.map(s => s.w)); games = SCHED.filter(s => s.w === wk).map(s => [s.a, s.b]); label = `Week ${wk}`; }
    else if (st) { const R1 = ['AFC', 'NFC'].flatMap(c => st.conf[c].rounds.flat().map(g => ({ ...g, c }))); const open = [...R1, { ...st.fin, c: 'Larkybowl' }].filter(g => g.h && g.a && !g.w);
      games = open.map(g => [g.h, g.a]); const names = ['Wildcard Round', 'Divisional Round', 'Championship Round'];
      const rnd = open.length ? (st.fin.h && st.fin.a && !st.fin.w && open.length === 1 ? 3 : ['AFC', 'NFC'].map(c => st.conf[c].rounds.findIndex(r => r.some(g => g.h && g.a && !g.w))).filter(i => i >= 0)[0]) : null;
      wk = rnd == null ? null : LASTREG + 1 + rnd; label = rnd == null ? '' : rnd === 3 ? 'The Larkybowl' : names[rnd]; }
    if (!games.length) body = `<section><h2>This Week</h2><p class="note">No games to price right now.</p></section>`;
    else {
      const row = (f, opp, p, line, tot, over) => `<tr><td class="l">${bkSeedNote(f) ? `<span class="note">${bkSeedNote(f)}</span> ` : ''}${flink(f, CUR)}</td><td><span class="price">${BK.frac(Math.min(0.995, p * 1.06))}</span></td><td><span class="ln">${line > 0 ? '+' : ''}${line}</span><span class="price">10/11</span></td><td><span class="ln">${over ? 'Over' : 'Under'} ${tot}</span><span class="price">10/11</span></td></tr>`;
      body = `<section><h2>${label}${wk ? ` <span class="note">week ${wk}</span>` : ''}</h2><p class="note">Match odds are the moneyline: pick the winner. The handicap is the spread: the points are added to that team's score, and both sides are 10/11. Total points is the two teams' combined score.</p><div class="bkgrid">${games.map(([a, b]) => {
        const d = B.R[a] - B.R[b], pa = BK.phi(d / (B.sd * Math.SQRT2)); const L = Math.floor(Math.abs(d)) + 0.5; const tot = Math.floor(B.R[a] + B.R[b]) + 0.5;
        const la = d >= 0 ? -L : L, lb = -la;
        return `<div class="tw bkgame"><table><thead><tr><th class="ns l">Team</th><th class="ns">Match</th><th class="ns">Handicap</th><th class="ns">Total</th></tr></thead><tbody>${row(a, b, pa, la, tot, true)}${row(b, a, 1 - pa, lb, tot, false)}</tbody></table><p class="note" style="margin:4px 8px">Chance: ${esc(fname(a, CUR))} ${pctS(pa)}, ${esc(fname(b, CUR))} ${pctS(1 - pa)}</p></div>`; }).join('')}</div></section>`;
    }
  }
  return head + body + `<section>${how}</section>`;
}

/* ================= LIVE: IMPORTANT DATES (data/dates.json, edited each season) ================= */
if (!LIVE_TABS.some(t => t[0] === 'dates')) LIVE_TABS.push(['dates', 'Important Dates']);
const nflSunday = (y, w) => { const d = new Date(Date.UTC(y, 8, 1)); const ld = 1 + (8 - d.getUTCDay()) % 7; return new Date(Date.UTC(y, 8, ld + 6 + 7 * (w - 1))); }; /* NFL week w: first Sunday after Labor Day + 7(w-1) */
function viewDates() {
  const D = DB.dates || { items: [] }; const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const items = (D.items || []).map(x => ({ ...x, d: x.date ? new Date(x.date + 'T00:00:00Z') : null })).sort((a, b) => (a.d ? a.d : 8.64e15) - (b.d ? b.d : 8.64e15));
  const next = items.find(x => x.d && x.d >= today);
  const fd = d => d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'TBC';
  const days = d => Math.round((d - today) / 864e5);
  return `<section><h2>Important Dates</h2>${next ? `<div class="banner"><b>Next up:</b> ${esc(next.event)}, ${fd(next.d)} <span class="note">${days(next.d) === 0 ? 'today' : days(next.d) === 1 ? 'tomorrow' : 'in ' + days(next.d) + ' days'}</span></div>` : ''}
  <div class="tw" style="margin-top:10px"><table><thead><tr><th class="ns l">Date</th><th class="ns l">Event</th><th class="ns l">Details</th></tr></thead><tbody>${items.map(x => `<tr style="${x.d && x.d < today ? 'opacity:.55' : ''}${x === next ? ';background:var(--hi)' : ''}"><td class="l">${fd(x.d)}</td><td class="l"><b>${esc(x.event)}</b></td><td class="l" style="white-space:normal">${esc(x.note || '')}</td></tr>`).join('') || '<tr><td class="l" colspan="3">No dates yet.</td></tr>'}</tbody></table></div>
  <p class="note">${esc(D.updated ? 'Last updated ' + D.updated + '. ' : '')}Game weekends are the NFL Sunday of that week. Dates marked TBC will be added when they're set.</p></section>`;
}

/* ================= FRANCHISES: FUTURE OPPONENTS ================= */
/* 14 games: 6 against the division (home and away), 4 against one other division in the conference, 4 against one division in the other conference.
   The pairings rotate on a four-year cycle (league schedule, 2025 on). */
const ROTATION = [
  { conf: [['AFC East', 'AFC West'], ['AFC North', 'AFC South'], ['NFC East', 'NFC West'], ['NFC North', 'NFC South']], cross: [['AFC East', 'NFC East'], ['AFC North', 'NFC North'], ['AFC South', 'NFC South'], ['AFC West', 'NFC West']] },
  { conf: [['AFC East', 'AFC North'], ['AFC West', 'AFC South'], ['NFC East', 'NFC North'], ['NFC West', 'NFC South']], cross: [['AFC East', 'NFC North'], ['AFC North', 'NFC South'], ['AFC South', 'NFC West'], ['AFC West', 'NFC East']] },
  { conf: [['AFC East', 'AFC South'], ['AFC North', 'AFC West'], ['NFC East', 'NFC South'], ['NFC North', 'NFC West']], cross: [['AFC East', 'NFC West'], ['AFC North', 'NFC East'], ['AFC South', 'NFC North'], ['AFC West', 'NFC South']] },
  { conf: [['AFC East', 'AFC West'], ['AFC North', 'AFC South'], ['NFC East', 'NFC West'], ['NFC North', 'NFC South']], cross: [['AFC East', 'NFC South'], ['AFC North', 'NFC West'], ['AFC South', 'NFC North'], ['AFC West', 'NFC East']] }];
const rotFor = y => ROTATION[((y - 2025) % 4 + 4) % 4];
const pairOf = (list, d) => { const p = list.find(x => x.includes(d)); return p ? (p[0] === d ? p[1] : p[0]) : null; };
function viewFuture(y) {
  const years = []; for (let v = CUR + 1; v <= CUR + 6; v++) years.push(v);
  y = years.includes(+y) ? +y : years[0];
  const teams = Object.keys(F).filter(f => F[f][CUR]); const div = f => F[f][CUR].div;
  const byDiv = {}; for (const f of teams) (byDiv[div(f)] ||= []).push(f);
  const R_ = rotFor(y); const rec = f => STAND[CUR][f] || { w: 0, l: 0, t: 0 };
  const opps = f => { const d = div(f); const cd = pairOf(R_.conf, d), xd = pairOf(R_.cross, d);
    return { d, cd, xd, div: byDiv[d].filter(x => x !== f), conf: byDiv[cd] || [], cross: byDiv[xd] || [] }; };
  const sos = f => { const o = opps(f); const list = [...o.div, ...o.div, ...o.conf, ...o.cross]; let w = 0, n = 0; for (const x of list) { const r = rec(x); w += r.w + r.t / 2; n += r.w + r.l + r.t; } return n ? w / n : 0; };
  const names = l => l.map(x => flink(x, CUR)).join('<br>');
  const rows = teams.map(f => ({ f, ...opps(f), s: sos(f) }));
  const divOrder = Object.keys(byDiv).sort();
  return `<div><h1>Future Opponents</h1><p class="sub">Every franchise plays 14 games: its three division rivals home and away (6), the four teams of one other division in its conference (4), and the four teams of one division in the other conference (4). The other two divisions rotate every year on a four-year cycle. Divisions are as they stand in ${CUR}.</p></div>
  <div class="yearbar">${years.map(v => `<a class="${v === y ? 'on' : ''}" href="#future-${v}">${v}</a>`).join('')}</div>
  <section><h2>${y} Division Pairings</h2><div class="grid2"><div><div class="divh">Inside the conference</div><ul class="tbl">${R_.conf.map(([a, b]) => `<li>${esc(a)} v ${esc(b)}</li>`).join('')}</ul></div><div><div class="divh">AFC v NFC</div><ul class="tbl">${R_.cross.map(([a, b]) => `<li>${esc(a)} v ${esc(b)}</li>`).join('')}</ul></div></div></section>
  <section><h2>${y} Opponents</h2><p class="note">Schedule strength is the opponents' combined ${CUR} win %, with division rivals counted twice. Higher means a harder schedule.</p>
  ${table([{ h: 'Franchise', l: 1, v: r => fname(r.f, CUR), f: r => flink(r.f, CUR) }, { h: 'Division', l: 1, v: r => r.d }, { h: 'Division Rivals (x2)', l: 1, ns: 1, v: () => 0, f: r => names(r.div) },
    { h: 'Conference', l: 1, v: r => r.cd, f: r => `<span class="note">${esc(r.cd || '')}</span><br>${names(r.conf)}` }, { h: 'Inter-Conference', l: 1, v: r => r.xd, f: r => `<span class="note">${esc(r.xd || '')}</span><br>${names(r.cross)}` },
    { h: 'Schedule Strength', v: r => r.s, f: r => r.s.toFixed(3).replace(/^0/, '') }], rows.sort((a, b) => divOrder.indexOf(a.d) - divOrder.indexOf(b.d)), { sort: 1, dir: 1 })}</section>
  <section><h2>The Rotation at a Glance</h2><p class="note">Which division each division plays, year by year: inside the conference / against the other conference.</p>
  <div class="tw"><table><thead><tr><th class="ns l">Division</th>${years.map(v => `<th class="ns">${v}</th>`).join('')}</tr></thead><tbody>${divOrder.map(d => `<tr><td class="l"><b>${esc(d)}</b></td>${years.map(v => { const r = rotFor(v); return `<td style="white-space:normal">${esc(pairOf(r.conf, d) || '')}<br><span class="note">${esc(pairOf(r.cross, d) || '')}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}

/* ================= RECORDS: KICKOFF WEEKEND AND RECORD BY MONTH ================= */
let CAL_ALL = false;
function viewCalendar() {
  const cur = Object.keys(F).filter(f => F[f][CUR]);
  const rs = (w, l, t) => `${w}-${l}${t ? '-' + t : ''}`; const pc = (w, l, t) => (w + l + t) ? ((w + t / 2) / (w + l + t)).toFixed(3).replace(/^0/, '') : '';
  /* kickoff weekend: week 1 of each regular season */
  const k1 = {}; for (const g of G.filter(g => g.t === 'R' && g.w === 1).sort((a, b) => a.y - b.y)) for (const f of [g.a, g.b]) { const s = side(g, f); (k1[f] ||= []).push(s.pf > s.pa ? 'W' : s.pf < s.pa ? 'L' : 'T'); }
  const krow = f => { const l = k1[f] || []; const c = k => l.filter(x => x === k).length; const run = k => { let b = 0, n = 0; for (const x of l) { n = x === k ? n + 1 : 0; b = Math.max(b, n); } return b; };
    let cs = 0; const last = l[l.length - 1]; for (let i = l.length - 1; i >= 0 && l[i] === last; i--) cs++; return { f, w: c('W'), l: c('L'), t: c('T'), bw: run('W'), bl: run('L'), cur: last ? last + cs : '' }; };
  const ktab = c => table([{ h: 'Franchise', l: 1, v: r => fname(r.f, CUR), f: r => flink(r.f, CUR) }, { h: 'W-L-T', l: 1, v: r => r.w - r.l, f: r => rs(r.w, r.l, r.t) }, { h: 'Pct', v: r => (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t), f: r => pc(r.w, r.l, r.t) },
    { h: 'Best Run', v: r => r.bw, tip: 'Longest run of week-1 wins' }, { h: 'Worst Run', v: r => r.bl, tip: 'Longest run of week-1 losses' }, { h: 'Now', l: 1, v: r => r.cur, tip: 'Current streak' }], cur.filter(f => confOf(f, CUR) === c).map(krow), { sort: 2 });
  /* record by month: each week's NFL Sunday decides the month */
  const MON = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan']; const mi = (y, w) => { const m = nflSunday(y, w).getUTCMonth(); return m === 0 ? 4 : m - 8; };
  const bm = {}; for (const g of G) { if (!CAL_ALL && g.t !== 'R') continue; const k = mi(g.y, g.w); if (k < 0 || k > 4) continue;
    for (const f of [g.a, g.b]) { const s = side(g, f); const o = (bm[f] ||= MON.map(() => ({ w: 0, l: 0, t: 0 })))[k]; o[s.pf > s.pa ? 'w' : s.pf < s.pa ? 'l' : 't']++; } }
  const mrows = Object.keys(bm).filter(f => F[f][CUR]).map(f => { const a = bm[f]; const best = a.map((o, i) => [i, (o.w + o.t / 2) / Math.max(1, o.w + o.l + o.t), o.w + o.l + o.t]).filter(x => x[2] >= 4).sort((x, z) => z[1] - x[1])[0]; return { f, a, best: best ? MON[best[0]] : '' }; });
  const cell = o => o.w + o.l + o.t ? `${rs(o.w, o.l, o.t)} <span class="note">${pc(o.w, o.l, o.t)}</span>` : '<span class="note">–</span>';
  return `<section><h2>Kickoff Weekend</h2><p class="note">Week 1 of every regular season, ${YEARS[0]}–${CUR}. Streaks count consecutive seasons; current franchises by ${CUR} conference.</p><div class="grid2"><div><div class="divh">AFC</div>${ktab('AFC')}</div><div><div class="divh">NFC</div>${ktab('NFC')}</div></div></section>
  <section><h2>Record by Month</h2><p class="note">Each week counts in the month of its NFL Sunday (week 1 is the first Sunday after Labor Day). Best month needs 4+ games.</p>
  <div class="tabs" role="group" aria-label="Games"><button type="button" data-cal="0" aria-pressed="${!CAL_ALL}">Regular season</button><button type="button" data-cal="1" aria-pressed="${CAL_ALL}">Including playoffs</button></div>
  ${table([{ h: 'Franchise', l: 1, v: r => fname(r.f, CUR), f: r => flink(r.f, CUR) }, ...MON.map((m, i) => ({ h: m, l: 1, v: r => { const o = r.a[i]; return (o.w + o.t / 2) / Math.max(1, o.w + o.l + o.t) + (o.w + o.l + o.t ? 1 : 0); }, f: r => cell(r.a[i]) })), { h: 'Best Month', l: 1, v: r => r.best }], mrows, { sort: 0, dir: 1 })}</section>`;
}
function calendarAfter() { document.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => { CAL_ALL = b.dataset.cal === '1'; const y = scrollY; route(); scrollTo(0, y); }); }

/* ================= RECORDS: MILESTONES (when each franchise reached each landmark) ================= */
const MILE = (() => {
  const DEF = []; const d = (grp, name, key, th) => DEF.push({ grp, name, key, th, id: DEF.length });
  for (const v of [5000, 10000, 15000, 20000, 25000]) d('Points', `${fmt(v)} Points – Regular Season`, 'rsPts', v);
  for (const v of [5000, 10000, 15000, 20000, 25000]) d('Points', `${fmt(v)} Points – All Games`, 'allPts', v);
  for (const v of [1000, 2000, 3000]) d('Points', `${fmt(v)} Points – Postseason`, 'poPts', v);
  for (const v of [2500, 5000, 7500, 10000]) d('Points', `${fmt(v)} Points – Division Games`, 'divPts', v);
  for (const v of [2500, 5000, 7500, 10000, 12500]) d('Points', `${fmt(v)} Points – Conference Games`, 'confPts', v);
  for (const [k, n, vs] of [['rsW', 'Regular Season', [50, 100, 150]], ['allW', 'All Games', [50, 100, 150]], ['divW', 'Division Games', [25, 50, 75]], ['confW', 'Conference Games', [25, 50, 75, 100]], ['poW', 'Postseason', [5, 10, 15, 20]]]) for (const v of vs) d('Wins', `${v} Wins – ${n}`, k, v);
  for (const [k, n, vs] of [['rsL', 'Regular Season', [50, 100, 150]], ['allL', 'All Games', [50, 100, 150]], ['divL', 'Division Games', [25, 50, 75]], ['confL', 'Conference Games', [25, 50, 75, 100]], ['poL', 'Postseason', [5, 10]]]) for (const v of vs) d('Losses', `${v} Losses – ${n}`, k, v);
  d('Other', '5 Ties – Regular Season', 'rsT', 5); d('Other', '10 High-Point Weeks', 'hp', 10); d('Other', '20 High-Point Weeks', 'hp', 20);
  for (const v of [80, 90, 100]) d('Big Games', `${v}-Point Win`, 'bigWin', v);
  for (const v of [150, 175, 200]) d('Big Games', `${v}-Point Game`, 'bigGame', v);
  const SC = { rsPts: 'rsG', allPts: 'allG', poPts: 'poG', divPts: 'divG', confPts: 'confG', rsW: 'rsG', allW: 'allG', divW: 'divG', confW: 'confG', poW: 'poG', rsL: 'rsG', allL: 'allG', divL: 'divG', confL: 'confG', poL: 'poG', rsT: 'rsG', hp: 'rsG', bigWin: 'allG', bigGame: 'allG' };
  const hpw = {}; { const wk = {}; for (const g of G) if (g.t === 'R') { const k = g.y + '-' + g.w; (wk[k] ||= []).push([g.a, g.pa], [g.b, g.pb]); }
    for (const [k, l] of Object.entries(wk)) { if (l.length < 8) continue; const mx = Math.max(...l.map(x => x[1])); const top = l.filter(x => x[1] === mx); for (const [f] of top) hpw[k + '|' + f] = 1 / top.length; } }
  const C = {}, hits = DEF.map(() => []), seen = DEF.map(() => new Set());
  const games = G.slice().sort((a, b) => a.y - b.y || a.w - b.w);
  for (const g of games) for (const f of [g.a, g.b]) {
    const s = side(g, f), o = s.opp, c = C[f] ||= {}; const inc = (k, v) => { const b = c[k] || 0; c[k] = b + v; return [b, c[k]]; };
    const R_ = g.t === 'R', win = s.pf > s.pa, loss = s.pf < s.pa, tie = !win && !loss;
    const dv = R_ && F[f]?.[g.y]?.div && F[f][g.y].div === F[o]?.[g.y]?.div, cf = R_ && confOf(f, g.y) && confOf(f, g.y) === confOf(o, g.y);
    const ch = {}; const up = (k, v) => { const [b, a] = inc(k, v); ch[k] = [b, a]; };
    up('allG', 1); up('allPts', s.pf); if (win) up('allW', 1); if (loss) up('allL', 1);
    if (R_) { up('rsG', 1); up('rsPts', s.pf); if (win) up('rsW', 1); if (loss) up('rsL', 1); if (tie) up('rsT', 1); const h = hpw[g.y + '-' + g.w + '|' + f]; if (h) up('hp', h); }
    else { up('poG', 1); up('poPts', s.pf); if (win) up('poW', 1); if (loss) up('poL', 1); }
    if (dv) { up('divG', 1); up('divPts', s.pf); if (win) up('divW', 1); if (loss) up('divL', 1); }
    if (cf) { up('confG', 1); up('confPts', s.pf); if (win) up('confW', 1); if (loss) up('confL', 1); }
    for (const m of DEF) {
      if (m.key === 'bigWin' || m.key === 'bigGame') { const v = m.key === 'bigWin' ? s.pf - s.pa : s.pf; if (v >= m.th && !seen[m.id].has(f)) { seen[m.id].add(f); hits[m.id].push({ f, y: g.y, w: g.w, n: c.allG, o, sc: `${fmt(s.pf)}–${fmt(s.pa)}` }); } continue; }
      const x = ch[m.key]; if (x && x[0] < m.th && x[1] >= m.th) hits[m.id].push({ f, y: g.y, w: g.w, n: c[SC[m.key]], o, sc: `${fmt(s.pf)}–${fmt(s.pa)}` }); } }
  const count = (key, th, f) => key === 'bigWin' ? G.filter(g => (g.a === f && g.pa - g.pb >= th) || (g.b === f && g.pb - g.pa >= th)).length : key === 'bigGame' ? G.filter(g => (g.a === f && g.pa >= th) || (g.b === f && g.pb >= th)).length : (C[f]?.[key] || 0);
  /* perfect records in a completed regular season */
  const perfect = { season: [], div: [], conf: [] };
  const regDone = y => y !== CUR || !SCHED.length;
  { const ss = {}; for (const g of G) { if (g.t !== 'R' || !regDone(g.y)) continue; for (const f of [g.a, g.b]) { const s = side(g, f), o = s.opp; const z = ss[f + '|' + g.y] ||= { f, y: g.y, w: 0, l: 0, t: 0, dw: 0, dl: 0, dt: 0, cw: 0, cl: 0, ct: 0 };
      const r = s.pf > s.pa ? 'w' : s.pf < s.pa ? 'l' : 't'; z[r]++; if (F[f]?.[g.y]?.div && F[f][g.y].div === F[o]?.[g.y]?.div) z['d' + r]++; if (confOf(f, g.y) && confOf(f, g.y) === confOf(o, g.y)) z['c' + r]++; } }
    for (const z of Object.values(ss)) { if (z.w && !z.l && !z.t) perfect.season.push(z); if (z.dw && !z.dl && !z.dt) perfect.div.push(z); if (z.cw && !z.cl && !z.ct) perfect.conf.push(z); }
    for (const k in perfect) perfect[k].sort((a, b) => a.y - b.y); }
  return { DEF, hits, C, count, perfect };
})();
let MILE_SEL = null;
function viewMilestones() {
  const sel = MILE.DEF.find(m => m.id === MILE_SEL) || MILE.DEF.find(m => m.name === '100 Wins – All Games');
  const grps = [...new Set(MILE.DEF.map(m => m.grp))];
  const hits = MILE.hits[sel.id];
  const active = Object.keys(F).filter(f => F[f][CUR]);
  const notYet = sel.key === 'bigWin' || sel.key === 'bigGame' ? [] : active.filter(f => !hits.some(h => h.f === f)).map(f => ({ f, v: MILE.count(sel.key, sel.th, f) })).sort((a, b) => b.v - a.v).slice(0, 8);
  const unit = /Points/.test(sel.name) ? 'pts' : /High-Point/.test(sel.name) ? 'weeks' : /Wins/.test(sel.name) ? 'wins' : /Losses/.test(sel.name) ? 'losses' : 'ties';
  const watch = (RB.milestones || []).filter(m => m.rows.length).map(m => `<div><div class="divh">${esc(m.name)}</div><ul class="tbl">${m.rows.slice(0, 4).map(r => `<li>${flink(r.fid, CUR)} <span class="note">${fmt(round1(r.away))} from ${fmt(r.next)}</span></li>`).join('')}</ul></div>`).join('');
  const per = (title, list, k) => `<div><div class="divh">${title}</div><ul class="tbl">${list.map(z => `<li>${flink(z.f, z.y)} <span class="note">${z.y} · ${k === 'season' ? `${z.w}-0` : k === 'div' ? `${z.dw}-0 in the division` : `${z.cw}-0 in the conference`}</span></li>`).join('') || '<li class="note">None yet</li>'}</ul></div>`;
  return `<div><h1>Milestones</h1><p class="sub">When each franchise reached each landmark, with the game number it took. Franchises carry their totals through name changes.</p></div>
  <section><h2>Pick a Milestone</h2><div class="ctrl"><select id="milesel">${grps.map(g => `<optgroup label="${esc(g)}">${MILE.DEF.filter(m => m.grp === g).map(m => `<option value="${m.id}" ${m === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
  <div class="grid2"><div>${table([{ h: '#', v: r => r.i }, { h: 'Franchise', l: 1, v: r => fname(r.f, r.y), f: r => flink(r.f, r.y) }, { h: 'Reached', l: 1, v: r => r.y * 100 + r.w, f: r => `${r.y} wk ${r.w}` }, { h: 'Game', v: r => r.n, tip: 'Games played (of that kind) when the milestone was reached' }, { h: 'In the Game', l: 1, v: r => r.sc, f: r => `${esc(r.sc)} v ${esc(fname(r.o, r.y))}` }], hits.map((h, i) => ({ ...h, i: i + 1 })), { sort: 0, dir: 1 })}</div>
  <div>${notYet.length ? `<div class="divh">Still to get there</div>${table([{ h: 'Franchise', l: 1, v: r => fname(r.f, CUR), f: r => flink(r.f, CUR) }, { h: 'Now', v: r => r.v, f: r => `${fmt(round1(r.v))} ${unit}` }, { h: 'To Go', v: r => sel.th - r.v, f: r => fmt(round1(sel.th - r.v)) }], notYet, { sort: 1 })}` : ''}</div></div></section>
  <section><h2>Coming Up</h2><p class="note">Current franchises closest to their next round number.</p><div class="grid3">${watch}</div></section>
  <section><h2>Perfect Records</h2><p class="note">Completed regular seasons with no losses or ties.</p><div class="grid3">${per('Unbeaten season', MILE.perfect.season, 'season')}${per('Unbeaten in the division', MILE.perfect.div, 'div')}${per('Unbeaten in the conference', MILE.perfect.conf, 'conf')}</div></section>`;
}
function milestonesAfter() { const s = document.getElementById('milesel'); if (s) s.onchange = () => { MILE_SEL = +s.value; route(); }; }

/* ================= RULES: RULE BOOK (data/rulebook.json, updated each off-season) ================= */
let RBK_Q = '';
function rbkBlock(b) {
  if (b.p) return `<p>${esc(b.p)}</p>`;
  if (b.h) return `<h4 class="rbk-h">${esc(b.h)}</h4>`;
  if (b.ol) return `<ol class="rbk-l">${b.ol.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
  if (b.ul) return `<ul class="rbk-l">${b.ul.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (b.table) return `<div class="tw"><table><thead><tr>${b.table.head.map((h, i) => `<th class="ns l">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map(r => `<tr>${r.map(c => `<td class="l" style="white-space:normal">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  return '';
}
const rbkText = s => [s.n, s.title, ...s.body.map(b => b.p || b.h || (b.ol || b.ul || []).join(' ') || (b.table ? b.table.rows.flat().join(' ') : ''))].join(' ').toLowerCase();
function viewRulebook() {
  const R = DB.rulebook; if (!R) return '<section><p class="note">The rule book hasn\'t been loaded yet.</p></section>';
  return `<section><h2>LNFFL Rule Book ${R.edition}</h2><p class="sub" style="margin-top:0">${esc(R.lead)}</p>
  <div class="rbk-find"><input type="search" id="rbkq" placeholder="Find a rule, e.g. IR, trade, tiebreaker" aria-label="Find a rule" value="${esc(RBK_Q)}"><span class="note" id="rbkn"></span></div>
  <div class="chips rbk-toc">${R.articles.map(a => `<button type="button" class="chip" data-rbk="${a.n}">${a.n}. ${esc(a.title)}</button>`).join('')}<button type="button" class="chip" data-rbk="chg">What changed in ${R.edition}</button></div></section>
  ${R.open && R.open.length ? `<div class="banner"><b>Still to be confirmed:</b> ${R.open.map(esc).join(' ')}</div>` : ''}
  ${R.articles.map(a => `<section class="rbk-art" id="rbk-${a.n}"><h2>Article ${a.n} · ${esc(a.title)}</h2>${a.sections.map(s => `<div class="rbk-sec" data-t="${esc(rbkText(s))}"><h3>Section ${esc(s.n)} ${esc(s.title)}</h3>${s.body.map(rbkBlock).join('')}</div>`).join('')}</section>`).join('')}
  <section class="rbk-art" id="rbk-chg"><h2>What changed in ${R.edition}</h2><div class="rbk-sec" data-t="changes"><p>Changes from the 2020 edition of the rule book.</p>${rbkBlock({ table: { head: ['Rule', '2020 edition', R.edition + ' edition'], rows: R.changes } })}</div></section>
  <p class="note">Rule book ${R.edition} edition, last updated ${esc(R.updated)}. In any dispute the Competition Committee's ruling is final (Section 1.02).</p>`;
}
function rulebookAfter() {
  document.querySelectorAll('[data-rbk]').forEach(b => b.onclick = () => { const el = document.getElementById('rbk-' + b.dataset.rbk); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const q = document.getElementById('rbkq'), n = document.getElementById('rbkn');
  const run = () => { RBK_Q = q.value.trim().toLowerCase(); let hit = 0;
    document.querySelectorAll('.rbk-sec').forEach(s => { const on = !RBK_Q || s.dataset.t.includes(RBK_Q); s.hidden = !on; if (on) hit++; });
    document.querySelectorAll('.rbk-art').forEach(a => { a.hidden = !a.querySelector('.rbk-sec:not([hidden])'); });
    n.textContent = RBK_Q ? `${hit} section${hit === 1 ? '' : 's'} match` : ''; };
  if (q) { q.oninput = run; run(); }
}
document.head.insertAdjacentHTML('beforeend', `<style>
.rbk-find{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:10px}
.rbk-find input{font:15px var(--body);padding:7px 10px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--fg);width:min(100%,360px)}
.rbk-toc .chip{cursor:pointer;border:0}
.rbk-art{scroll-margin-top:12px;display:flex;flex-direction:column;gap:14px}
.rbk-sec{max-width:80ch;min-width:0;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:8px}.rbk-art{min-width:0}.rbk-sec .tw{max-width:100%}.rbk-sec th{white-space:normal}
.rbk-sec h3{margin:0}.rbk-sec p{margin:0}
.rbk-h{margin:6px 0 0;font:600 16px var(--display);letter-spacing:.03em;text-transform:uppercase;color:var(--muted)}
.rbk-l{margin:0;padding-left:22px}.rbk-l li{margin:3px 0}
</style>`);

