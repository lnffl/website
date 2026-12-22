/* Server-side MFL pull for the scheduled update (GitHub Actions). Same output as the browser scripts
   tools/update2026.js and tools/injuries2026.js, so tools/merge2026.py folds it in unchanged, plus `rosters`
   (public; used by the Playoff Simulator in place of next week's private lineups).
   No login: MFL doesn't show the coming week's submitted lineups without one, so those come from the
   commissioner's lineups push instead (tools/push_lineups.js).
   Usage: node tools/pull.mjs --out data/pull   -> writes lnffl.json, lnffl_injuries.json and prints
   {"lineupsOnly": true|false} (true while the latest scored week still has games to finish). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { seasonYear } from './schedule.mjs';

export const YEAR = seasonYear(Date.now() / 1000), LEAGUE = 66918;
const HOST = 'https://api.myfantasyleague.com';   // league requests are redirected to the league's own host
const UA = 'lnffl-site-updater';
const arr = x => x == null ? [] : Array.isArray(x) ? x : [x];
const realSleep = t => new Promise(r => setTimeout(r, t));

function getter({ year, league, fetchImpl = fetch, sleep = realSleep, host = HOST, gap = 600 }) {
  return async (q, withLeague = true) => {
    const url = `${host}/${year}/export?${q}${withLeague && league ? `&L=${league}` : ''}&JSON=1`;
    for (let i = 0; i < 8; i++) {
      /* a dropped connection or a 5xx is usually MFL having a moment: wait and try again, up to the last attempt */
      let r;
      try { r = await fetchImpl(url, { headers: { 'User-Agent': UA } }); } catch (e) { if (i === 7) throw e; await sleep(2500 * (i + 1)); continue; }
      if (r.status === 429 || (r.status >= 500 && i < 7)) { await sleep(2500 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`MFL ${r.status}: ${q}`);
      const j = await r.json();
      /* MFL sometimes answers an error with status 200: never treat that as an empty result */
      if (j && j.error) throw new Error('MFL error for ' + q + ': ' + (j.error.$t || JSON.stringify(j.error)));
      await sleep(gap); return j;
    }
    throw new Error('rate limited: ' + q);
  };
}

/* the season to pull: the date's, or in the spring and summer the finished one until MFL has the new league */
export async function pullSeason({ now = Date.now() / 1000, league = LEAGUE, fetchImpl, sleep, host } = {}) {
  const year = seasonYear(now), month = new Date(now * 1000).getUTCMonth() + 1;
  if (month < 3) return year;
  try { await getter({ year, league, fetchImpl, sleep, host })('TYPE=league'); return year; } catch (e) {
    if (month >= 9 || !/^MFL (404|error)/.test(e.message)) throw e;
    console.warn(`MFL has no ${year} league yet, so ${year - 1} is used`); return year - 1;
  }
}

export async function pullLeague({ year = YEAR, league = LEAGUE, fetchImpl, sleep, host } = {}) {
  const get = getter({ year, league, fetchImpl, sleep, host });
  const lg = (await get('TYPE=league')).league;
  const leagueOut = { name: lg.name, endWeek: lg.endWeek, lastReg: lg.lastRegularSeasonWeek, startWeek: lg.startWeek, starters: lg.starters, divisions: lg.divisions, conferences: lg.conferences,
    franchises: arr(lg.franchises.franchise).map(f => ({ id: f.id, name: f.name, owner: f.owner_name || '', div: f.division, icon: f.icon || f.logo || '' })) };
  const weeks = [];
  for (let w = 1; w <= +lg.endWeek; w++) {
    const r = (await get(`TYPE=weeklyResults&W=${w}`)).weeklyResults || {};
    const m = arr(r.matchup).map(x => [x.regularSeason || '0', arr(x.franchise).map(f => [f.id, f.score ?? null, f.result || '', f.isHome || '0', f.opt_pts || null,
      arr(f.player).map(p => [p.id, p.status === 'starter' ? 1 : 0, p.score ?? null])])]);
    weeks.push({ w, m });
  }
  /* unplayed weeks: without a login MFL lists no matchups, so take the fixtures from the public schedule */
  const sch = arr(((await get('TYPE=schedule')).schedule || {}).weeklySchedule);
  for (const wk of weeks) {
    if (wk.m.length) continue;
    const s = sch.find(x => +x.week === wk.w);
    wk.m = arr(s?.matchup).map(x => [wk.w <= +lg.lastRegularSeasonWeek ? '1' : '0', arr(x.franchise).map(f => [f.id, null, '', f.isHome || '0', null, []])]);
  }
  /* the next week to be played (no scores yet): add MFL's projections for it */
  const nextW = (weeks.find(w => w.m.length && w.m.every(m => m[1].every(f => f[1] == null)))
    || weeks.find(w => !w.m.length && w.w > (latestScoredWeek(weeks) || 0)) || {}).w || null;
  let proj = null;
  if (nextW) {
    const pj = (await get(`TYPE=projectedScores&W=${nextW}`)).projectedScores || {};
    proj = { w: nextW, p: Object.fromEntries(arr(pj.playerScore).filter(p => p.score !== '' && p.score != null).map(p => [p.id, +p.score])) };
  }
  const dr = (await get('TYPE=draftResults')).draftResults || {};
  const draft = arr(dr.draftUnit).map(u => arr(u.draftPick).map(p => [p.round, p.pick, p.franchise, p.player, p.timestamp]));
  const auction = arr(((await get('TYPE=auctionResults')).auctionResults || {}).auctionUnit).flatMap(u => arr(u.auction)).map(a => [a.franchise, a.player, a.winningBid, a.lastBidTime]);
  const brackets = {};
  for (const b of arr(((await get('TYPE=playoffBrackets')).playoffBrackets || {}).playoffBracket))
    brackets[b.id] = { meta: b, res: (await get(`TYPE=playoffBracket&BRACKET_ID=${b.id}`)).playoffBracket || {} };
  const standings = arr((await get('TYPE=leagueStandings')).leagueStandings.franchise).map(f => [f.id, f.divwlt, f.confwlt, f.strk, f.h2hwlt]);
  const tx = [];
  for (const t of arr(((await get('TYPE=transactions')).transactions || {}).transaction)) {
    if (t.type === 'TRADE') tx.push(['T', t.timestamp, t.franchise, t.franchise2, t.franchise1_gave_up, t.franchise2_gave_up]);
    else if (t.type === 'FREE_AGENT') tx.push(['F', t.timestamp, t.franchise, t.transaction]);
    else if (t.type === 'BBID_WAIVER') tx.push(['B', t.timestamp, t.franchise, t.transaction]);
  }
  const players = {};
  for (const p of arr((await get('TYPE=players', false)).players.player)) players[p.id] = [p.name, p.position, p.team];
  const rosters = {};
  for (const f of arr((await get('TYPE=rosters')).rosters.franchise)) rosters[f.id] = arr(f.player).map(p => p.id);
  return { year, pulled: new Date().toISOString(), league: leagueOut, weeks, draft, auction, brackets, standings, tx, players, proj, rosters };
}

/* who owns every future draft pick (trades included), from MFL's public export: [owner, year, round, original team] */
export async function pullPicks({ year = YEAR, league = LEAGUE, fetchImpl, sleep, host } = {}) {
  const get = getter({ year, league, fetchImpl, sleep, host });
  const picks = [];
  for (const f of arr(((await get('TYPE=futureDraftPicks')).futureDraftPicks || {}).franchise))
    for (const p of arr(f.futureDraftPick)) picks.push([f.id, +p.year, +p.round, p.originalPickFor]);
  return { asof: new Date().toISOString(), picks };
}

/* a new league lists only later drafts' picks, so until its own draft is held the draft order keeps the owners it has */
export const keepPicks = (league, picks) => !league.draft.some(u => u.some(p => p[3] && p[3] !== '----')) && picks.some(p => p[1] === league.year);

export async function pullInjuries({ year = YEAR, fetchImpl, sleep, host } = {}) {
  const get = getter({ year, league: null, fetchImpl, sleep, host, gap: 400 });
  const pack = inj => Object.fromEntries(arr(inj?.injury).map(x => [x.id, [x.status, x.details || '']]));
  const reports = {};
  for (let w = 1; w <= 18; w++) { const r = (await get(`TYPE=injuries&W=${w}`)).injuries; if (!r?.timestamp) break; reports[w] = { ts: +r.timestamp, p: pack(r) }; }
  const live = (await get('TYPE=injuries')).injuries;
  const byes = {}; for (const t of arr((await get('TYPE=nflByeWeeks')).nflByeWeeks?.team)) byes[t.id] = +t.bye_week;
  return { year, pulled: new Date().toISOString(), reports, live: { week: +live.week, ts: +live.timestamp, p: pack(live) }, byes };
}

/* the last week in the pull with any franchise score */
export function latestScoredWeek(weeks) {
  let last = null;
  for (const w of weeks) if (w.m.some(m => m[1].some(f => f[1] != null))) last = w.w;
  return last;
}

/* a week is final once every NFL game has kicked off and has no time left, or 12 hours after the last kickoff */
export async function isWeekFinal({ year = YEAR, week, fetchImpl, sleep, host, now = Date.now() / 1000 }) {
  const get = getter({ year, league: null, fetchImpl, sleep, host, gap: 0 });
  const games = arr(((await get(`TYPE=nflSchedule&W=${week}`)).nflSchedule || {}).matchup);
  if (!games.length) return false;
  const kicks = games.map(g => +g.kickoff);
  if (now > Math.max(...kicks) + 12 * 3600) return true;
  return games.every(g => +g.kickoff <= now && String(g.gameSecondsRemaining) === '0');
}

/* true while results mustn't be saved: the last scored week has games left, or the week after it has kicked off
   and isn't finished. Then merge runs with --lineups-only. */
export async function lineupsOnlyNeeded({ year = YEAR, latest, endWeek, fetchImpl, sleep, host, now = Date.now() / 1000 }) {
  for (const week of [latest, (latest || 0) + 1]) {
    if (!week || week > endWeek) continue;
    const get = getter({ year, league: null, fetchImpl, sleep, host, gap: 0 });
    const games = arr(((await get(`TYPE=nflSchedule&W=${week}`)).nflSchedule || {}).matchup);
    if (!games.some(g => +g.kickoff <= now)) continue;
    if (!(await isWeekFinal({ year, week, fetchImpl, sleep, host, now }))) return true;
  }
  return false;
}

async function main() {
  const i = process.argv.indexOf('--out'); const out = i > 0 ? process.argv[i + 1] : 'data/pull';
  mkdirSync(out, { recursive: true });
  const year = await pullSeason();
  const league = await pullLeague({ year });
  const inj = await pullInjuries({ year });
  const lw = latestScoredWeek(league.weeks);
  const lineupsOnly = await lineupsOnlyNeeded({ year, latest: lw, endWeek: +league.league.endWeek });
  writeFileSync(join(out, 'lnffl.json'), JSON.stringify(league));
  writeFileSync(join(out, 'lnffl_injuries.json'), JSON.stringify(inj));
  /* the draft order's pick owners: a failure here keeps the last good list (data/picks.json) rather than stopping the update */
  const had = existsSync('data/picks.json') ? JSON.parse(readFileSync('data/picks.json', 'utf8')).picks : [];
  if (!keepPicks(league, had)) try { writeFileSync('data/picks.json', JSON.stringify(await pullPicks({ year }))); } catch (e) { console.error('future draft picks not updated: ' + e.message); }
  console.log(JSON.stringify({ lineupsOnly, latestScoredWeek: lw, nextWeek: league.proj?.w ?? null }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(e => { console.error(e.stack || e); process.exit(1); });
}
