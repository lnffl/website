import test from 'node:test';
import assert from 'node:assert/strict';
import { pullLeague, pullInjuries, pullPicks, isWeekFinal, latestScoredWeek } from '../tools/pull.mjs';

const noSleep = async () => {};
/* a fake MFL: answers by TYPE (and W) from a table, records the queries asked */
function fakeMfl(table) {
  const asked = [];
  const fetchImpl = async (url) => {
    const u = new URL(url); const q = Object.fromEntries(u.searchParams);
    asked.push(q);
    const key = q.TYPE + (q.W ? ':' + q.W : '') + (q.BRACKET_ID ? ':' + q.BRACKET_ID : '');
    const body = table[key] ?? table[q.TYPE];
    if (body === undefined) throw new Error('unexpected query ' + key);
    if (body === 429) return { status: 429, ok: false, json: async () => ({}) };
    return { status: 200, ok: true, json: async () => body };
  };
  return { fetchImpl, asked };
}

const LEAGUE = { league: { name: 'Scott Hanson Trophy 2026', endWeek: '2', lastRegularSeasonWeek: '1', startWeek: '1',
  starters: { count: '9' }, divisions: {}, conferences: {},
  franchises: { franchise: [{ id: '0001', name: 'Airdrie Seahawks', owner_name: 'Euan Craig', division: '04', icon: 'x.png' },
                            { id: '0002', name: 'Laverock Risers', owner_name: 'Grant Brown', division: '02' }] } } };
const WEEK1 = { weeklyResults: { matchup: [{ regularSeason: '1', franchise: [
  { id: '0001', score: '101.5', result: 'W', isHome: '1', opt_pts: '120', player: [{ id: '10700', status: 'starter', score: '20' }, { id: '11244', status: 'nonstarter', score: '3' }] },
  { id: '0002', score: '90', result: 'L', isHome: '0', player: { id: '12437', status: 'starter', score: '9' } }] }] } };
const WEEK2 = { weeklyResults: { franchise: [{ id: '0001' }, { id: '0002' }] } };   /* next week, as MFL serves it without a login */
const TABLE = {
  league: LEAGUE, 'weeklyResults:1': WEEK1, 'weeklyResults:2': WEEK2,
  'projectedScores:2': { projectedScores: { week: '2', playerScore: [{ id: '10700', score: '18' }, { id: '99', score: '' }] } },
  draftResults: { draftResults: { draftUnit: { draftPick: [{ round: '01', pick: '01', franchise: '0002', player: '17059', timestamp: '1' }] } } },
  playoffBrackets: { playoffBrackets: { playoffBracket: { id: '1', name: 'Larkybowl' } } },
  'playoffBracket:1': { playoffBracket: { playoffRound: [] } },
  leagueStandings: { leagueStandings: { franchise: [{ id: '0001', divwlt: '1-0-0', confwlt: '1-0-0', strk: 'W1', h2hwlt: '1-0-0' }] } },
  transactions: { transactions: { transaction: [{ type: 'TRADE', timestamp: '5', franchise: '0001', franchise2: '0002', franchise1_gave_up: 'a,', franchise2_gave_up: 'b,' },
                                                { type: 'FREE_AGENT', timestamp: '6', franchise: '0001', transaction: '|1,' }, { type: 'LOCK', timestamp: '7' }] } },
  players: { players: { player: [{ id: '10700', name: 'Allen, Josh', position: 'QB', team: 'BUF' }] } },
  auctionResults: { auctionResults: {} },
  schedule: { schedule: { weeklySchedule: [{ week: '1', matchup: [] }, { week: '2', matchup: { franchise: [{ id: '0002', isHome: '0' }, { id: '0001', isHome: '1' }] } }] } },
  rosters: { rosters: { franchise: [{ id: '0001', player: [{ id: '10700' }, { id: '11244' }] }, { id: '0002', player: { id: '12437' } }] } },
};

test('pullLeague returns the same shape as update2026.js, plus rosters', async () => {
  const { fetchImpl, asked } = fakeMfl(TABLE);
  const out = await pullLeague({ year: 2026, league: 66918, fetchImpl, sleep: noSleep });
  assert.equal(out.year, 2026);
  assert.equal(out.weeks.length, 2);
  assert.deepEqual(out.league.franchises[0], { id: '0001', name: 'Airdrie Seahawks', owner: 'Euan Craig', div: '04', icon: 'x.png' });
  assert.deepEqual(out.weeks[0].m[0], ['1', [['0001', '101.5', 'W', '1', '120', [['10700', 1, '20'], ['11244', 0, '3']]], ['0002', '90', 'L', '0', null, [['12437', 1, '9']]]]]);
  /* unplayed week: MFL lists no matchups without a login, so fixtures come from the public schedule */
  assert.deepEqual(out.weeks[1].m, [['0', [['0002', null, '', '0', null, []], ['0001', null, '', '1', null, []]]]]);
  assert.deepEqual(out.proj, { w: 2, p: { '10700': 18 } });
  assert.deepEqual(out.draft, [[['01', '01', '0002', '17059', '1']]]);
  assert.equal(out.tx.length, 2);
  assert.deepEqual(out.players['10700'], ['Allen, Josh', 'QB', 'BUF']);
  assert.deepEqual(out.rosters, { '0001': ['10700', '11244'], '0002': ['12437'] });
  assert.ok(asked.every(q => q.JSON === '1'));
  assert.ok(asked.filter(q => q.TYPE !== 'players').every(q => q.L === '66918'));
});

test('pullLeague gives up with "rate limited" after 8 refusals', async () => {
  const { fetchImpl } = fakeMfl({ league: 429 });
  await assert.rejects(pullLeague({ year: 2026, league: 66918, fetchImpl, sleep: noSleep }), /rate limited/);
});

test('pullInjuries returns weekly reports, the live report and byes', async () => {
  const { fetchImpl } = fakeMfl({
    'injuries:1': { injuries: { week: '1', timestamp: '100', injury: [{ id: '1', status: 'Out', details: 'Knee' }] } },
    'injuries:2': { injuries: { week: '2' } },
    injuries: { injuries: { week: '3', timestamp: '300', injury: { id: '2', status: 'Questionable' } } },
    nflByeWeeks: { nflByeWeeks: { team: [{ id: 'BUF', bye_week: '7' }] } },
  });
  const out = await pullInjuries({ year: 2026, fetchImpl, sleep: noSleep });
  assert.deepEqual(out.reports, { 1: { ts: 100, p: { '1': ['Out', 'Knee'] } } });
  assert.deepEqual(out.live, { week: 3, ts: 300, p: { '2': ['Questionable', ''] } });
  assert.deepEqual(out.byes, { BUF: 7 });
});

const sched = (...games) => ({ nflSchedule: { matchup: games.map(([k, s]) => ({ kickoff: String(k), gameSecondsRemaining: s })) } });
test('isWeekFinal is false while any game has time left', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:14': sched([1000, '0'], [2000, '1800']) });
  assert.equal(await isWeekFinal({ year: 2026, week: 14, fetchImpl, sleep: noSleep, now: 3000 }), false);
});
test('isWeekFinal is true when every game has kicked off and finished', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:14': sched([1000, '0'], [2000, '0']) });
  assert.equal(await isWeekFinal({ year: 2026, week: 14, fetchImpl, sleep: noSleep, now: 3000 }), true);
});
test('isWeekFinal is false before a game has kicked off, even at 0 seconds', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:15': sched([1000, '0'], [5000, '0']) });
  assert.equal(await isWeekFinal({ year: 2026, week: 15, fetchImpl, sleep: noSleep, now: 3000 }), false);
});
test('isWeekFinal is true 12 hours after the last kickoff whatever MFL says', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:14': sched([1000, '900']) });
  assert.equal(await isWeekFinal({ year: 2026, week: 14, fetchImpl, sleep: noSleep, now: 1000 + 12 * 3600 + 1 }), true);
});
test('latestScoredWeek is the last week with any score', () => {
  const weeks = [{ w: 1, m: [['1', [['0001', '10', 'W', '1', null, []]]]] }, { w: 2, m: [['1', [['0001', null, '', '1', null, []]]]] }];
  assert.equal(latestScoredWeek(weeks), 1);
  assert.equal(latestScoredWeek([{ w: 1, m: [] }]), null);
});

import { lineupsOnlyNeeded } from '../tools/pull.mjs';
test('lineupsOnlyNeeded is true while the week after the last scored one is under way', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:13': sched([1000, '0']), 'nflSchedule:14': sched([2000, '0'], [9000, '3600']) });
  assert.equal(await lineupsOnlyNeeded({ year: 2026, latest: 13, endWeek: 18, fetchImpl, sleep: noSleep, now: 3000 }), true);
});
test('lineupsOnlyNeeded is false between weeks', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:13': sched([1000, '0']), 'nflSchedule:14': sched([5000, '3600']) });
  assert.equal(await lineupsOnlyNeeded({ year: 2026, latest: 13, endWeek: 18, fetchImpl, sleep: noSleep, now: 3000 }), false);
});
test('lineupsOnlyNeeded is true while the last scored week is unfinished', async () => {
  const { fetchImpl } = fakeMfl({ 'nflSchedule:13': sched([1000, '0'], [2000, '600']), 'nflSchedule:14': sched([9000, '3600']) });
  assert.equal(await lineupsOnlyNeeded({ year: 2026, latest: 13, endWeek: 18, fetchImpl, sleep: noSleep, now: 3000 }), true);
});

test('an MFL error message sent as a normal reply stops the pull instead of blanking that week', async () => {
  const { fetchImpl } = fakeMfl({ league: LEAGUE, 'weeklyResults:1': { error: { $t: 'Database temporarily unavailable' } }, weeklyResults: { weeklyResults: {} } });
  await assert.rejects(pullLeague({ fetchImpl, sleep: noSleep }), /MFL error.*Database temporarily unavailable/);
});

test('pullPicks lists every future draft pick as [owner, year, round, original team]', async () => {
  const { fetchImpl, asked } = fakeMfl({ futureDraftPicks: { futureDraftPicks: { franchise: [
    { id: '0001', futureDraftPick: [{ round: '2', year: '2027', originalPickFor: '0001' }, { originalPickFor: '0032', year: '2028', round: '2' }] },
    { id: '0002', futureDraftPick: { originalPickFor: '0007', year: '2027', round: '1' } },
    { id: '0003' }] } } });
  const out = await pullPicks({ year: 2026, league: 66918, fetchImpl, sleep: noSleep });
  assert.deepEqual(out.picks, [['0001', 2027, 2, '0001'], ['0001', 2028, 2, '0032'], ['0002', 2027, 1, '0007']]);
  assert.match(out.asof, /^\d{4}-\d\d-\d\dT/);
  assert.equal(asked[0].L, '66918');
});

test('a dropped connection or a 5xx from MFL is retried; it gives up only after repeated failures', async () => {
  const ok = fakeMfl({ futureDraftPicks: { futureDraftPicks: { franchise: [{ id: '0001', futureDraftPick: { round: '1', year: '2027', originalPickFor: '0001' } }] } } });
  let n = 0;
  const flaky = async (url, o) => { n++; if (n === 1) throw new TypeError('fetch failed'); if (n === 2) return new Response('busy', { status: 503 }); return ok.fetchImpl(url, o); };
  const out = await pullPicks({ year: 2026, league: 66918, fetchImpl: flaky, sleep: noSleep });
  assert.deepEqual(out.picks, [['0001', 2027, 1, '0001']]);
  assert.equal(n, 3);
  await assert.rejects(pullPicks({ year: 2026, league: 66918, fetchImpl: async () => { throw new TypeError('fetch failed'); }, sleep: noSleep }), /fetch failed/);
});
