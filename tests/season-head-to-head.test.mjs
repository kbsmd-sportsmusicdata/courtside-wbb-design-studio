// Head to head: this game, the season so far and the last 5, from the season file.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';
import {ordinal, perPossession} from '../lib/display.mjs';

const {HeadToHead} = tsRequire('../components/design-studio.tsx', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const file = id => JSON.parse(read(`./fixtures/season/${id}.json`));
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const score = {teams: model.teams.map(({team_id, team, shortName, home_away, ppg, lines}) => ({team_id, team, shortName, home_away, lines, pts: ppg})), status: model.status};
const loaded = (data, teamIds) => ({status: 'loaded', data, teamIds});
const final = loaded(file('401915894'), ['85', '2571']);

// South Carolina at Texas, before tip-off: no box yet, only the scoreboard's teams.
const sc = file('401912839');
const pre = {teams: [{team_id: '2579', team: 'SC', home_away: 'away'}, {team_id: '251', team: 'TEX', home_away: 'home'}], status: {state: 'pre', period: 0}};
const head = (props = {}) => renderToStaticMarkup(h(HeadToHead, {model: null, score: pre, boxUpdating: false, branding: new Map(), season: loaded(sc, ['2579', '251']), ...props}));

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/** Each row as [away, label, home], with `*` on a bold value. */
const table = html => [...html.matchAll(/<tr>(<td.*?)<\/tr>/g)].map(match => {
  const cells = [...match[1].matchAll(/<(td|th)([^>]*)>(.*?)<\/\1>/g)];
  const value = cell => text(cell[3]) + (/ edge/.test(cell[2]) ? '*' : '');
  return [value(cells[0]), text(cells[2][3]), value(cells[4])];
});

test('before tip-off it opens on Season, with ranks and the caption', () => {
  const html = head();
  assert.match(html, /aria-pressed="true">Season</);
  assert.deepEqual(table(html), [
    ['1.24 2nd', 'Points per possession', '1.23 5th'],
    ['0.75 16th', 'Points allowed per possession (lower is better)', '0.75 14th'],
    ['56.2% 8th', 'Effective FG%', '53.7% 25th'],
    ['37.1% 13th*', '3-point %', '32.9% 89th'],
    ['14.4% 12th', 'Turnover rate (lower is better)', '11.9% 2nd'],
    ['47.4% 1st*', 'Offensive rebound %', '41% 15th'],
    ['33.7% 66th', 'Free throw rate', '33.6% 71st'],
  ]);
  assert.match(html, /Season through Dec 31\. D-I games only\. Ranks are out of 363 D-I teams\./);
});

test('Last 5 reads the same seven rows from each team’s last 5 games', () => {
  const html = head({view: 'Last 5'});
  assert.deepEqual(table(html), [
    ['1.34 1st*', 'Points per possession', '1.10 30th'],
    ['0.77 33rd', 'Points allowed per possession (lower is better)', '0.82 62nd'],
    ['58.6% 7th*', 'Effective FG%', '46% 170th'],
    ['33.9% 98th*', '3-point %', '19% 357th'],
    ['12.2% 5th', 'Turnover rate (lower is better)', '13.4% 12th'],
    ['48.6% 1st*', 'Offensive rebound %', '42.7% 12th'],
    ['29.6% 155th', 'Free throw rate', '41.4% 10th*'],
  ]);
  assert.match(html, /Each team’s last 5 games, through Dec 31\./);
});

test('a team without a last 5 shows the empty mark and no bars', () => {
  const data = structuredClone(sc);
  delete data.teams['251'].last5; delete data.teams['251'].last5_rank;
  const html = head({view: 'Last 5', season: loaded(data, ['2579', '251'])});
  assert.deepEqual(table(html)[0], ['1.34 1st', 'Points per possession', '—']);
  assert.equal(html.match(/class="h2h-bar/g), null);
  assert.match(html, /Last 5 needs 5 D-I games/);
});

test('This game keeps its nine rows and adds the season under each value at Final', () => {
  const html = head({model, score, season: final, branding});
  assert.match(html, /aria-pressed="true">This game</);
  const rows = table(html);
  assert.equal(rows.length, 9);
  assert.match(rows[0][0], /^46% Season 42\.4%/);
  assert.match(rows[0][2], /^51\.7% Season 52\.9%/);
  assert.match(rows[8][0], /^16 Season 18\.3/);
  assert.match(rows[8][2], /^28 Season 18\.9/);
  assert.match(html, /Season averages through Dec 12 \(IUIN\) and Dec 13 \(SDST\)\. D-I games only\./);
});

test('while the game is on, only the two shooting rows carry the season', () => {
  const live = {...score, status: {...score.status, state: 'in'}};
  const rows = table(head({model, score: live, season: final}));
  assert.deepEqual(rows.filter(row => row.join(' ').includes('Season')).map(row => row[1]), ['Effective FG%', 'True shooting']);
});

test('on a phone the word Season sits above its number, and the switch gets its pill look', () => {
  assert.match(head({model, score, season: final, branding}), /<small><span>Season <\/span>42\.4%<\/small>/);
  assert.match(read('../app/cards.css'), /max-width: 760px\) \{ \.studio \.h2h td small span \{ display: block; \} \}/);
  assert.match(read('../components/visuals/visuals.css'), /\.cv-card, \.h2h \.cv-switch \{\s*--cv-panel/);
});

test('with no file there is no switch and the card is as before', () => {
  for (const season of [undefined, {status: 'missing', data: null, teamIds: []}, {status: 'waiting', data: null, teamIds: []}]) {
    const html = head({season, model, score});
    assert.doesNotMatch(html, /cv-switch|Season|<small/);
    assert.match(head({season}), /Box stats start at tip-off\./);
  }
});

test('This game still says what it is waiting for, with the switch above', () => {
  const html = head({view: 'This game'});
  assert.match(html, /aria-pressed="false">Season</);
  assert.match(html, /Box stats start at tip-off\./);
});

test('the reader’s pick is held by the page and cleared with the game', () => {
  const page = read('../app/page.tsx');
  assert.match(page, /<HeadToHead [^>]*season=\{season\} view=\{headView\} onView=\{setHeadView\}/);
  assert.match(page, /setHeadView\(null\)[^\n]*\[selection\.id\]/);
});

test('ranks read as places and points per possession keep two decimals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '102nd', '111th']);
  assert.deepEqual([perPossession(1.1), perPossession(0.751), perPossession(undefined), ordinal(undefined)], ['1.10', '0.75', '—', '']);
});
