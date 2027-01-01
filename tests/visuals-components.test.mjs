import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { visualInput } from '../lib/visuals/input.mjs';
import { visualData } from '../lib/visuals/view.mjs';
import { matchupBranding } from '../lib/team-branding.mjs';

// tsx's require, not tsImport: a third test file using tsImport hangs the full suite.
const { StartersBench, PointsByType, UsageEfficiency, ShotDiet } = tsRequire('../components/visuals/index.ts', import.meta.url);

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));
const load = id => {
  const raw = read(id === '401918851' ? './fixtures/401918851.json' : './fixtures/visuals/401915894.json');
  const data = visualData(visualInput(adaptSummary(raw), raw), raw.plays);
  return {data, branding: matchupBranding(raw.header.competitions[0], raw).byTeam};
};
const render = (component, props) => renderToStaticMarkup(h(component, props));
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const rows = html => [...html.replace(/<!-- -->/g, '').matchAll(/<tr[^>]*>(.*?)<\/tr>/g)]
  .map(([, row]) => [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell));

test('V1 shows the nine starter and bench stats for event 401915894', () => {
  const html = render(StartersBench, load('401915894'));
  assert.deepEqual(rows(html).slice(1), [
    ['PTS','44','16','40','28'], ['REB','23','4','24','11'], ['AST','11','1','14','4'], ['STL','9','1','3','1'],
    ['BLK','1','0','6','1'], ['TOV','14','1','14','1'], ['FG%','35.1%','46.2%','40%','52.6%'],
    ['3P%','31.3%','42.9%','25%','55.6%'], ['FT%','65%','50%','57.1%','75%'],
  ]);
  assert.match(html, /Solid bar = the better side\. Compare bars within a row, not between rows\./);
  assert.match(html, /Team rebounds and team turnovers aren/);
});

test('V1 waits for five listed starters and draws no bar without attempts', () => {
  const props = load('401915894');
  const waiting = render(StartersBench, {...props, data: {...props.data, starterCounts: {IUIN: 4, SDST: 5}}});
  assert.match(waiting, /Starters aren/);
  assert.doesNotMatch(waiting, /cv-bar/);
  const groups = structuredClone(props.data.groups);
  groups.IUIN.bench.ft_pct = null;
  const html = render(StartersBench, {...props, data: {...props.data, groups}});
  assert.deepEqual(rows(html).at(-1), ['FT%','65%','—','57.1%','75%']);
  assert.equal((html.match(/class="cv-bar( cv-faded)?"/g) ?? []).length, 35);
});

test('V2 matches the handoff for both games and keeps a missing value off the scale', () => {
  for (const [id, expected] of [
    ['401915894', [['22','30'], ['5','7'], ['5','10'], ['15','16'], ['16','28']]],
    ['401918851', [['18','70'], ['8','33'], ['18','29'], ['11','19'], ['19','46']]],
  ]) assert.deepEqual(rows(render(PointsByType, load(id))).slice(1).map(row => row.slice(1)), expected, id);
  const props = load('401915894');
  const types = structuredClone(props.data.types);
  types.IUIN.fast_break = null;
  const html = render(PointsByType, {...props, data: {...props.data, types}});
  assert.deepEqual(rows(html)[3].slice(1), ['—','10']);
  assert.equal((html.match(/class="cv-bar"/g) ?? []).length, 9);
  assert.match(html, /counted from plays/);
  assert.match(html, /These overlap, so they don/);
});

test('V6c draws 13 selectable players, counts the rest and marks the Updating badge', () => {
  const props = load('401915894');
  const html = render(UsageEfficiency, {...props, updating: true});
  assert.equal((html.match(/class="cv-bubble /g) ?? []).length, 13);
  assert.equal((html.match(/cv-circle/g) ?? []).length >= 1, true);
  assert.equal((html.match(/cv-diamond/g) ?? []).length >= 1, true);
  assert.doesNotMatch(html, /aria-label="Julia Hall/);
  assert.match(text(html), /5 players below the minimum of 10 minutes and 3 true shot attempts/);
  assert.match(html, /Updating/);
  const empty = render(UsageEfficiency, {...props, data: {...props.data, usage: {points: [], belowMinimum: 18, minimumMinutes: 10}}});
  assert.match(empty, /No players meet the minimum yet/);
  assert.equal(render(UsageEfficiency, {...props, data: {...props.data, usage: null}}), '');
});

test('V6h writes each share with makes and attempts', () => {
  for (const [id, expected] of [
    ['401915894', [['IU Indianapolis','Rim 50% · 11-25','Midrange 4% · 0-2','3PT 46% · 8-23'], ['South Dakota State','Rim 44% · 15-26','Midrange 14% · 2-8','3PT 42% · 9-25']]],
    ['401918851', [['Florida Gulf Coast','Rim 37% · 9-22','Midrange 17% · 3-10','3PT 47% · 7-28'], ['South Carolina','Rim 43% · 24-39','Midrange 33% · 15-30','3PT 24% · 8-22']]],
  ]) {
    const html = render(ShotDiet, load(id));
    assert.deepEqual(rows(html).slice(1), expected.map(([team, ...zones]) =>
      [team, ...zones.map(zone => zone.slice(zone.indexOf(' ') + 1))]), id);
    assert.deepEqual([...html.matchAll(/class="cv-diet-zone"[^>]*aria-label="([^"]+)"/g)].map(match => match[1]), ['Rim','Midrange','3PT']);
    assert.equal((html.match(/class="cv-diet-row"/g) ?? []).length, 6);
    for (const zone of expected.flatMap(row => row.slice(1))) assert.ok(text(html).includes(zone.slice(zone.indexOf(' ') + 1)), zone);
    assert.doesNotMatch(html, /From \d+ of \d+ shots/);
  }
});

test('V6h says when counted shots differ from the box, and hides before the first shot', () => {
  const props = load('401915894');
  const teams = props.data.teams.map(team => ({...team, fga: team.team === 'IUIN' ? 52 : team.fga}));
  assert.match(text(render(ShotDiet, {...props, data: {...props.data, teams}})), /From 50 of 52 shots/);
  const none = {rim: {made: 0, att: 0}, mid: {made: 0, att: 0}, three: {made: 0, att: 0}};
  assert.equal(render(ShotDiet, {...props, data: {...props.data, shotDiet: {IUIN: none, SDST: none}}}), '');
});

test('every visual hides when there is no result, as for a score-only snapshot', () => {
  for (const component of [StartersBench, PointsByType, UsageEfficiency, ShotDiet])
    assert.equal(render(component, {data: null, branding: new Map()}), '');
});

test('V6c draws larger bubbles first, so a smaller one is never hidden under a larger one', () => {
  const html = render(UsageEfficiency, load('401915894'));
  const minutes = [...html.matchAll(/aria-label="[^"]*?, (\d+) minutes"/g)].map(match => Number(match[1]));
  assert.equal(minutes.length, 13);
  assert.deepEqual(minutes, [...minutes].sort((a, b) => b - a));
});

test('V6c says usage is unavailable, not that nobody qualified, when a team total is missing', () => {
  const props = load('401915894');
  props.data.usage = {points: [], belowMinimum: 5, unavailable: 13, minimumMinutes: 10};
  const html = text(render(UsageEfficiency, props));
  assert.match(html, /Usage can(&#x27;|')t be worked out/);
  assert.doesNotMatch(html, /No players meet the minimum/);
});

test('V6c gives a circle and a diamond the same area for the same minutes', () => {
  const props = load('401915894');
  for (const point of props.data.usage.points) point.min = 25;
  const sizes = [...render(UsageEfficiency, props).matchAll(/cv-bubble cv-(circle|diamond)[\s\S]*?<i style="width:([\d.]+)px/g)];
  const side = shape => Number(sizes.find(match => match[1] === shape)[2]);
  const circle = Math.PI * (side('circle') / 2) ** 2, diamond = side('diamond') ** 2;
  assert.ok(Math.abs(diamond / circle - 1) < .01, `${diamond} vs ${circle}`);
});

// For each bar row of the starters block: which sides are drawn faded, away then home.
const faded = (props, label) => {
  const row = render(StartersBench, props).split('class="cv-mirror-row" role="group"').slice(1)
    .find(part => part.includes(`aria-label="${label}: `));
  return [...row.matchAll(/class="cv-bar( cv-faded)?"/g)].slice(0, 2).map(match => Boolean(match[1]));
};

test('V1 fades the weaker bar in a row, and for turnovers the weaker side is the higher one', () => {
  const props = load('401915894');
  const groups = structuredClone(props.data.groups);
  Object.assign(groups.IUIN.starters, {pts: 44, reb: 23, stl: 3, tov: 10});
  Object.assign(groups.SDST.starters, {pts: 40, reb: 24, stl: 3, tov: 12});
  const changed = {...props, data: {...props.data, groups}};
  assert.deepEqual(faded(changed, 'PTS'), [false, true]);
  assert.deepEqual(faded(changed, 'REB'), [true, false]);
  assert.deepEqual(faded(changed, 'STL'), [false, false]);
  assert.deepEqual(faded(changed, 'TOV'), [false, true]);
  assert.match(render(StartersBench, changed), /Solid bar = the better side/);
});

test('V1 fades nothing when a side has no value, and Points by type is unchanged', () => {
  const props = load('401915894');
  const groups = structuredClone(props.data.groups);
  groups.IUIN.starters.ft_pct = null;
  const row = render(StartersBench, {...props, data: {...props.data, groups}})
    .split('class="cv-mirror-row" role="group"').find(part => part.includes('aria-label="FT%: '));
  assert.equal(row.split('</div></div>')[0].includes('cv-faded'), false);
  assert.doesNotMatch(render(PointsByType, props), /cv-faded|Solid bar/);
});

test('Shot Diet highlights share and attempts independently and leaves ties unbolded', () => {
  const props = load('401915894');
  const labelMarkup = html => [...html.matchAll(/class="cv-diet-value">([^]*?)<\/span>/g)].map(match => match[1]);
  const html = render(ShotDiet, props);
  assert.equal((html.match(/<strong>(?:IUIN|SDST)<\/strong>/g) ?? []).length, 6);
  const labels = labelMarkup(html);
  assert.match(labels[0], /^<strong>50%<\/strong> · 11-25$/);
  assert.match(labels[1], /^44% · 15-<strong>26<\/strong>$/);
  const {IUIN} = props.data.shotDiet;
  const tied = render(ShotDiet, {...props, data: {...props.data, shotDiet: {IUIN, SDST: IUIN}}});
  assert.ok(labelMarkup(tied).every(label => !label.includes('<strong>')));
});
