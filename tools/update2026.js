/* Run in the built-in browser on www45.myfantasyleague.com. Pulls the current LNFFL season from MFL's export API
   and downloads lnffl_2026.json, which tools/merge2026.py folds into the site data. */
(async () => {
  const Y = 2026, L = 66918, sleep = t => new Promise(r => setTimeout(r, t));
  const get = async (q) => { for (let i = 0; i < 8; i++) { const r = await fetch(`/${Y}/export?${q}&L=${L}&JSON=1`); if (r.status === 429) { await sleep(2500 * (i + 1)); continue; } const j = await r.json(); await sleep(600); return j; } throw new Error('rate limited: ' + q); };
  const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];
  const lg = (await get('TYPE=league')).league;
  const league = { name: lg.name, endWeek: lg.endWeek, lastReg: lg.lastRegularSeasonWeek, startWeek: lg.startWeek, starters: lg.starters, divisions: lg.divisions, conferences: lg.conferences,
    franchises: arr(lg.franchises.franchise).map(f => ({ id: f.id, name: f.name, owner: f.owner_name || '', div: f.division, icon: f.icon || f.logo || '' })) };
  const weeks = [];
  for (let w = 1; w <= +lg.endWeek; w++) {
    const r = (await get(`TYPE=weeklyResults&W=${w}`)).weeklyResults || {};
    const m = arr(r.matchup).map(x => [x.regularSeason || '0', arr(x.franchise).map(f => [f.id, f.score ?? null, f.result || '', f.isHome || '0', f.opt_pts || null,
      arr(f.player).map(p => [p.id, p.status === 'starter' ? 1 : 0, p.score ?? null])])]);
    weeks.push({ w, m });
  }
  /* the next week to be played: its submitted lineups are already in weeks; add MFL's projections for it */
  const curW = (weeks.find(w => w.m.length && w.m.every(m => m[1].every(f => f[1] == null))) || {}).w || null;
  let proj = null;
  if (curW) { const pj = (await get(`TYPE=projectedScores&W=${curW}`)).projectedScores || {}; proj = { w: curW, p: Object.fromEntries(arr(pj.playerScore).filter(p => p.score !== '' && p.score != null).map(p => [p.id, +p.score])) }; }
  const dr = (await get('TYPE=draftResults')).draftResults || {};
  const draft = arr(dr.draftUnit).map(u => arr(u.draftPick).map(p => [p.round, p.pick, p.franchise, p.player, p.timestamp]));
  const pb = arr(((await get('TYPE=playoffBrackets')).playoffBrackets || {}).playoffBracket);
  const brackets = {};
  for (const b of pb) brackets[b.id] = { meta: b, res: (await get(`TYPE=playoffBracket&BRACKET_ID=${b.id}`)).playoffBracket || {} };
  const standings = arr((await get('TYPE=leagueStandings')).leagueStandings.franchise).map(f => [f.id, f.divwlt, f.confwlt, f.strk, f.h2hwlt]);
  const tx = [];
  for (const t of arr((await get('TYPE=transactions')).transactions.transaction)) {
    if (t.type === 'TRADE') tx.push(['T', t.timestamp, t.franchise, t.franchise2, t.franchise1_gave_up, t.franchise2_gave_up]);
    else if (t.type === 'FREE_AGENT') tx.push(['F', t.timestamp, t.franchise, t.transaction]);
    else if (t.type === 'BBID_WAIVER') tx.push(['B', t.timestamp, t.franchise, t.transaction]);
  }
  const players = {};
  for (const p of arr((await get('TYPE=players')).players.player)) players[p.id] = [p.name, p.position, p.team];
  const out = { year: Y, pulled: new Date().toISOString(), league, weeks, draft, brackets, standings, tx, players, proj };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })); a.download = 'lnffl_2026.json'; document.body.appendChild(a); a.click(); a.remove();
  window.__lnffl = out;
  return { curW, proj: proj ? Object.keys(proj.p).length : 0, weeks: weeks.filter(w => w.m.some(m => m[1].some(f => f[1] != null))).length, picks: draft.flat().length, tx: tx.length, players: Object.keys(players).length };
})()
