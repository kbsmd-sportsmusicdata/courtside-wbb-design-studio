import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';
import { visualInput } from '../lib/visuals/input.mjs';
import { visualData } from '../lib/visuals/view.mjs';
import { radarPoint, toggleHalf, tooltipEntries } from '../lib/visuals/radar.mjs';

import { matchupBranding } from '../lib/team-branding.mjs';

const { CompareRadar, PlayerRadar } = tsRequire('../components/visuals/index.ts', import.meta.url);
const { secondColor } = tsRequire('../components/visuals/series-color.ts', import.meta.url);

const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const build = (plays = raw.plays) => visualData(visualInput(adaptSummary(raw), raw), plays);
const rebuilt = (quarter, plays = raw.plays) => visualData(visualInput(periodRecaps(adaptSummary(raw), true)[`401915894_Q${quarter}`], raw), plays, quarter);
const final = build();
const unclean = raw.plays.filter(play => play !== raw.plays.find(entry => entry.type?.text === 'Substitution'));
const id = name => final.players.find(player => player.name === name).id;
const compare = (props = {}) => renderToStaticMarkup(h(CompareRadar, {data: final, branding, ...props}));
const single = (name, props = {}) => renderToStaticMarkup(h(PlayerRadar, {data: final, branding, playerId: id(name), ...props}));
const clean = html => html.replace(/<!-- -->/g, '');
const rows = html => [...clean(html).matchAll(/<tr[^>]*>(.*?)<\/tr>/g)]
  .map(([, row]) => [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell));
// The score at the start of each cell, column by column.
const scores = (html, column = 1) => rows(html).slice(1).map(row => row[column].split(' ')[0]);
const dots = html => (html.match(/class="cv-dot[ "]/g) ?? []).length;

test('radar points run from the center at 0 to the edge at 100, starting at the top', () => {
  assert.deepEqual(radarPoint(0, 4, 0), {x: 50, y: 48});
  assert.deepEqual(radarPoint(0, 4, 100), {x: 50, y: 15});
  assert.deepEqual(radarPoint(1, 4, 50), {x: 66.5, y: 48});
});

test('the compare chart opens on each team\'s top game score', () => {
  assert.deepEqual(rows(compare())[0], ['Stat', 'Hailey Smith', 'Audrey Shindelar']);
});

test('compare, Style view: the handoff numbers for Meyer and Hailey Smith', () => {
  const html = compare({view: 'style', players: [id('Brooklyn Meyer'), id('Hailey Smith')]});
  assert.deepEqual(rows(html).slice(1).map(row => row[0]), ['Rim', 'Corner 3', 'Assists', 'Rebounds', 'Low bad passes', 'Low turnovers']);
  assert.deepEqual(scores(html, 1), ['97', '0', '37', '90', '77', '47']);
  assert.deepEqual(scores(html, 2), ['90', '0', '97', '37', '37', '10']);
  assert.match(clean(html), /Rim: 7 of 9 made · score 97/);
  assert.match(html, /cv-ring/);
  assert.match(clean(html), /Middle player, this game/);
});

test('compare, Overall view: the handoff numbers for Hailey Smith and Shindelar', () => {
  const html = compare({view: 'overall'});
  assert.deepEqual(scores(html, 1), ['83', '58', '97', '70', '37', '83']);
  assert.deepEqual(scores(html, 2), ['97', '73', '83', '57', '97', '97']);
  assert.match(clean(html), /Playmaking: \d+ assists · score 97/);
  assert.doesNotMatch(html, /cv-ring/);
  assert.equal(dots(html), 12);
  assert.equal((html.match(/cv-dot cv-hollow/g) ?? []).length, 6);
});

test('the one-player chart: All-round and both halves, with no Basics', () => {
  assert.deepEqual(scores(single('Brooklyn Meyer')), ['81', '53', '97', '90', '97']);
  assert.match(single('Brooklyn Meyer'), /cv-grid-round/);
  for (const [name, first, second] of [
    ['Hailey Smith', ['87', '62', '40', '87', '0'], ['87', '46', '100', '100', '80']],
    ['Brooklyn Meyer', ['87', '100', '40', '53', '100'], ['53', '62', '33', '53', '80']],
  ]) {
    const html = single(name, {view: 'halves'});
    assert.deepEqual(scores(html, 1), first, name);
    assert.deepEqual(scores(html, 2), second, name);
  }
});

test('a missing stat gets no dot and a gray label, never a zero', () => {
  const data = structuredClone(final);
  data.players.find(player => player.name === 'Brooklyn Meyer').scores.ts_pct = null;
  const html = single('Brooklyn Meyer', {data});
  assert.equal(dots(html), 4);
  assert.deepEqual(scores(html), ['—', '53', '97', '90', '97']);
  assert.match(clean(html), /cv-axis cv-missing"[^>]*>TS%<small>—/);
});

test('fewer than three stats, or too few minutes, shows a message instead of a shape', () => {
  const data = structuredClone(final);
  const meyer = data.players.find(player => player.name === 'Brooklyn Meyer');
  Object.assign(meyer.scores, {ts_pct: null, stl_40: null, blk_40: null});
  assert.match(single('Brooklyn Meyer', {data}), /Not enough minutes or shots yet/);
  const short = final.players.find(player => player.scores === null);
  assert.match(single(short.name), /Not enough minutes or shots yet/);
  assert.equal(dots(single(short.name)), 0);
});

test('halves: a short half is off, one half stays on, and Q3 has to have started', () => {
  const data = structuredClone(final);
  data.players.find(player => player.name === 'Brooklyn Meyer').halves.h2 = null;
  const short = single('Brooklyn Meyer', {data, view: 'halves'});
  assert.match(clean(short), /disabled=""[^>]*>Second half<small>Under 5 minutes/);
  assert.equal(rows(short)[0].length, 2);
  const halftime = single('Brooklyn Meyer', {data: {...final, secondHalfStarted: false}, view: 'halves'});
  assert.match(clean(halftime), /disabled=""[^>]*>Second half<small>Starts in Q3/);
  assert.equal(rows(halftime)[0].length, 2);
  assert.deepEqual(toggleHalf({h1: true, h2: true}, 'h1', ['h1', 'h2']), {h1: false, h2: true});
  assert.deepEqual(toggleHalf({h1: false, h2: true}, 'h2', ['h1', 'h2']), {h1: false, h2: true});
});

test('unclear lineups drop the Halves view and hide a recounted quarter', () => {
  const data = build(unclean);
  assert.doesNotMatch(single('Brooklyn Meyer', {data}), />Halves</);
  const recount = rebuilt(3, unclean);
  assert.equal(single('Brooklyn Meyer', {data: recount}), '');
  assert.equal(compare({data: recount}), '');
});

test('before Q2 both charts wait, a score-only snapshot hides them, and late data says so', () => {
  assert.match(compare({data: rebuilt(1)}), /Scores start in Q2/);
  assert.match(single('Brooklyn Meyer', {data: rebuilt(1)}), /Scores start in Q2/);
  assert.equal(compare({data: null}), '');
  assert.equal(single('Brooklyn Meyer', {data: null}), '');
  assert.match(compare({updating: true}), /Updating/);
  assert.match(single('Brooklyn Meyer', {updating: true}), /Updating/);
});

test('teammates get two different colors, and a pick that is not in the game is not swapped', () => {
  const colors = html => [...html.matchAll(/--cv-series:([^;"]+)/g)].map(match => match[1]);
  const mates = colors(compare({players: [id('Brooklyn Meyer'), id('Audrey Shindelar')]}));
  assert.notEqual(mates[0], mates[1]);
  const html = compare({players: ['nobody', id('Audrey Shindelar')]});
  assert.match(html, /Not in this game/);
  assert.equal(rows(html)[0].length, 2);
});

test('with no play-by-play, play counts are missing rather than zero and there are no halves', () => {
  const data = build([]);
  const html = compare({data});
  assert.deepEqual(scores(html, 1).slice(0, 2), ['—', '—']);
  assert.equal(scores(html, 1)[4], '—');
  assert.doesNotMatch(html, /0 of 0 made|0 bad-pass/);
  assert.doesNotMatch(single('Brooklyn Meyer', {data}), />Halves</);
});

test('a player short of the game minimum is told that, not that each half was short', () => {
  // Behrens played 6 first-half minutes and 7 in all; the game asks for 10.
  const html = single('Hilary Behrens', {view: 'halves'});
  assert.match(clean(html), /Halves need 10 minutes played in the game/);
  assert.doesNotMatch(html, /Under 5 minutes/);
  assert.equal(dots(html), 0);
});

test('one player cannot be picked twice', () => {
  const meyer = id('Brooklyn Meyer'), smith = id('Hailey Smith');
  const [first, second] = compare({players: [meyer, smith]}).split('Second player');
  assert.match(first, new RegExp(`<option value="${smith}" disabled=""`));
  assert.match(second, new RegExp(`<option value="${meyer}" disabled=""`));
});

test('two shapes from a team with no colors still differ', () => {
  for (const surface of ['light', 'dark']) {
    const plain = matchupBranding({competitors: []}, {}, surface).byTeam;
    const accent = plain.get('x')?.accent ?? (surface === 'dark' ? '#C9D5DB' : '#4F6D7A');
    const second = secondColor(new Map([['x', {accent}]]), {team_id: 'x', alternateColor: null}, surface);
    assert.equal(second, 'var(--cv-accent-color)', surface);
  }
});

test('the chart opens on players who have scores', () => {
  const data = structuredClone(final);
  const bench = data.players.find(player => player.side === 0 && player.scores === null);
  bench.gameScore = 99;
  assert.equal(rows(compare({data}))[0][1], 'Hailey Smith');
});

test('refusing to hide the only half leaves the other one as it was', () => {
  assert.deepEqual(toggleHalf({h1: true, h2: true}, 'h1', ['h1']), {h1: true, h2: true});
});

test('a tooltip covers every dot under it, across stats too', () => {
  const series = [{values: [{score: 0}, {score: 0}, {score: 80}]}, {values: [{score: 60}, {score: null}, {score: 80}]}];
  assert.deepEqual(tooltipEntries(series, 0, 0), [[0, 0], [0, 1], [1, 0]]);
  assert.deepEqual(tooltipEntries(series, 0, 2), [[0, 2], [1, 2]]);
});

test('each half carries its shooting percentage from the derived layer', () => {
  const half = final.players.find(player => player.name === 'Brooklyn Meyer').halves.h1;
  assert.equal(half.ts_pct, half.pts / (2 * (half.fga + 0.44 * half.fta)));
});

test('the one-player chart offers All-round and Halves only', () => {
  const html = single('Audrey Shindelar');
  assert.match(html, />All-round</);
  assert.doesNotMatch(html, />Basics</);
});

test('a radar is cut to its names, so a five-sided one leaves no empty band', () => {
  const box = html => html.match(/viewBox="0 ([-\d.]+) 100 ([\d.]+)"/).slice(1).map(Number);
  const [top, height] = box(single('Audrey Shindelar'));
  assert.ok(height < 92, `${top} ${height}`);
  assert.ok(height < box(compare({}))[1]);
});
