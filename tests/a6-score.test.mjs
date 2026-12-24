import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
import { LivePoller } from '../lib/poller.mjs';
import { adaptBoothBox, adaptBoothGame } from '../lib/booth-data.mjs';
import { adaptSummary } from '../lib/statpack.mjs';

const { ScorePanel, Spotlight } = await tsImport('../components/statpack.tsx', import.meta.url);
const { BoothScoreStrip, BoothQuarterSplits, BoothTeamComparison, BoothSlot } = await tsImport('../components/booth-console.tsx', import.meta.url);
const { HeadToHead } = await tsImport('../components/design-studio.tsx', import.meta.url);
const eventId = '401918851';
const status = (period = 3, clock = '7:33') => ({
  period, displayClock: clock, type: {state: period ? 'in' : 'pre', shortDetail: clock}
});
function competition(score, cells, state, turnovers) {
  return {status: state, competitors: ['away', 'home'].map((homeAway, i) => {
    const points = state.period ? (i ? score : 42) : 0;
    const lines = state.period ? (i ? cells : [15, 20, 7]) : [];
    return {homeAway, team: {id: String(i+1), abbreviation: i ? 'HOME' : 'AWAY'}, score: String(points),
      linescores: lines.map(value => ({value})), turnovers};
  })};
}
function harness(schedule = () => 0) {
  let source, current, at = 0;
  const latest = () => current;
  const poller = new LivePoller({
    eventId, teamIds: new Set(['1','2']), date: '20261117', now: () => at, schedule, cancel: () => {}, onChange: state => {current = state},
    fetcher: async kind => ({data: source[kind], fetchedAt: at, route: 'test'})
  });
  function poll(board, summary, {boardCells = [20, 20, board-40], summaryCells = [20, 20, summary-40],
    boardStatus = status(), summaryStatus = status(3, '7:30'), turnovers = 10,
    boardMissing = false, boxPoints} = {}) {
    const boardComp = competition(board, boardCells, boardStatus);
    const summaryComp = competition(summary, summaryCells, summaryStatus);
    source = {
      scoreboard: {events: boardMissing ? [] : [{id: eventId,status: boardStatus,competitions:[boardComp]}]},
      summary: {header: {id: eventId,competitions:[summaryComp]}, boxscore: {
        teams: [{team:{id:'2'},statistics:[{name:'totalTurnovers',displayValue:String(turnovers)}]}],
        ...(boxPoints == null ? {} : {players:[{team:{id:'2'},statistics:[{keys:['points'],totals:[String(boxPoints)]}]}]})
      }, plays: []}
    };
    at += 30000;
    return poller.refresh();
  }
  return {poll, latest};
}
const branding = new Map();
const notice = 'Scores differ between feeds. Box stats are catching up.';
function render(state, booth = true) {
  const model = state.boxSummary ? adaptSummary(state.boxSummary) : null;
  const shared = {score: state.score, boxUpdating: state.boxUpdating, branding};
  const header = renderToStaticMarkup(booth ? h(BoothScoreStrip, {
    ...shared, state, now: state.scoreboard.fetchedAt, model: adaptBoothGame(model), refresh: () => {}, exit: () => {},
  }) : h(ScorePanel, {...shared,state,now:state.scoreboard.fetchedAt,booth:false,teamContext:new Map()}));
  const split = renderToStaticMarkup(h(BoothQuarterSplits, {score: state.score, branding}));
  const points = renderToStaticMarkup(booth ? h(BoothTeamComparison, {
    ...shared, model: adaptBoothBox(model), updating:state.boxUpdating,
  }) : h(HeadToHead, {...shared, model}));
  return {header, split, points};
}
function assertScore(state, points, currentQuarter) {
  const {header, split, points: comparison} = render(state);
  assert.match(header, new RegExp('class="score-value">'+points+'<'));
  assert.doesNotMatch(header, /aria-label="Quarter scores"/);
  assert.match(split, new RegExp('aria-label="Q3".*?aria-label="HOME '+currentQuarter+'"'));
  assert.match(split, /aria-label="Q4".*?aria-label="HOME —"/);
  assert.match(split, new RegExp('aria-label="HOME total '+points+'"'));
  assert.match(comparison, new RegExp('scope="row">Points</th><td[^>]*>42</td><td[^>]*>'+points+'</td>'));
}
for (const [board, summary] of [[46, 49], [49, 46]]) {
  test('Booth and Overview use scoreboard '+board+' while summary has '+summary, async () => {
    const {poll, latest} = harness();
    await poll(45, 45, {turnovers: 8});
    await poll(board, summary, {turnovers: 12});
    const state = latest();
    assertScore(state, board, board-40);
    const {header, points} = render(state);
    assert.ok(header.includes(notice));
    assert.match(points, /Updating/);
    assert.match(points, /scope="row">Turnovers<\/th><td>—<\/td><td[^>]*>8<\/td>/);
    assert.doesNotMatch(points, /scope="row">Turnovers<\/th><td>—<\/td><td[^>]*>12<\/td>/);
    const overview = render(state, false);
    assert.match(overview.header, /aria-label="Quarter scores"/);
    assert.match(overview.points, new RegExp('scope="row">Points</th><td[^>]*>'+board+'</td>'));
    await poll(board, board, {turnovers: 12});
    assert.doesNotMatch(render(latest()).points, /Updating/);
    assert.match(render(latest()).points, /scope="row">Turnovers<\/th><td>—<\/td><td[^>]*>12<\/td>/);
  });
}

test('pregame zero with blank quarter cells produces no mismatch notice', async () => {
  const {poll, latest} = harness();
  await poll(0, 0, {boardStatus:status(0, '0:00'),summaryStatus:status(0, '0:00')});
  const {header, split, points} = render(latest());
  assert.doesNotMatch(header, /Scores differ between feeds|Updating/);
  assert.match(header, /class="score-value">0</);
  for (const q of [1,2,3,4]) assert.match(split, new RegExp('aria-label="Q'+q+'".*?aria-label="HOME —"'));
  assert.match(split, /aria-label="HOME total 0"/);
  assert.match(points, /scope="row">Points<\/th><td[^>]*>0/);
});

test('an inconsistent response holds the entire previous score and clock', async () => {
  const {poll, latest} = harness();
  await poll(46, 46);
  await poll(49, 49, {boardCells:[20, 20, 6], boardStatus:status(3,'6:30')});
  assertScore(latest(), 46, 6);
  assert.equal(latest().score.status.clock, '7:33');
  assert.equal(latest().score.fetchedAt, 30000);
  assert.match(render(latest()).header, /Updating/);
});

test('after two more inconsistent polls backfill the current quarter and keep Updating until reconciliation', async () => {
  const {poll, latest} = harness();
  await poll(46, 46);
  const mismatch = {boardCells:[20, 20, 6], boardStatus:status(3,'6:30')};
  await poll(49, 49, mismatch);
  await poll(49, 49, mismatch);
  assertScore(latest(), 46, 6);
  await poll(49, 49, mismatch);
  assertScore(latest(), 49, 9);
  assert.equal(latest().score.status.clock, '6:30');
  assert.equal(latest().score.fetchedAt, 120000);
  assert.match(render(latest()).header, /Updating/);
  await poll(49, 49);
  assertScore(latest(), 49, 9);
  assert.doesNotMatch(render(latest()).header, /Updating/);
});

test('summary fallback supplies its own total, quarter cells, clock and timestamp', async () => {
  const {poll, latest} = harness();
  await poll(46, 49, {boardMissing:true});
  assertScore(latest(), 49, 9);
  assert.equal(latest().score.source, 'summary');
  assert.equal(latest().score.status.clock, '7:30');
  assert.equal(latest().score.fetchedAt, 30000);
});


test('a matching summary header cannot admit a box whose own point total still lags', async () => {
  const {poll, latest} = harness();
  await poll(46, 46, {turnovers: 8, boxPoints: 46});
  await poll(49, 49, {turnovers: 12, boxPoints: 46});
  assertScore(latest(), 49, 9);
  assert.match(render(latest()).points, /Updating/);
  assert.match(render(latest()).points, /scope="row">Turnovers<\/th><td>—<\/td><td[^>]*>8<\/td>/);
  await poll(49, 49, {turnovers: 12, boxPoints: 49});
  assert.doesNotMatch(render(latest()).points, /Updating/);
});


test('final headers keep polling until the final box totals agree', async () => {
  const scheduled = [];
  const {poll, latest} = harness((_, delay) => scheduled.push(delay));
  await poll(46, 46, {boxPoints: 46});
  const finalStatus = {...status(4, '0:00'), type: {state:'post', shortDetail:'Final', completed:true}};
  const finalFeeds = {boardStatus: finalStatus, summaryStatus: finalStatus,
    boardCells:[20, 20, 6, 3], summaryCells:[20, 20, 6, 3]};

  await poll(49, 49, {...finalFeeds, boxPoints:46});
  assert.equal(latest().score.teams[1].pts, 49);
  assert.equal(latest().boxSummary.header.competitions[0].competitors[1].score, '46');
  assert.equal(latest().boxUpdating, true);
  assert.equal(latest().final, false);
  assert.deepEqual(scheduled, [30000, 30000]);

  await poll(49, 49, {...finalFeeds, boxPoints:49});
  assert.equal(latest().boxSummary.header.competitions[0].competitors[1].score, '49');
  assert.equal(latest().boxUpdating, false);
  assert.equal(latest().final, true);
  assert.deepEqual(scheduled, [30000, 30000]);
});


test('Spotlight stats render with optional views hidden until present', () => {
  const model={teams:[],players:[],insights:{tallies:{}}};
  const props={model,playerId:'',onSelect:()=>{}};
  const hidden=renderToStaticMarkup(h(Spotlight,{...props,extra:h(BoothSlot,{kind:'spotlight'})}));
  assert.match(hidden,/Player spotlight/);
  assert.doesNotMatch(hidden,/booth-slot/);
  const supplied=renderToStaticMarkup(h(Spotlight,{...props,extra:h(BoothSlot,{kind:'spotlight'},'Sample view')}));
  assert.match(supplied,/booth-slot-spotlight.*Sample view/);
});


test('Booth score strip formats win probability at display precision and hides a missing sample', async () => {
  const {poll, latest} = harness();
  await poll(46,46);
  const base={score:latest().score,state:latest(),now:30000,branding,refresh:()=>{},exit:()=>{}};
  const live=renderToStaticMarkup(h(BoothScoreStrip,{...base,model:{winProbability:{home:.524,away:.476}}}));
  assert.match(live,/AWAY 47\.6% · HOME 52\.4%/);
  const nearFinal=renderToStaticMarkup(h(BoothScoreStrip,{...base,model:{winProbability:{home:.999,away:.001}}}));
  assert.match(nearFinal,/HOME 99\.9%/);
  assert.doesNotMatch(renderToStaticMarkup(h(BoothScoreStrip,{...base,model:null})),/Win probability/);
});
