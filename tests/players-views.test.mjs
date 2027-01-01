// Players shows one view at a time: the player, the box score, the comparison or the usage map.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';

const {PlayersPage, pickerNames} = tsRequire('../components/players-page.tsx', import.meta.url);
const {Spotlight} = tsRequire('../components/statpack.tsx', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const meyer = model.players.find(player => player.name === 'Brooklyn Meyer');
const page = (props = {}) => renderToStaticMarkup(h(PlayersPage, {model, summary: raw, branding, playerId: meyer.id,
  onSelect() {}, teamFilter: '', setTeamFilter() {}, onChoice() {}, ...props}));
const cards = html => [...html.matchAll(/<section class="cv-card[^"]*"[^>]*aria-label="([^"]+)"/g)].map(match => match[1]);
const views = html => [...html.match(/<nav[^>]*aria-label="Player views".*?<\/nav>/)[0]
  .matchAll(/aria-pressed="(true|false)"[^>]*>([^<]+)</g)].map(match => [match[2], match[1] === 'true']);
const words = html => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

test('Players opens on the player, with four views to choose from', () => {
  const html = page();
  assert.deepEqual(views(html), [['Player', true], ['Box score', false], ['Compare two', false], ['Usage map', false]]);
  assert.match(html, /<h2>Player spotlight<\/h2>/);
  assert.deepEqual(cards(html), ['Player header', 'This game', 'Standing in this game', 'Player radar']);
  assert.doesNotMatch(html, /Player box score|Starters vs bench|Compare two players|Usage vs efficiency/);
});

test('the player line is the whole box line, and the per-40 chips are gone', () => {
  const html = page();
  const line = words(html.match(/<div class="player-metrics player-line">(.*?)<\/div><section/)[1]);
  for (const label of ['MIN', 'PTS', 'REB', 'AST', 'FG', '3PT', 'FT', 'TO', 'PF', 'STL', 'BLK', 'TS%', 'Usage'])
    assert.ok(line.includes(`|${label}|`), label);
  assert.ok(line.includes(`|${meyer.fg}|FG|`));
  assert.ok(line.includes(`|${meyer.pf}|PF|`));
  assert.doesNotMatch(html, /\/40/);
  // Minutes are in the line, so the row above it doesn't repeat them.
  assert.doesNotMatch(html.match(/<div class="spotline">(.*?)<\/div>/)[1], /MIN/);
});

test('a missing stat in the line is a dash, not a zero', () => {
  const players = model.players.map(player => player.id === meyer.id ? {...player, fg: null, pf: null} : player);
  const html = page({model: {...model, players}});
  const line = words(html.match(/<div class="player-metrics player-line">(.*?)<\/div><section/)[1]);
  assert.match(line, /\|[—–]\|FG\|/);
  assert.match(line, /\|[—–]\|PF\|/);
});

test('each player who entered can be picked by name, team by team', () => {
  const html = page();
  const picks = html.match(/<div class="player-picks".*?<\/div><\/div>/)[0];
  const entered = model.players.filter(player => player.participation !== 'dnp');
  assert.equal([...picks.matchAll(/<button/g)].length, entered.length);
  assert.equal([...picks.matchAll(/aria-pressed="true"/g)].length, 1);
  assert.match(picks, /<button[^>]*aria-pressed="true"[^>]*aria-label="Brooklyn Meyer/);
  // The list stays for phones.
  assert.match(html, /<select id="spotlight"/);
});

test('two players with one last name are told apart', () => {
  const names = pickerNames([{id: 'a', name: 'Jordan Smith'}, {id: 'b', name: 'Casey Smith'}, {id: 'c', name: 'Ana De La Cruz'}]);
  assert.deepEqual([...names.values()], ['Jordan Smith', 'Casey Smith', 'Cruz']);
});

test('the box score view has the two tables and the sortable one', () => {
  const byTeam = page({initialView: 'Box score'});
  assert.match(byTeam, /Player box score/);
  assert.match(byTeam, /aria-pressed="true"[^>]*>By team</);
  assert.match(byTeam, /aria-pressed="false"[^>]*>Combined, sortable</);
  assert.doesNotMatch(byTeam, /Player spotlight|Standing in this game/);
  const combined = page({initialView: 'Box score', initialBox: 'Combined, sortable'});
  assert.match(combined, /Combined player box/);
  assert.doesNotMatch(combined, /Player box score/);
});

test('the comparison and the usage map each stand alone', () => {
  const compare = page({initialView: 'Compare two'});
  assert.deepEqual(cards(compare), ['Compare two players']);
  assert.doesNotMatch(compare, /Player spotlight/);
  const usage = page({initialView: 'Usage map'});
  assert.match(usage, /aria-label="Usage vs efficiency"/);
  assert.doesNotMatch(usage, /Player spotlight|Compare two players/);
});

test('before tip-off the comparison says when it starts', () => {
  const html = page({initialView: 'Compare two', model: {...model, status: {...model.status, state: 'pre'}}});
  assert.match(html, /The comparison starts after tip-off\./);
});

test('every view says when the box score is behind', () => {
  for (const initialView of ['Player', 'Box score', 'Compare two', 'Usage map'])
    assert.match(page({initialView, boxUpdating: true}), /role="status">Box stats · Updating</, initialView);
});

test('the Booth spotlight is unchanged', () => {
  const html = renderToStaticMarkup(h(Spotlight, {model, playerId: meyer.id, onSelect() {}}));
  assert.doesNotMatch(html, /player-picks|player-line/);
  assert.match(html, /MIN<\/span><\/div><div class="player-metrics">/);
});

test('the app shows this page on the Players tab, fresh for each game', () => {
  assert.match(read('../app/page.tsx'), /tab==='Players'&&boxModel&&<PlayersPage key=\{selection\.id\}/);
});

test('on a phone the player line fills four full rows', () => {
  const css = read('../app/cards.css');
  const phone = css.slice(css.indexOf("/* On a phone the line's rows"));
  assert.match(phone, /@media \(max-width: 599px\)/);
  assert.match(phone, /\.player-line \{ grid-template-columns: repeat\(12, minmax\(0, 1fr\)\); \}/);
  assert.match(phone, /\.player-line > \* \{ grid-column: span 3; \}/);
  // FG, 3PT and FT take thirds; TS% and Usage take halves.
  assert.match(phone, /:nth-child\(n\+5\):nth-child\(-n\+7\) \{ grid-column: span 4; \}/);
  assert.match(phone, /:nth-child\(n\+12\) \{ grid-column: span 6; \}/);
  // The spans count on this order.
  const labels = [...page().match(/<div class="player-metrics player-line">(.*?)<\/div><section/)[1].matchAll(/<span>([^<]+)<\/span>/g)].map(match => match[1]);
  assert.deepEqual(labels, ['MIN', 'PTS', 'REB', 'AST', 'FG', '3PT', 'FT', 'TO', 'PF', 'STL', 'BLK', 'TS%', 'Usage']);
});

test('with no box score to show yet, the tab says what it is waiting for', () => {
  const {PlayersWaiting} = tsRequire('../components/players-page.tsx', import.meta.url);
  const waiting = renderToStaticMarkup(h(PlayersWaiting, {state: 'in'}));
  assert.match(waiting, /role="status">Waiting for box stats that match the score\.</);
  assert.match(renderToStaticMarkup(h(PlayersWaiting, {state: 'pre'})), /Box stats start at tip-off\./);
  assert.match(read('../app/page.tsx'), /tab==='Players'&&!boxModel&&score&&<PlayersWaiting state=\{score\.status\.state\}\/>/);
});
