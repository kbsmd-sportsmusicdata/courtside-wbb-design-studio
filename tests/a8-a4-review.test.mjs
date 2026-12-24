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
