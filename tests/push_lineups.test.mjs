import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { lineupsFromWeek, isUnplayed } = require('../tools/push_lineups.js');

const WEEK = { weeklyResults: { week: '15', matchup: [{ franchise: [
  { id: '0001', score: '', player: [{ id: '1', status: 'starter' }, { id: '2', status: 'nonstarter' }] },
  { id: '0002', player: { id: '3', status: 'starter' } }] }] } };

test('lineupsFromWeek gives each franchise [starters, bench]', () => {
  assert.deepEqual(lineupsFromWeek(WEEK.weeklyResults), { '0001': [['1'], ['2']], '0002': [['3'], []] });
});
test('a franchise with no lineup yet gets empty lists', () => {
  assert.deepEqual(lineupsFromWeek({ matchup: { franchise: [{ id: '0005' }, { id: '0006', player: [] }] } }), { '0005': [[], []], '0006': [[], []] });
});
test('isUnplayed: matchups listed and no scores', () => {
  assert.equal(isUnplayed(WEEK.weeklyResults), true);
  assert.equal(isUnplayed({ matchup: { franchise: [{ id: '1', score: '10' }, { id: '2' }] } }), false);
  assert.equal(isUnplayed({ franchise: [{ id: '1' }] }), false);
});
