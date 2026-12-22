import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seasonYear } from '../tools/schedule.mjs';
import { pullSeason, pullLeague, keepPicks } from '../tools/pull.mjs';

const at = (y, m, d) => Date.UTC(y, m - 1, d) / 1000, sleep = async () => {};

test('the season is last year\'s until 1 March, then this year\'s', () => {
  assert.equal(seasonYear(at(2026, 12, 22)), 2026);
  assert.equal(seasonYear(at(2027, 1, 5)), 2026);
  assert.equal(seasonYear(at(2027, 2, 28)), 2026);
  assert.equal(seasonYear(at(2027, 3, 1)), 2027);
  assert.equal(seasonYear(at(2027, 9, 12)), 2027);
});

const reply = j => ({ ok: true, status: 200, json: async () => j });
const missing = { ok: false, status: 404, json: async () => ({}) };
const league = { league: { name: 'L', endWeek: '1', lastRegularSeasonWeek: '1', startWeek: '1', franchises: { franchise: [{ id: '0001', name: 'A' }] } } };

test('until MFL has the new league, the finished one is used; from September a missing league is an error', async () => {
  const fetchImpl = async u => u.includes('/2027/') ? missing : reply(league);
  assert.equal(await pullSeason({ now: at(2027, 3, 10), fetchImpl, sleep }), 2026);
  assert.equal(await pullSeason({ now: at(2027, 3, 10), fetchImpl: async () => reply(league), sleep }), 2027);
  assert.equal(await pullSeason({ now: at(2027, 1, 10), fetchImpl: async () => { throw new Error('not asked'); }, sleep }), 2026);
  await assert.rejects(pullSeason({ now: at(2027, 9, 1), fetchImpl, sleep }), /404/);
  await assert.rejects(pullSeason({ now: at(2027, 4, 1), fetchImpl: async () => { throw new TypeError('fetch failed'); }, sleep }), /fetch failed/);
});

test('auction results come with the pull, both conferences', async () => {
  const fetchImpl = async u => { const t = u.match(/TYPE=(\w+)/)[1];
    return reply({ league, weeklyResults: { weeklyResults: {} }, schedule: { schedule: {} }, projectedScores: { projectedScores: {} }, draftResults: { draftResults: {} }, playoffBrackets: { playoffBrackets: {} },
      leagueStandings: { leagueStandings: { franchise: { id: '0001' } } }, transactions: { transactions: {} }, players: { players: { player: [] } }, rosters: { rosters: { franchise: [] } },
      auctionResults: { auctionResults: { auctionUnit: [{ unit: 'CONFERENCE00', auction: [{ franchise: '0001', player: '15237', winningBid: '220.40', lastBidTime: '1785603632' }] }, { unit: 'CONFERENCE01', auction: { franchise: '0002', player: '9', winningBid: '1', lastBidTime: '2' } }] } } }[t]); };
  const out = await pullLeague({ year: 2027, league: 1, fetchImpl, sleep });
  assert.deepEqual(out.auction, [['0001', '15237', '220.40', '1785603632'], ['0002', '9', '1', '2']]);
  assert.deepEqual(out.tx, []);
});

test('the draft order keeps its pick owners until the draft is held (the new league no longer lists that draft\'s picks)', () => {
  assert.equal(keepPicks({ year: 2027, draft: [] }, [['0001', 2027, 1, '0001']]), true);
  assert.equal(keepPicks({ year: 2027, draft: [['01', '01', '0001', '', '']].map(p => [p]) }, [['0001', 2027, 1, '0001']]), true);
  assert.equal(keepPicks({ year: 2027, draft: [[['01', '01', '0001', '17000', '1']]] }, [['0001', 2027, 1, '0001']]), false);
  assert.equal(keepPicks({ year: 2026, draft: [] }, [['0001', 2027, 1, '0001']]), false);
});

test('no season is written into the updater', () => {
  for (const f of ['.github/workflows/update.yml', 'tools/pull.mjs', 'tools/schedule.mjs', 'tools/capcheck.mjs']) {
    const code = readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /\b2026\b|_2026/, f); }
  assert.doesNotMatch(readFileSync(new URL('../tools/push_lineups.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), /2026/);
});
