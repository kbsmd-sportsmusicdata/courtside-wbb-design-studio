import test from 'node:test';
import assert from 'node:assert/strict';
import {number, percent} from '../lib/display.mjs';

test('broadcast numbers use at most one decimal and preserve zero', () => {
  assert.deepEqual([22.0, 9, 29.6, 63.14, 1.0339, 0, -0.01].map(number), ['22','9','29.6','63.1','1','0','0']);
});

test('percentages including free-throw rate use the same display precision', () => {
  assert.deepEqual([.46,.6314,.2759,0,null,NaN].map(percent), ['46%','63.1%','27.6%','0%','—','—']);
  assert.equal(number(null), '—');
});
