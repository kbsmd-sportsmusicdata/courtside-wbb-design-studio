import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels } from '../lib/visuals/labels.mjs';

const bubble = (id, x, y, extra = {}) => ({id, x, y, r: 8, name: `Player Number ${id}`, shortName: `P. ${id}`, gameScore: 0, distance: 0, min: 20, ...extra});
const bounds = {width: 320, height: 220};
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('labels never overlap each other, stay inside the plot, and clear other marks outside the top three', () => {
  const bubbles = Array.from({length: 13}, (_, i) => bubble(i, 100 + (i % 4) * 22, 80 + Math.floor(i / 4) * 14));
  const labels = placeLabels(bubbles, bounds);
  assert.ok(labels.length > 0);
  for (const [i, label] of labels.entries()) {
    assert.ok(label.x >= 0 && label.y >= 0 && label.x + label.width <= 320 && label.y + label.height <= 220, label.text);
    for (const other of labels.slice(i + 1)) assert.ok(!overlap(label, other), `${label.text} / ${other.text}`);
    if (label.id > 2) for (const b of bubbles.filter(b => b.id !== label.id))
      assert.ok(!overlap(label, {x: b.x - b.r, y: b.y - b.r, width: 2 * b.r, height: 2 * b.r}), `${label.text} covers ${b.id}`);
  }
});

test('the full name is used where it fits, otherwise the short name', () => {
  assert.equal(placeLabels([bubble(1, 100, 100)], bounds)[0].text, 'Player Number 1');
  assert.equal(placeLabels([bubble(1, 40, 100)], {width: 100, height: 220})[0].text, 'P. 1');
});

test('top three by game score keep a label first, then distance from the guide lines, then minutes', () => {
  // All on one spot, so only the earliest in priority order can use each side.
  const stack = [
    bubble('low', 160, 110, {min: 5}),
    bubble('minutes', 160, 110, {min: 30}),
    bubble('far', 160, 110, {distance: 1}),
    bubble('third', 160, 110, {gameScore: 5}),
    bubble('second', 160, 110, {gameScore: 9}),
    bubble('first', 160, 110, {gameScore: 12}),
  ];
  assert.deepEqual(placeLabels(stack, bounds).map(label => label.id), ['first', 'second', 'third', 'far']);
});

test('a top-three player keeps a name even when marks are on every side, without touching another name', () => {
  const around = [[190, 110], [130, 110], [160, 82], [160, 138]].map(([x, y], i) => bubble(`n${i}`, x, y, {r: 14}));
  const crowded = [bubble('star', 160, 110, {gameScore: 12}), ...around];
  const labels = placeLabels(crowded, bounds);
  const star = labels.find(label => label.id === 'star');
  assert.ok(star);
  for (const other of labels.filter(label => label !== star)) assert.ok(!overlap(star, other), other.text);
});
