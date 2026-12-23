import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
import { scoreCandidates } from '../lib/score-snapshot.mjs';

const { ScorePanel } = await tsImport('../components/statpack.tsx', import.meta.url);
const competitors = ['away', 'home'].map((homeAway, i) => ({
  homeAway, team: {id: String(i+1), abbreviation: homeAway}, score: '0', linescores: []
}));

function scorePanel(type, period, displayClock, {booth = false, fallback = false} = {}) {
  const status = {type, period, displayClock};
  const comp = {competitors, status, date: '2026-12-22T16:00:00Z'};
  const scoreboard = {fetchedAt: 30000, data: {events: fallback ? [] : [{id:'1',status,competitions:[comp]}]}};
  const summary = {fetchedAt: 60000, data: {header: {competitions:[comp]}}};
  const {score} = scoreCandidates({scoreboard, summary}, '1');
  return renderToStaticMarkup(createElement(ScorePanel, {
    score, booth, state:{scoreboard,summary}, now:60000, branding:new Map(), teamContext:new Map()
  }));
}

test('Overview and Booth show the normalized live label and live pill', () => {
  for (const booth of [false,true]) {
    const html = scorePanel({state:'in', name:'STATUS_IN_PROGRESS', shortDetail:'4:54 - 4th'}, 4, '4:54', {booth});
    assert.match(html, /class="game-status-pill live">Q4 · 4:54<\/strong>/);
    assert.doesNotMatch(html, /4:54 - 4th/);
  }
});

test('quarter-end and halftime labels omit the clock and the live pill', () => {
  const end = scorePanel({state:'in', shortDetail:'End of 3rd'}, 3, '0:00');
  assert.match(end, /class="game-status-pill">End Q3<\/strong>/);
  const half = scorePanel({state:'in', name:'STATUS_HALFTIME', shortDetail:'Halftime'}, 2, '0:00', {booth:true});
  assert.match(half, /class="game-status-pill">Half<\/strong>/);
});

test('overtime labels use OT and 2OT even when the summary is the fallback', () => {
  for (const [period, raw, label] of [[5,'OT','OT'],[6,'2OT','2OT']]) {
    const html = scorePanel({state:'in',shortDetail:'4:19 - '+raw}, period, '4:19', {fallback:true});
    assert.match(html, new RegExp('class="game-status-pill live">'+label+' · 4:19</strong>'));
  }
});

test('regulation and overtime finals show only Final in the status label', () => {
  for (const [p,name] of [[4,'STATUS_FINAL'],[5,'STATUS_FINAL_OT']]) {
    const html = scorePanel({state:'post',name,completed:true,shortDetail:'Final/OT'}, p, '0:00');
    assert.match(html, /class="game-status-pill">Final<\/strong>/);
    assert.doesNotMatch(html, /Final\/OT|0:00/);
  }
});

test('scheduled games show their tip time instead of the raw ESPN label', () => {
  const raw = '12/22 - 11:00 AM EST';
  const html = scorePanel({state:'pre',name:'STATUS_SCHEDULED',shortDetail:raw}, 0, '0:00');
  assert.match(html, /class="game-status-pill">\d+:\d+ [AP]M [^<]+<\/strong>/);
  assert.ok(!html.includes(raw));
});
