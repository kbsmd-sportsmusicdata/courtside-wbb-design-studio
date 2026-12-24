import test from 'node:test';
import assert from 'node:assert/strict';
import {number, percent, rateNumber} from '../lib/display.mjs';

test('broadcast numbers use at most one decimal and preserve zero', () => {
  assert.deepEqual([22.0, 9, 29.6, 63.14, 1.0339, 0, -0.01].map(number), ['22','9','29.6','63.1','1','0','0']);
});

test('percentages keep their existing display precision', () => {
  assert.deepEqual([.46,.6314,.2759,0,null,NaN].map(percent), ['46%','63.1%','27.6%','0%','—','—']);
  assert.equal(number(null), '—');
});

test('scoring and free-throw rates show up to two decimals as ratios', () => {
  assert.deepEqual([1.0339, .2759, 1.2, 1, 0, null, NaN].map(rateNumber), ['1.03','0.28','1.20','1','0','—','—']);
});

test('FT attempt rate keeps the trailing zero after rounding', () => {
  assert.equal(rateNumber(0.1978), '0.20');
  assert.equal(percent(0.1978), '19.8%');
});
