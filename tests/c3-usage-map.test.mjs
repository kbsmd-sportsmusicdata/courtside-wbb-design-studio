import test from 'node:test';
import assert from 'node:assert/strict';
import { usageMapEligibility } from '../lib/usage-map.mjs';

test('final map includes exact boundaries and counts players below either threshold once', () => {
  const rows = [
    {min:10, trueShotAttempts:3},
    {min:9, trueShotAttempts:5},
    {min:11, trueShotAttempts:2.9},
    {min:2, trueShotAttempts:1},
    {min:null, trueShotAttempts:null},
  ];
  const result = usageMapEligibility(rows, {state:'post', period:4, clock:''});
  assert.equal(result.minimumMinutes, 10);
  assert.deepEqual(result.eligible, [rows[0]]);
  assert.equal(result.belowMinimum, 3);
});

test('minimum tracks the live clock and includes overtime', () => {
  for (const [period, clock, expected] of [[1,'4:00',1.5],[1,'0:00',2.5],[2,'0:00',5],[5,'2:30',10.625],[6,'0:00',12.5]]) {
    assert.equal(usageMapEligibility([], {state:'in', period, clock}).minimumMinutes, expected);
  }
  assert.equal(usageMapEligibility([], {state:'post', period:5, clock:''}).minimumMinutes, 11.25);
  assert.equal(usageMapEligibility([], {state:'in', period:2, clock:''}).minimumMinutes, null);
});
