import test from 'node:test';
import assert from 'node:assert/strict';
import { zoneOf, edate, computeDashboard } from '../lib/zones.js';

test('zone rules match the sheet', () => {
  assert.equal(zoneOf(0, 0), 'SAFE');
  assert.equal(zoneOf(1, 1), 'SAFE');
  assert.equal(zoneOf(2, 0), 'WARNING');
  assert.equal(zoneOf(0, 2), 'WARNING');
  assert.equal(zoneOf(3, 0), 'RED');
  assert.equal(zoneOf(1, 4), 'WARNING');   // 1 absent + 1 extra sub = 2 effective
  assert.equal(zoneOf(1, 5), 'RED');       // 1 + 2 extra subs = 3
  assert.equal(zoneOf(0, 6), 'RED');
});

test('EDATE behaves like the spreadsheet', () => {
  assert.equal(edate('2026-11-14', -6), '2026-05-14');
  assert.equal(edate('2026-08-31', -6), '2026-02-28');
  assert.equal(edate('2027-01-09', -6), '2026-07-09');
});

test('window, next meeting and removed members', () => {
  const meetings = ['2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01'].map((date, i) => ({ date, number: i + 1 }));
  const members = [
    { row: 4, name: 'A', status: 'Active', marks: ['A', 'A', 'A', ''] },
    { row: 5, name: 'B', status: 'Removed', marks: ['A', 'A', 'A', ''] },
  ];
  const d = computeDashboard({ members, meetings }, '2026-07-15');
  assert.equal(d.rows[0].zone, 'RED');
  assert.equal(d.rows[1].zone, 'Left group');
  assert.equal(d.totals.active, 1);
  assert.equal(d.totals.RED, 1);
  assert.equal(d.next, '2026-08-01');
  // at 1 Aug the window starts after 1 Feb: all 3 absences still count
  assert.equal(d.rows[0].nextIf.P, 'RED');
});
