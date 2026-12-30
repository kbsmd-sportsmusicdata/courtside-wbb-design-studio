import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';
import {visualInput} from '../lib/visuals/input.mjs';
import {visualData, usageForTeam} from '../lib/visuals/view.mjs';

const {PlayersVisuals, PlayersBench} = tsRequire('../components/visuals/players.tsx', import.meta.url);
const {SpotlightHeader, SpotlightImpact} = tsRequire('../components/visuals/spotlight-parts.tsx', import.meta.url);
const {appPlayerId, visualPlayerId} = tsRequire('../components/visuals/player-ids.ts', import.meta.url);
const {PlayerExplorer} = tsRequire('../components/design-studio.tsx', import.meta.url);
const {Spotlight} = tsRequire('../components/statpack.tsx', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const data = visualData(visualInput(model, raw), model.plays);
// The id the app's spotlight and box score use.
const id = name => model.players.find(player => player.name === name).id;
const render = (props = {}) => renderToStaticMarkup(h(PlayersVisuals,
  {model, summary: raw, branding, playerId: id('Brooklyn Meyer'), ...props}));
const cards = html => [...html.matchAll(/<section class="cv-card[^"]*"[^>]*aria-label="([^"]+)"/g)].map(match => match[1]);

const spotlight = (playerId = id('Brooklyn Meyer')) => renderToStaticMarkup(h(Spotlight, {model, playerId, onSelect() {},
  header: h(SpotlightHeader, {model, summary: raw, branding, playerId}),
  impact: h(SpotlightImpact, {model, summary: raw, playerId})}));

test('the player header and this game are joined into the spotlight, with usage and TS% once', () => {
  const html = spotlight();
  assert.equal(html.match(/<section class="panel"/g).length, 1);
  assert.deepEqual(cards(html), ['Player header', 'This game']);
  assert.match(html, /<h2>Brooklyn Meyer<\/h2>/);
  assert.match(html, />Net rating</);
  assert.equal(html.match(/>Usage</g).length, 1);
  assert.equal(html.match(/>TS%</g).length, 1);
  assert.ok(html.indexOf('Player header') < html.indexOf('player-metrics'));
  assert.ok(html.indexOf('player-metrics') < html.indexOf('This game'));
});

test('then game scores beside the player radar, then the comparison', () => {
  const html = render();
  assert.deepEqual(cards(html), ['Standing in this game', 'Player radar', 'Compare two players']);
  assert.match(html, /aria-pressed="true">Style</);
});

test('a pick with no minutes shows no one else in their place', () => {
  assert.deepEqual(cards(render({playerId: 'not-in-this-game'})), ['Compare two players']);
  assert.deepEqual(cards(spotlight('not-in-this-game')), []);
});

test('starters vs bench is its own block', () => {
  assert.deepEqual(cards(renderToStaticMarkup(h(PlayersBench, {model, summary: raw, branding}))), ['Starters vs bench']);
});

test('nothing is shown before tip-off or without a box score', () => {
  assert.equal(render({model: {...model, status: {...model.status, state: 'pre'}}}), '');
  assert.equal(render({model: null, summary: undefined}), '');
});

test('it says Updating when the box score is behind', () => {
  assert.doesNotMatch(render(), /Updating/);
  assert.match(render({updating: true}), /role="status">Updating</);
});

test('the radars reopen where the reader left them', () => {
  const html = render({choice: {radar: 'halves', compare: {view: 'overall', players: ['', '']}}});
  assert.match(html, /aria-pressed="true">Halves</);
  assert.match(html, /aria-pressed="true">Overall</);
});

test('the page follows the reviewed order', () => {
  const page = read('../app/page.tsx');
  const order = ['<Spotlight model={boxModel} playerId={playerId} onSelect={setPlayerId} boxUpdating={boxUpdating||summaryLate} header=',
    '<PlayersVisuals', 'aria-label="Player views"', '<PlayerBoxScore', '<PlayersBench'].map(part => page.indexOf(part));
  assert.ok(order.every(at => at > 0), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(page, /<PlayersVisuals[^>]*playerId=\{spotlightPlayers\(boxModel\.teams,boxModel\.players,playerId\)\.selectedId\}/);
});

test('the usage map is the new chart, with the same minimum', () => {
  const html = renderToStaticMarkup(h(PlayerExplorer, {model, branding, select() {}, view: 'Usage map', summary: raw}));
  assert.match(html, /aria-label="Usage vs efficiency"/);
  assert.match(html, /aria-label="Filter players by team"/);
  assert.match(html, /below the minimum of 10 minutes and 3 true shot attempts/);
  assert.doesNotMatch(html, /Usage × efficiency|<svg/);
});

test('the team filter narrows the chart and its count of players left out', () => {
  const all = data.usage, [away, home] = data.teams.map(team => usageForTeam(all, team.team_id));
  assert.ok(away.points.every(point => point.team_id === data.teams[0].team_id));
  assert.equal(away.points.length + home.points.length, all.points.length);
  assert.equal(away.belowMinimum + home.belowMinimum, all.belowMinimum);
  assert.equal(usageForTeam(all, ''), all);
  assert.equal(usageForTeam(null, ''), null);
});

test('the usage chart highlights the app\'s selected player and hands back the app\'s id', () => {
  const html = renderToStaticMarkup(h(PlayerExplorer, {model, branding, select() {}, view: 'Usage map', summary: raw, selectedId: id('Brooklyn Meyer')}));
  assert.match(html, /aria-label="Brooklyn Meyer[^"]*" aria-pressed="true"/);
  const meyer = model.players.find(player => player.name === 'Brooklyn Meyer');
  assert.equal(appPlayerId(model, meyer.athlete_id), meyer.id);
  assert.equal(visualPlayerId(model, meyer.id), String(meyer.athlete_id));
  assert.equal(visualPlayerId(model, ''), '');
  assert.equal(visualPlayerId(model, 'gone'), 'gone');
});

test('the cards have their own key, so React keeps one copy of the views beside them', () => {
  assert.match(read('../app/page.tsx'), /<PlayersVisuals key=\{'cards-'\+selection\.id\}/);
});

test('the comparison numbers are open on wide screens and closed on phones', () => {
  const {isWide} = tsRequire('../components/visuals/use-wide.ts', import.meta.url);
  const screen = width => query => ({matches: width >= Number(query.match(/\d+/)[0])});
  assert.equal(isWide(screen(1440)), true);
  assert.equal(isWide(screen(768)), true);
  assert.equal(isWide(screen(390)), false);
  // Where the page is drawn without a window, the wide layout is assumed.
  assert.match(render(), /<details class="cv-numbers" open="">(?:(?!<\/details>).)*<th scope="col">Stat<\/th>/);
});

test('game scores and the player radar are a level pair, inside the Players page', () => {
  assert.match(render(), /class="cv-pair cv-level"/);
  assert.match(read('../app/page.tsx'), /<div className="players-page" style=\{visualColors\}>/);
});
