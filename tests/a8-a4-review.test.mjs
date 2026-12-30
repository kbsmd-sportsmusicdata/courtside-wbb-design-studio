import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { marginSeries } from '../lib/margin.mjs';
import { momentum } from '../lib/momentum.mjs';
import { onAirLines } from '../lib/on-air.mjs';

const { BroadcastLines } = tsRequire('../components/design-studio.tsx', import.meta.url);
const sides = (away, home) => [{team_id: 'a', team: 'AWY', shortName: 'Away', home_away: 'away', pts: away}, {team_id: 'h', team: 'HOM', shortName: 'Home', home_away: 'home', pts: home}];
const play = (quarter, clock, id, value) => ({scoringPlay: true, scoreValue: value, period: {number: quarter}, clock: {displayValue: clock}, team: {id}});

// Away leads early, home runs 14 straight, then away scores `back` points much later.
function headline(back) {
  const plays = [play(1, '9:00', 'a', 2), ...[5, 4, 3, 2].map(m => play(1, `${m}:30`, 'h', 3)), play(1, '1:00', 'h', 2),
    ...back.map(([quarter, clock, value]) => play(quarter, clock, 'a', value))];
  const teams = sides(2 + back.reduce((total, [, , value]) => total + value, 0), 14);
  return momentum(marginSeries(plays, teams, {state: 'post', period: 4, clock: '0:00'}), teams, {final: true});
}

test('"pulled away" needs a lead of at least 10 now', () => {
  assert.equal(headline([[4, '1:00', 2]]), 'Home pulled away with a 14–0 run');
  // Down to a 9-point lead: the next rule applies instead.
  assert.doesNotMatch(headline([[4, '1:00', 3]]) ?? '', /pulled away/);
});

// Home trails by 12, leads by 1, then away pulls ahead again.
function comeback(final) {
  const plays = [...[9, 8, 7, 6, 5, 4].map(m => play(1, `${m}:00`, 'a', 2)), ...[9, 8, 7, 6].map(m => play(2, `${m}:00`, 'h', 3)),
    play(2, '5:00', 'h', 1), ...[9, 8].map(m => play(4, `${m}:00`, 'a', 3))];
  const teams = sides(18, 13);
  return momentum(marginSeries(plays, teams, {state: final ? 'post' : 'in', period: 4, clock: final ? '0:00' : '5:00'}), teams, {final});
}

test('at Final, a comeback that still lost leads with who won and the score', () => {
  assert.equal(comeback(true), 'Away won 18–13; Home had erased a 12-point deficit');
});

test('during the game the comeback line is unchanged', () => {
  assert.equal(comeback(false), 'Home erased a 12-point deficit');
});

test('no run or drought line while the plays lag the header', () => {
  const plays = [play(1, '9:00', 'h', 2), play(1, '8:00', 'a', 2)];
  const teams = sides(4, 2), status = {state: 'in', period: 2, clock: '2:00'};
  const lines = onAirLines({series: marginSeries(plays, teams, status), teams, players: [], status});
  assert.ok(!lines.some(line => line.key === 'run'));
});

test('copying a line is announced by a live region', () => {
  const html = renderToStaticMarkup(h(BroadcastLines, {lines: [{key: 'margin', label: 'Margin', text: 'A line.'}]}));
  assert.match(html, /role="status"/);
});
