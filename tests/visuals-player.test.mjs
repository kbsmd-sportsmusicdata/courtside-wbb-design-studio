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
import { initials, signed } from '../lib/visuals/format.mjs';
import { matchupBranding } from '../lib/team-branding.mjs';

const { PlayerHeader, StatTiles, ScoreBars } = tsRequire('../components/visuals/index.ts', import.meta.url);

const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const build = (summary = raw, plays = summary.plays) => visualData(visualInput(adaptSummary(summary), summary), plays);
const rebuilt = (quarter, plays = raw.plays) => visualData(visualInput(periodRecaps(adaptSummary(raw), true)[`401915894_Q${quarter}`], raw), plays, quarter);
const final = build();
const id = (name, data = final) => data.players.find(player => player.name === name).id;
const render = (component, name, data = final, extra = {}) =>
  renderToStaticMarkup(h(component, {data, branding, playerId: id(name), ...extra}));
const words = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const rows = html => [...html.replace(/<!-- -->/g, '').matchAll(/<tr[^>]*>(.*?)<\/tr>/g)]
  .map(([, row]) => [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell));
// Takes away one substitution, so the lineups stop adding up to five.
const unclean = raw.plays.filter(play => play !== raw.plays.find(entry => entry.type?.text === 'Substitution'));

test('players are listed away team first, then by points and minutes', () => {
  const sides = final.players.map(player => player.team_id);
  assert.equal(new Set(sides).size, 2);
  assert.equal(sides.lastIndexOf(sides[0]) + 1, sides.filter(side => side === sides[0]).length);
  assert.equal(final.players[0].name, 'Hailey Smith');
});

test('signed whole numbers and initials', () => {
  assert.deepEqual([34, -29, 0, null].map(signed), ['+34', '-29', '0', '—']);
  assert.equal(initials('Brooklyn Meyer'), 'BM');
});

test('V5a shows the photo, team, position and per-40 chips', () => {
  const html = render(PlayerHeader, 'Brooklyn Meyer');
  assert.match(words(html), /South Dakota State • Forward\|/);
  assert.match(words(html), /Brooklyn Meyer\|STL\/40\|1\.4\|BLK\/40\|5\.5\|AST\/40\|2\.8\|/);
  assert.match(html, /<img[^>]+headshots/);
  assert.doesNotMatch(html, /accuracy/i);
});

test('V5a falls back to initials, and holds the chips until Q2 and enough minutes', () => {
  const noPhoto = structuredClone(raw);
  for (const group of noPhoto.boxscore.players) for (const row of group.statistics[0].athletes) delete row.athlete.headshot;
  const html = render(PlayerHeader, 'Brooklyn Meyer', build(noPhoto));
  assert.doesNotMatch(html, /<img/);
  assert.match(words(html), /\|BM\|/);
  assert.match(words(render(PlayerHeader, 'Brooklyn Meyer', rebuilt(1))), /STL\/40\|—\|BLK\/40\|—\|AST\/40\|—\|/);
  const short = final.players.find(player => player.chips === null);
  assert.ok(short, 'someone played under a quarter of the game');
  assert.match(words(render(PlayerHeader, short.name)), /STL\/40\|—\|/);
});

test('V6b shows the four tiles for both check players', () => {
  assert.match(words(render(StatTiles, 'Brooklyn Meyer')), /\+34\|Net rating\|\+83\|On\/Off\|19\.5%\|Usage\|74\.2%\|TS%\|/);
  const html = render(StatTiles, 'Audrey Shindelar');
  assert.match(words(html), /\|0\|Net rating\|-29\|On\/Off\|28\.4%\|Usage\|66\.6%\|TS%\|/);
  assert.match(html, /Net rating and On\/Off swing a lot in one game\./);
});

test('V6b hides net rating and On/Off when the lineups do not add up', () => {
  assert.match(words(render(StatTiles, 'Brooklyn Meyer', build(raw, unclean))), /—\|Net rating\|—\|On\/Off\|19\.5%\|/);
});

test('V5c scores five stats against players in this game', () => {
  const html = render(ScoreBars, 'Audrey Shindelar');
  assert.deepEqual(rows(html).slice(1), [['TS%', '73'], ['AST%', '90'], ['Low TOV%', '82'], ['RIM%', '94'], ['DREB%', '83']]);
  assert.deepEqual([...html.matchAll(/class="cv-score-fill" style="width:(\d+)%/g)].map(match => match[1]), ['73', '90', '82', '94', '83']);
  assert.match(html, /Compared with players in this game/);
  assert.match(html, /aria-label="Standing in this game"/);
  assert.match(html, /Out of 100, not percentages\. 50 is the middle player\./);
  assert.doesNotMatch(html, /percentile|Game scores/i);
  assert.doesNotMatch(words(html), /\d(st|nd|rd|th)\|/);
});

test('V5c draws nothing for a missing score and waits for Q2', () => {
  const data = structuredClone(final);
  data.players.find(player => player.name === 'Audrey Shindelar').scores.rim_pct = null;
  const html = render(ScoreBars, 'Audrey Shindelar', data);
  assert.deepEqual(rows(html)[4], ['RIM%', '—']);
  assert.equal((html.match(/class="cv-score-fill"/g) ?? []).length, 4);
  const early = render(ScoreBars, 'Brooklyn Meyer', rebuilt(1));
  assert.match(early, /Scores start in Q2/);
  assert.doesNotMatch(early, /cv-score-fill/);
  const short = final.players.find(player => player.scores === null);
  assert.match(render(ScoreBars, short.name), /Not enough minutes yet/);
});

test('a rebuilt quarter with unclean lineups hides the chips and the score bars', () => {
  const data = rebuilt(3, unclean);
  assert.equal(render(ScoreBars, 'Brooklyn Meyer', data), '');
  assert.doesNotMatch(render(PlayerHeader, 'Brooklyn Meyer', data), /STL\/40/);
});

test('each visual says when the numbers are updating, and a score-only snapshot hides it', () => {
  for (const component of [PlayerHeader, StatTiles, ScoreBars]) {
    assert.match(render(component, 'Brooklyn Meyer', final, {updating: true}), /Updating/);
    assert.equal(renderToStaticMarkup(h(component, {data: null, branding, playerId: ''})), '');
  }
});

test('a recounted quarter with unclear lineups shows no usage, on the tile or the map', () => {
  const data = rebuilt(3, unclean);
  assert.equal(data.players.find(player => player.name === 'Destini Craig').usage, null);
  assert.match(words(render(StatTiles, 'Destini Craig', data)), /—\|Usage\|/);
});

test('a player with no counted stats on a recounted quarter keeps the photo and position', () => {
  const brennen = rebuilt(4).players.find(player => player.name === 'Hailee Brennen');
  assert.equal(brennen.position, 'F');
  assert.match(brennen.photo, /headshots/);
});

test('a live quarter with unclear lineups hides the bars instead of blaming minutes', () => {
  const snapshot = {...periodRecaps(adaptSummary(raw), true)['401915894_Q2'], stats_source: 'live'};
  const data = visualData(visualInput(snapshot, raw), unclean, 2);
  assert.equal(render(ScoreBars, 'Brooklyn Meyer', data), '');
  assert.doesNotMatch(render(PlayerHeader, 'Brooklyn Meyer', data), /STL\/40/);
});

test('a picked player who is not in the data is not swapped for someone else', () => {
  for (const component of [PlayerHeader, StatTiles, ScoreBars])
    assert.equal(renderToStaticMarkup(h(component, {data: final, branding, playerId: 'nobody'})), '');
  assert.match(renderToStaticMarkup(h(StatTiles, {data: final, branding, playerId: ''})), /Net rating/);
});

test('photos load only from ESPN and send no referrer', () => {
  assert.match(render(PlayerHeader, 'Brooklyn Meyer'), /<img[^>]+referrerPolicy="no-referrer"/i);
  const elsewhere = structuredClone(raw);
  for (const group of elsewhere.boxscore.players) for (const row of group.statistics[0].athletes)
    row.athlete.headshot = {href: 'https://example.com/a.png'};
  assert.doesNotMatch(render(PlayerHeader, 'Brooklyn Meyer', build(elsewhere)), /<img/);
});

test('the header takes its white from the color block', () => {
  assert.match(render(PlayerHeader, 'Brooklyn Meyer', final, {branding: new Map()}), /--cv-ink:var\(--cv-white\)/);
});
