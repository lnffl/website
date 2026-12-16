import test from 'node:test';
import assert from 'node:assert/strict';
import { update, mflStatus } from '../tools/capcheck.mjs';

const adj = (id, ts, last, first, sal, yrs, fid = '0004') => ({ id: String(id), timestamp: String(ts), franchise_id: fid, amount: String(sal * yrs / 4),
  description: `Dropped ${last}, ${first} NOS RB (Salary: $${sal.toFixed(2)}, Years Left On Contract: ${yrs}, Type Contract: Standard)` });
const OLD = { id: 'm100-0', fid: '0001', player: 'Old Drop', salary: 8, years: 1, amount: 2, ts: 100 };

test('a clean new drop is recorded; one already in the ledger is waiting to be cleared from MFL', () => {
  const out = update({ ledger: { rows: [OLD] }, adj: [adj(0, 100, 'Drop', 'Old', 8, 1), adj(1, 200, 'Estime', 'Audric', 10, 1)], spot: [], now: 5 });
  assert.deepEqual(out.rows.map(r => r.id), ['m100-0', 'm200-1']);
  assert.equal(out.rows[1].player, 'Audric Estime');
  assert.equal(out.rows[1].amount, 2.5);
  assert.deepEqual(out.waiting, ['m100-0', 'm200-1']);
  assert.deepEqual(out.pending, []);
  assert.equal(out.checked, 5);
});

test('a retired player is recorded as waived', () => {
  const out = update({ ledger: { rows: [] }, adj: [adj(3, 1797429600, 'Chubb', 'Nick', 20, 2)], spot: [{ date: '2026-08-22', type: 'Retirement', name: 'Nick Chubb', pos: 'RB', games: null, detail: 'Retired' }] });
  assert.equal(out.rows[0].amount, 0);
  assert.equal(out.rows[0].mflAmount, 10);
  assert.match(out.rows[0].note, /Retired 22 Aug 2026/);
});

test('when the player status cannot be read, new drops wait for the commissioner with the drop ready to charge', () => {
  const out = update({ ledger: { rows: [] }, adj: [adj(1, 200, 'Estime', 'Audric', 10, 1)], spot: null, spotErr: 'timeout' });
  assert.deepEqual(out.rows, []);
  assert.equal(out.pending.length, 1);
  assert.match(out.pending[0].why, /MFL's player status couldn't be checked \(timeout\)/);
  assert.equal(out.pending[0].doc.amount, 2.5);
  assert.deepEqual(out.waiting, []);
  assert.equal(out.status, 'timeout');
});

test('an unreadable drop is held with the reason and no drop to charge', () => {
  const out = update({ ledger: { rows: [] }, adj: [{ id: '7', timestamp: '300', franchise_id: '0002', amount: '5', description: 'something odd' }], spot: [] });
  assert.equal(out.pending[0].why, 'could not read the description');
  assert.equal(out.pending[0].doc, null);
});

test("Admin's decision joins the ledger and the drop is then waiting, not pending", () => {
  const dec = [{ id: 'm200-1', doc: { fid: '0004', player: 'Audric Estime', salary: 10, years: 1, amount: 0, mflAmount: 2.5, ts: 200, note: 'Waived by the commissioner' } }];
  const out = update({ ledger: { rows: [OLD] }, decided: [...dec, { id: 'm100-0', doc: { player: 'changed' } }], adj: [adj(1, 200, 'Estime', 'Audric', 10, 1)], spot: null });
  assert.equal(out.rows.length, 2);
  assert.equal(out.rows.find(r => r.id === 'm100-0').player, 'Old Drop');
  assert.deepEqual(out.waiting, ['m200-1']);
  assert.deepEqual(out.pending, []);
  assert.equal(out.status, null);
});

test('a reused MFL id with a new timestamp is a new drop', () => {
  const out = update({ ledger: { rows: [{ ...OLD, id: 'm100-1' }] }, adj: [adj(1, 200, 'Estime', 'Audric', 10, 1)], spot: [] });
  assert.deepEqual(out.rows.map(r => r.id), ['m100-1', 'm200-1']);
});

test("MFL's RETIRED and Suspended statuses waive the drop; other statuses and unknown players don't", () => {
  const fresh = [adj(1, 1797429600, 'Estime', 'Audric', 10, 1), adj(2, 1797429600, 'Hill', 'Tyreek', 40, 2), adj(3, 1797429600, 'Nacua', 'Puka', 20, 1), adj(4, 1797429600, 'Nobody', 'A', 4, 1)];
  const players = { 11: ['Estime, Audric', 'RB', 'NOS'], 12: ['Hill, Tyreek', 'RB', 'MIA'], 13: ['Nacua, Puka', 'RB', 'LAR'], 14: ['Hill, Tyreek', 'WR', 'MIA'] };
  const st = mflStatus(fresh, players, { 11: ['RETIRED', 'Personal'], 12: ['Suspended', 'Suspension'], 13: ['Questionable', 'Ankle'] });
  assert.deepEqual(st.map(e => [e.name, e.type, e.date]), [['Audric Estime', 'Retirement', '2026-12-16'], ['Tyreek Hill', 'Suspension', '2026-12-16']]);
  const out = update({ ledger: { rows: [] }, adj: fresh, spot: st });
  const by = Object.fromEntries(out.rows.map(r => [r.player, r]));
  assert.equal(by['Audric Estime'].amount, 0);
  assert.equal(by['Audric Estime'].note, 'Retired on MFL when the drop was recorded');
  assert.equal(by['Tyreek Hill'].note, 'Suspended on MFL when the drop was recorded');
  assert.equal(by['Puka Nacua'].amount, 5);
  assert.equal(by['A Nobody'].amount, 1);
});
