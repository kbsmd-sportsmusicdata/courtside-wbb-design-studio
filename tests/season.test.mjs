// The season file: what was done before this game, read once and never in the way of the live feed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {SEASON_BASE, SeasonFile, idleSeason, seasonNote, seasonYear, usableSeason} from '../lib/season.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const file = id => JSON.parse(read(`./fixtures/season/${id}.json`));
const game = {eventId: '401915894', teamIds: ['85', '2571'], date: '2026-12-19T19:00Z'};
const good = file('401915894');
const reply = (body, status = 200) => ({ok: status === 200, status, text: async () => body});
const answers = (...list) => { const calls = []; const fetcher = async url => { calls.push(url); const next = list.shift(); if (next instanceof Error) throw next; return next; }; return {calls, fetcher}; };
const load = (fetcher, options = {}) => new SeasonFile(game, {fetcher, ...options});

test('the three test files are usable for their games', () => {
  for (const [id, teamIds, date] of [['401915894', ['85', '2571'], '2026-12-19T19:00Z'], ['401918851', ['526', '2579'], '2026-11-17T23:00Z'], ['401912839', ['2579', '251'], '2027-01-03T18:00Z']])
    assert.ok(usableSeason(file(id), {eventId: id, teamIds, date}), id);
});

test('a wrong game, schema, team or date makes the file count as missing', () => {
  assert.equal(usableSeason(good, {...game, eventId: '401918851'}), false);
  assert.equal(usableSeason({...good, schema: 2}, game), false);
  assert.equal(usableSeason(good, {...game, teamIds: ['85', '251']}), false);
  assert.equal(usableSeason({...good, before: '2026-12-20'}, game), false);
  assert.equal(usableSeason({...good, players: undefined}, game), false);
  assert.equal(usableSeason(null, game), false);
  // 01:00 UTC is still the evening before in Eastern time.
  assert.equal(usableSeason(good, {...game, date: '2026-12-19T01:00Z'}), false);
});

test('the year is the one the season ends in', () => {
  assert.equal(seasonYear('2026-11-02T18:00Z'), 2027);
  assert.equal(seasonYear('2027-04-04T18:00Z'), 2027);
});

test('it asks once for the file at the public address', async () => {
  assert.equal(SEASON_BASE, 'https://raw.githubusercontent.com/kbsmd-sportsmusicdata/courtside-wbb-design-studio/season-stats/season');
  const {calls, fetcher} = answers(reply(JSON.stringify(good)));
  const season = load(fetcher);
  await season.poll(); await season.poll();
  assert.deepEqual(calls, [`${SEASON_BASE}/2027/401915894.json`]);
  assert.equal(season.status, 'loaded');
  assert.equal(season.data.players['5109985'].name, 'Brooklyn Meyer');
});

test('no file, or a cut-off one, is missing and not asked for again', async () => {
  for (const answer of [reply('404: Not Found', 404), reply(JSON.stringify(good).slice(0, 400))]) {
    const {calls, fetcher} = answers(answer);
    const season = load(fetcher);
    await season.poll(); await season.poll();
    assert.equal(season.status, 'missing'); assert.equal(season.data, null); assert.equal(calls.length, 1);
  }
});

test('a network error is tried on the next two polls, then left alone', async () => {
  const down = new Error('offline');
  const {calls, fetcher} = answers(down, reply('', 503), down);
  const season = load(fetcher);
  await season.poll(); assert.equal(season.status, 'waiting');
  await season.poll(); await season.poll(); await season.poll();
  assert.equal(season.status, 'failed'); assert.equal(calls.length, 3);
});

test('a request that never answers times out', async () => {
  const season = load((url, {signal}) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))), {timeout: 5});
  await season.poll();
  assert.equal(season.status, 'waiting');
});

test('with no address the feature is off and nothing is requested', async () => {
  const {calls, fetcher} = answers();
  const season = load(fetcher, {base: ''});
  await season.poll();
  assert.equal(season.status, 'off'); assert.equal(calls.length, 0);
});

test('Feed status says what became of the file', () => {
  assert.equal(seasonNote('loaded', good, game.teamIds), 'Season numbers: loaded, through Dec 13');
  assert.equal(seasonNote('missing'), 'Season numbers: not available for this game');
  assert.equal(seasonNote('failed'), 'Season numbers: couldn’t load');
  assert.equal(seasonNote('waiting'), '');
  assert.equal(seasonNote('off'), '');
  const {FeedStatus} = tsRequire('../components/statpack.tsx', import.meta.url);
  const props = {state: {final: true, scoreboard: {}, summary: {}, delta: {added: [], changed: [], removed: [], duplicates: 0}}, eventId: game.eventId, date: '2026-12-19', model: null, now: 0};
  const on = renderToStaticMarkup(h(FeedStatus, {...props, season: {status: 'loaded', data: good, teamIds: game.teamIds}}));
  assert.match(on, /Season numbers: loaded, through Dec 13/);
  assert.match(on, /Season and last 5 are Courtside’s calculations from SportsDataverse’s ESPN data \(<a href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"[^>]*>CC BY 4\.0<\/a>\)/);
  assert.doesNotMatch(on, /separate season snapshot/);
  assert.doesNotMatch(renderToStaticMarkup(h(FeedStatus, props)), /Season numbers:|SportsDataverse/);
});

test('the page reads the file beside the live feed, not through it', () => {
  const page = read('../app/page.tsx');
  assert.match(page, /useSeason\(/);
  // A finished game stops polling, so the retries keep the poll's 30-second pace on their own.
  assert.match(read('../hooks/use-season.ts'), /setInterval\(\(\) => next\.poll\(\), 30000\)/);
  assert.match(page, /season=\{season\}/);
  assert.doesNotMatch(read('../lib/poller.mjs'), /season\.mjs/);
});

test('with no address the screens hear off, not waiting', () => {
  assert.equal(idleSeason('').status, 'off');
  assert.equal(idleSeason().status, 'waiting');
  assert.match(read('../hooks/use-season.ts'), /const idle = idleSeason\(\)/);
});

test('the teams come from the accepted score, so a failed scoreboard still gets its file', () => {
  const page = read('../app/page.tsx');
  assert.match(page, /const seasonTeams=\(score\?\.teams\?\?\[\]\)\.map\(\(t:\{team_id:string\}\)=>t\.team_id\)\.sort\(\);/);
  assert.doesNotMatch(page.match(/useSeason\([^;]*;/)[0], /competitors/);
});

test('the game date comes through the score adapter, from the scoreboard or the summary', async () => {
  const {scoreCandidates} = await import('../lib/score-snapshot.mjs');
  const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
  const feed = data => ({data, errors: 0, fetchedAt: 1});
  const {score} = scoreCandidates({scoreboard: feed(null), summary: feed(raw)}, '401915894');
  assert.equal(score.date, new Date(raw.header.competitions[0].date).toISOString());
  const board = {events: [{id: '401915894', date: '2026-12-19T20:00Z', competitions: [{...raw.header.competitions[0], date: undefined}]}]};
  assert.equal(scoreCandidates({scoreboard: feed(board), summary: feed(null)}, '401915894').score.date, '2026-12-19T20:00:00.000Z');
  const page = read('../app/page.tsx');
  assert.match(page, /useSeason\(score&&!state\?\.excluded\?selection\.id:'',score\?\.date,seasonTeams\)/);
  assert.doesNotMatch(page, /seasonDate/);
});
