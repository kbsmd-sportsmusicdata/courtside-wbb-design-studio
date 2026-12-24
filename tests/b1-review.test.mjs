import test from 'node:test';
import assert from 'node:assert/strict';
import { marginSeries, marginStats } from '../lib/margin.mjs';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import tokens from '../design/tokens.json' with { type: 'json' };

const { LeadTracker } = tsRequire('../components/lead-tracker.tsx', import.meta.url);

const sides = (away, home) => [{team_id: 'a', team: 'AWY', home_away: 'away', pts: away}, {team_id: 'h', team: 'HOM', home_away: 'home', pts: home}];
const play = (clock, id, value) => ({scoringPlay: true, scoreValue: value, period: {number: 1}, clock: {displayValue: clock}, team: {id}});
const live = {state: 'in', period: 1, clock: '2:00'};
const margins = series => series.points.map(point => point.home - point.away);

test('plays a basket ahead of the header are held back, so no lead change is invented', () => {
  const plays = [play('9:00', 'h', 3), play('8:00', 'h', 3), play('7:00', 'h', 3), play('6:00', 'a', 3), play('5:00', 'a', 3), play('4:00', 'a', 3), play('3:00', 'h', 2), play('2:00', 'a', 3)];
  const series = marginSeries(plays, sides(9, 11), live);
  assert.equal(margins(series).at(-1), 2);
  assert.ok(margins(series).every(value => value >= 0));
  assert.equal(marginStats(series, sides(9, 11)).leadChanges, 0);
});

test('a team whose points are not all in the plays gets no open-ended drought', () => {
  const plays = [play('9:00', 'h', 2), play('8:00', 'a', 2), play('1:00', 'h', 2)];
  const series = marginSeries(plays, sides(4, 4), {state: 'in', period: 2, clock: '2:00'});
  assert.deepEqual(series.behind, ['a']);
  assert.notEqual(marginStats(series, sides(4, 4)).drought.team_id, 'a');
});

test('a final whose plays fall short of the score gives no play-based chart', () => {
  assert.equal(marginSeries([play('9:00', 'h', 2)], sides(5, 2), {state: 'post', period: 4, clock: '0:00'}), null);
});

test('taking the lead is not reported as getting level', () => {
  const plays = [play('9:00', 'h', 3), play('8:00', 'h', 3), play('7:00', 'h', 3), play('6:00', 'h', 1), play('5:00', 'a', 3), play('4:00', 'a', 3), play('3:00', 'a', 3), play('2:00', 'a', 2)];
  const series = marginSeries(plays, sides(11, 10), live);
  const stats = marginStats(series, sides(11, 10));
  assert.equal(stats.closest, null);
  const html = renderToStaticMarkup(h(LeadTracker, {series, teams: sides(11, 10), colors: {a: '#aa2233', h: '#2255aa'}}));
  assert.ok(!html.includes('Closest'), 'no closest tile');
});

test('the chart takes its surface and dot colors from the design tokens', () => {
  const series = marginSeries([play('9:00', 'h', 2)], sides(0, 2), live);
  const html = renderToStaticMarkup(h(LeadTracker, {series, teams: sides(0, 2), colors: {a: '#aa2233', h: '#2255aa'}, surface: 'dark'}));
  assert.ok(html.includes(`--lead-surface:${tokens.color.booth.surface.value}`));
});
