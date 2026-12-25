import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels } from '../lib/visuals/labels.mjs';

const bubble = (id, x, y, extra = {}) => ({id, x, y, r: 8, name: `Player Number ${id}`, shortName: `P. ${id}`, gameScore: 0, distance: 0, min: 20, ...extra});
const bounds = {width: 320, height: 220};
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('labels never overlap each other or another mark, and stay inside the plot', () => {
  const bubbles = Array.from({length: 13}, (_, i) => bubble(i, 100 + (i % 4) * 22, 80 + Math.floor(i / 4) * 14));
  const labels = placeLabels(bubbles, bounds);
  assert.ok(labels.length > 0);
  for (const [i, label] of labels.entries()) {
    assert.ok(label.x >= 0 && label.y >= 0 && label.x + label.width <= 320 && label.y + label.height <= 220, label.text);
    for (const other of labels.slice(i + 1)) assert.ok(!overlap(label, other), `${label.text} / ${other.text}`);
    if (!label.number) for (const b of bubbles.filter(b => b.id !== label.id))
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
  assert.deepEqual(placeLabels(stack, bounds).filter(label => !label.number).slice(0, 4).map(label => label.id), ['first', 'second', 'third', 'far']);
});

test('a player with no room for a name gets a number instead, clear of every mark', () => {
  const around = [];
  for (let x = 40; x <= 280; x += 20) for (let y = 50; y <= 170; y += 20)
    if (Math.abs(x - 160) > 20 || Math.abs(y - 110) > 20) around.push(bubble(`n${x}-${y}`, x, y, {r: 9, name: 'Somebody Else', shortName: null}));
  const star = placeLabels([bubble('star', 160, 110, {gameScore: 12, shortName: null}), ...around], bounds).find(label => label.id === 'star');
  assert.ok(star);
  assert.equal(star.text, String(star.number));
  for (const b of around) assert.ok(!overlap(star, {x: b.x - b.r, y: b.y - b.r, width: 2 * b.r, height: 2 * b.r}), b.id);
});

test('every mark gets a name or a number', () => {
  const bubbles = Array.from({length: 13}, (_, i) => bubble(i, 100 + (i % 4) * 22, 80 + Math.floor(i / 4) * 14));
  const labels = placeLabels(bubbles, bounds);
  assert.equal(labels.length, bubbles.length);
  const numbers = labels.filter(label => label.number).map(label => label.number);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
});

test('a name sits right beside its own mark, so it can\'t be read as another\'s', () => {
  // Marks close on four sides leave room for the middle player's name only further out.
  const around = [[190, 110], [130, 110], [160, 82], [160, 138]].map(([x, y], i) => bubble(`n${i}`, x, y, {r: 14}));
  const crowded = [bubble('star', 160, 110, {gameScore: 12}), ...around];
  for (const label of placeLabels(crowded, bounds).filter(label => !label.number)) {
    const {x, y, r} = crowded.find(b => b.id === label.id);
    const apart = Math.max(label.x - (x + r), x - r - (label.x + label.width), label.y - (y + r), y - r - (label.y + label.height));
    assert.ok(apart <= 3, `${label.text} is ${apart}px from its mark`);
  }
});
