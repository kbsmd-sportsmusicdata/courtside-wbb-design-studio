import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { marginSeries } from '../lib/margin.mjs';
import { readableText } from '../lib/team-colors.mjs';

const { LeadTracker } = tsRequire('../components/lead-tracker.tsx', import.meta.url);
const model = adaptSummary(JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url))));
const teams = model.teams.map(team => ({...team, pts: team.ppg}));
const colors = Object.fromEntries(teams.map((team, i) => [team.team_id, i ? '#2255aa' : '#aa2233']));
const series = marginSeries(model.plays, teams, model.status);
const render = props => renderToStaticMarkup(h(LeadTracker, {series, teams, colors, ...props}));
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

test('the tracker labels the never-happened side, both runs, the callouts and four tiles', () => {
  const out = text(render());
  for (const wanted of ['SDST lead ↑', 'IUIN lead ↓ (never happened)', 'IUIN 8–0', '+12 · largest lead (Q1 1:58)', 'Cut to 1 · Q3 5:46', 'Final +8',
    '|12|SDST largest lead|', '|1|Closest IUIN got|', '|0|Lead changes|', '|4:31|SDST drought, Q2–Q3|'])
    assert.ok(out.includes(wanted), wanted);
  assert.equal(out.split('IUIN 8–0').length - 1, 2);
});

test('with no plays the chart is hidden and the team box still gives largest lead and lead changes', () => {
  const boxed = teams.map((team, i) => ({...team, largest_lead: i ? 12 : 0, lead_changes: 0}));
  const boxedHome = boxed.map(team => team.home_away === 'home' ? {...team, largest_lead: 12} : {...team, largest_lead: 0});
  const html = render({series: null, teams: boxedHome});
  assert.doesNotMatch(html, /<svg/);
  assert.match(text(html), /\|12\|SDST largest lead\|/);
  assert.match(text(html), /\|0\|Lead changes\|/);
  assert.equal(render({series: null, teams: teams.map(team => ({...team, largest_lead: null, lead_changes: null}))}), '');
});

test('it shows only the tiles asked for, and the Updating badge when late', () => {
  const out = text(render({tiles: ['closest', 'changes'], updating: true}));
  assert.ok(out.includes('Closest IUIN got') && out.includes('Updating'));
  assert.ok(!out.includes('SDST largest lead|') && !out.includes('drought'));
});

test('a live score names the clock in the last callout', () => {
  const scored = teams.map(team => ({...team, pts: team.home_away === 'home' ? 56 : 47}));
  const live = marginSeries(model.plays.filter(play => play.period.number < 4), scored, {state: 'in', period: 4, clock: '4:54'});
  assert.ok(text(render({series: live, teams: scored})).includes('Q4 · 4:54 +9'));
});

test('team-colored labels reach 4.5:1 on their own panel', () => {
  const channel = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).reduce((sum, v, i) => sum + channel(v) * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  for (const color of ['#D3273C', '#0756FF', '#A81F30', '#0033A0', '#E90000', '#C9D5DB']) {
    assert.ok(ratio(readableText(color, 'dark'), '#16293A') >= 4.5, `dark ${color}`);
    assert.ok(ratio(readableText(color, 'light'), '#FFFFFF') >= 4.5, `light ${color}`);
  }
});
