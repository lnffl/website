import test from 'node:test';
import assert from 'node:assert/strict';
import { dueReasons, dueSince, lastUpdate, seasonKickoffs } from '../tools/schedule.mjs';

const at = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 1000;   // UTC
/* a cut-down 2026 season. Sept is BST (UK = UTC+1), Nov/Dec/Jan are GMT (UK = UTC). */
const kicks = [
  at(2026, 9, 10, 0, 20),                         // W1: Wed night game, 01:20 Thu UK
  at(2026, 9, 13, 17, 0), at(2026, 9, 14, 0, 20), // W1 Sunday 18:00 UK, Sunday night 01:20 Mon UK
  at(2026, 11, 26, 18, 0), at(2026, 11, 27, 1, 20), // Thanksgiving 18:00 and 01:20 UK
  at(2026, 12, 19, 22, 0), at(2026, 12, 20, 1, 20), // Saturday 22:00 and 01:20 UK
  at(2026, 12, 20, 18, 0), at(2026, 12, 21, 1, 20), // Sunday 18:00, Sunday night 01:20 Mon UK
  at(2026, 12, 22, 1, 15),                        // Monday night 01:15 Tue UK
  at(2027, 1, 10, 18, 0),                         // W18
];
const due = (now, minute = 0) => dueReasons({ now, minute, kickoffs: kicks });

test('every day at 15:00 UK, in season and out', () => {
  assert.deepEqual(due(at(2027, 3, 3, 15, 5)), ['daily']);
  assert.deepEqual(due(at(2026, 9, 16, 14, 5)), ['daily']);   // 15:00 BST
  assert.deepEqual(due(at(2026, 9, 16, 15, 5)), []);          // 16:00 BST
});

test('Tuesday 08:00 UK results only in season', () => {
  assert.deepEqual(due(at(2026, 12, 22, 8, 7)), ['results']);
  assert.deepEqual(due(at(2026, 9, 15, 7, 7)), ['results']);  // 08:00 BST
  assert.deepEqual(due(at(2026, 9, 15, 8, 7)), []);
  assert.deepEqual(due(at(2027, 3, 2, 8, 7)), []);            // off-season Tuesday
  assert.deepEqual(due(at(2026, 12, 22, 8, 45)), ['results']); // a late-starting run still counts
});

test('Thursday 17:00 UK stat corrections in season', () => {
  assert.deepEqual(due(at(2026, 12, 17, 17, 3)), ['corrections']);
  assert.deepEqual(due(at(2027, 4, 1, 17, 3)), []);
});

test('Sunday lineup checks on the half hour from 12:30 until the last kickoff', () => {
  assert.deepEqual(due(at(2026, 12, 20, 12, 31), 30), ['lineups']);
  assert.deepEqual(due(at(2026, 12, 20, 11, 31), 30), []);
  assert.deepEqual(due(at(2026, 12, 20, 12, 1), 0), []);
  assert.deepEqual(due(at(2026, 12, 21, 0, 31), 30), ['lineups']);  // 00:30 Mon, before the 01:20 kickoff
  assert.deepEqual(due(at(2026, 12, 21, 1, 31), 30), []);
  assert.deepEqual(due(at(2026, 9, 13, 11, 31), 30), ['lineups']);  // 12:30 BST
});

test('other game days hourly from 18:00 until the last kickoff, including after midnight', () => {
  assert.deepEqual(due(at(2026, 12, 19, 18, 2)), ['lineups']);       // Saturday
  assert.deepEqual(due(at(2026, 12, 19, 17, 2)), []);
  assert.deepEqual(due(at(2026, 12, 20, 1, 2)), ['lineups']);        // Saturday's 01:20 game
  assert.deepEqual(due(at(2026, 12, 21, 18, 2)), ['lineups']);       // Monday
  assert.deepEqual(due(at(2026, 12, 22, 1, 2)), ['lineups']);        // before Monday night's 01:15 kickoff
  assert.deepEqual(due(at(2026, 12, 22, 2, 2)), []);
  assert.deepEqual(due(at(2026, 9, 9, 17, 2)), ['lineups']);         // Wednesday 18:00 BST, for the 01:20 game
});

test('a game before 20:00 starts checks two hours before it', () => {
  assert.deepEqual(due(at(2026, 11, 26, 16, 2)), ['lineups']);       // Thanksgiving 18:00 kickoff
  assert.deepEqual(due(at(2026, 11, 26, 15, 2)), ['daily']);
});

test('no checks on a day without games', () => {
  assert.deepEqual(due(at(2026, 12, 16, 20, 2)), []);                // Wednesday
});

test('seasonKickoffs keeps weeks 1 to 18 from the MFL full schedule', () => {
  const j = { fullNflSchedule: { nflSchedule: [
    { week: '1', matchup: [{ kickoff: '100' }, { kickoff: '200' }] },
    { week: '18', matchup: { kickoff: '300' } },
    { week: '19', matchup: [{ kickoff: '400' }] },
  ] } };
  assert.deepEqual(seasonKickoffs(j), [100, 200, 300]);
});

/* GitHub often starts scheduled runs hours late or skips them, so a wake-up catches up on anything planned since the last update */
const since = (last, now) => dueSince({ last, now, kickoffs: kicks });

test('a late wake-up catches up on the update it missed', () => {
  assert.deepEqual(since(at(2026, 12, 21, 1, 31), at(2026, 12, 21, 16, 43)), ['daily']);      // Mon 21 Dec: woke at 16:43
  assert.deepEqual(since(at(2026, 12, 21, 23, 30), at(2026, 12, 22, 11, 40)), ['lineups', 'results']); // Tue 22 Dec: 08:00 missed
  assert.deepEqual(since(at(2026, 9, 14, 20, 0), at(2026, 9, 15, 9, 0)), ['results']);        // 08:00 BST, woke at 10:00 BST
});

test('nothing runs twice: once an update has gone through, the next wake-up waits for the next planned time', () => {
  assert.deepEqual(since(at(2026, 12, 21, 16, 46), at(2026, 12, 21, 17, 7)), []);
  assert.deepEqual(since(at(2026, 12, 22, 8, 10), at(2026, 12, 22, 14, 37)), []);
  assert.deepEqual(since(at(2026, 12, 22, 8, 10), at(2026, 12, 22, 15, 7)), ['daily']);
});

test('if the last update is unknown, only the past hour counts', () => {
  assert.deepEqual(since(null, at(2027, 3, 3, 15, 37)), ['daily']);
  assert.deepEqual(since(null, at(2027, 3, 3, 16, 7)), []);
});

test('lastUpdate is the time of the newest "data: MFL update" commit', () => {
  const c = (message, date) => ({ commit: { message, committer: { date } } });
  assert.equal(lastUpdate([c('Fix a note in the data', '2026-12-22T09:00:00Z'), c('data: MFL update 2026-12-21 23:30 UTC [skip ci]', '2026-12-21T23:30:23Z'),
    c('data: MFL update 2026-12-21 01:31 UTC [skip ci]', '2026-12-21T01:31:23Z')]), Date.UTC(2026, 11, 21, 23, 30, 23) / 1000);
  assert.equal(lastUpdate([]), null);
});
