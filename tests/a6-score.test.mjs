import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tsImport } from 'tsx/esm/api';
import { LivePoller } from '../lib/poller.mjs';
import { adaptBoothBox, adaptBoothGame } from '../lib/booth-data.mjs';
import { adaptSummary } from '../lib/statpack.mjs';

const { ScorePanel, Spotlight } = await tsImport('../components/statpack.tsx', import.meta.url);
const { BoothConsole, BoothScoreStrip, BoothQuarterSplits, BoothTeamComparison, BoothSlot } = await tsImport('../components/booth-console.tsx', import.meta.url);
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
    // Overview's Head to head no longer repeats the score; the scorebug above it carries the scoreboard total.
    assert.match(overview.header, new RegExp('class="score-value">'+board+'<'));
    assert.doesNotMatch(overview.points, /scope="row">Points</);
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

test('the current score and clock show at once, with Updating while the quarters do not add up', async () => {
  const {poll, latest} = harness();
  await poll(46, 46);
  await poll(49, 49, {boardCells:[20, 20, 6], boardStatus:status(3,'6:30')});
  assertScore(latest(), 49, 6);
  assert.equal(latest().score.status.clock, '6:30');
  assert.equal(latest().score.fetchedAt, 60000);
  assert.match(render(latest()).header, /Updating/);
});

test('after two more inconsistent polls backfill the current quarter and keep Updating until reconciliation', async () => {
  const {poll, latest} = harness();
  await poll(46, 46);
  const mismatch = {boardCells:[20, 20, 6], boardStatus:status(3,'6:30')};
  await poll(49, 49, mismatch);
  await poll(49, 49, mismatch);
  assertScore(latest(), 49, 6);
  await poll(49, 49, mismatch);
  assertScore(latest(), 49, 9);
  assert.match(render(latest()).header, /Updating/);
  await poll(49, 49);
  assertScore(latest(), 49, 9);
  assert.doesNotMatch(render(latest()).header, /Updating/);
});

test('a first response that does not add up still shows its score', async () => {
  const {poll, latest} = harness();
  await poll(49, 49, {boardCells:[20, 20, 6]});
  assertScore(latest(), 49, 6);
  assert.match(render(latest()).header, /Updating/);
});

test('a response with no score keeps the last one: missing is not zero', async () => {
  const {poll, latest} = harness();
  await poll(46, 46);
  await poll('', '', {boardCells:[20, 20], summaryCells:[20, 20]});
  assert.deepEqual(latest().score.teams.map(team => team.pts), [42, 46]);
  assert.match(render(latest()).header, /Updating/);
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
  // Polling stops, apart from the one Final check 30 minutes later.
  assert.deepEqual(scheduled, [30000, 30000, 30 * 60 * 1000]);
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


test('Booth win probability uses whole percents, keeping near-certainty distinct from a confirmed final', async () => {
  const {poll, latest} = harness();
  await poll(46,46);
  const base={score:latest().score,state:latest(),now:30000,branding,refresh:()=>{},exit:()=>{}};
  const live=renderToStaticMarkup(h(BoothScoreStrip,{...base,model:{winProbability:{home:.641,away:.359}}}));
  assert.match(live,/AWAY 36% · HOME 64%/);
  const nearFinal=renderToStaticMarkup(h(BoothScoreStrip,{...base,model:{winProbability:{home:.999,away:.001}}}));
  assert.match(nearFinal,/AWAY &lt;1% · HOME &gt;99%/);
  const confirmed=renderToStaticMarkup(h(BoothScoreStrip,{...base,state:{...base.state,final:true},model:{winProbability:{home:.999,away:.001}}}));
  assert.match(confirmed,/AWAY 0% · HOME 100%/);
  assert.doesNotMatch(renderToStaticMarkup(h(BoothScoreStrip,{...base,model:null})),/Win probability/);
});


test('aged confirmed finals keep the strip, rail and panels free of lateness and scoring droughts', async () => {
  const {poll,latest}=harness();
  const finalStatus={...status(4,'0:00'),type:{state:'post',shortDetail:'Final',completed:true}};
  const boardCells=[20,20,3,3];
  await poll(46,46,{boardStatus:finalStatus,summaryStatus:finalStatus,boardCells,summaryCells:boardCells});
  const state=latest();
  assert.equal(state.final,true);
  const teams=state.score.teams;
  const model={teams,period:4,plays:[],insights:{teamMetrics:{},droughts:{'1':220}},winProbability:null};
  const props={state,score:state.score,model,box:{teams,players:[]},branding,now:state.scoreboard.fetchedAt+310000,
    events:[],eventId:'401918851',date:'2026-11-17',choose:()=>{},changeDate:()=>{},refresh:()=>{},exit:()=>{},navigation:null,
    renderSpotlight:updating=>updating?'Spotlight Updating':'Spotlight'};
  const html=renderToStaticMarkup(h(BoothConsole,props));
  assert.match(html,/aria-label="Game score".*?Final confirmed/);
  assert.doesNotMatch(html,/Updating|Feed delayed|aria-label="Scoring drought"/);
  const pending=renderToStaticMarkup(h(BoothConsole,{...props,state:{...state,final:false,scoresDiffer:true,boxUpdating:true}}));
  assert.match(pending,/Updating/);
  assert.doesNotMatch(pending,/Final confirmed|aria-label="Scoring drought"/);
  const secondary=renderToStaticMarkup(h(ScorePanel,{state,score:state.score,now:props.now,branding,teamContext:new Map(),booth:true}));
  assert.doesNotMatch(secondary,/Stale|Updating|Feed delayed/);
});

test('an unconfirmed final shows Updating even while both feeds are freshly fetched', async () => {
  const {poll,latest}=harness();
  const finalStatus={...status(4,'0:00'),type:{state:'post',shortDetail:'Final',completed:true}};
  await poll(46,49,{boardStatus:finalStatus,summaryStatus:finalStatus,boardCells:[20,20,3,3],summaryCells:[20,20,3,6]});
  const state=latest();
  const html=renderToStaticMarkup(h(BoothScoreStrip,{state,score:state.score,now:state.scoreboard.fetchedAt,branding,
    model:null,refresh:()=>{},exit:()=>{}}));
  assert.match(html,/Updating/);
  assert.doesNotMatch(html,/Final confirmed/);
});

test('Booth shows a team color swap note below the score strip only when supplied', () => {
  const props={state:null,score:null,now:0,branding,model:null,refresh:()=>{},exit:()=>{}};
  const message='Duke shown in its secondary color: the feed primaries are too close to tell apart.';
  const html=renderToStaticMarkup(h(BoothScoreStrip,{...props,colorNotice:message}));
  assert.match(html,/<\/section><p class="palette-note booth-color-note">Duke shown in its secondary color/);
  assert.doesNotMatch(renderToStaticMarkup(h(BoothScoreStrip,props)),/booth-color-note/);
});

test('the strip flags a score mismatch while the scoreboard catches up to a final summary', async () => {
  const {poll,latest}=harness();
  const finalStatus={...status(4,'0:00'),type:{state:'post',shortDetail:'Final',completed:true}};
  await poll(46,49,{summaryStatus:finalStatus,summaryCells:[20,20,3,6]});
  const state=latest();
  assert.equal(state.scoresDiffer,true);
  const html=renderToStaticMarkup(h(BoothScoreStrip,{state,score:state.score,now:state.scoreboard.fetchedAt,branding,
    model:null,refresh:()=>{},exit:()=>{}}));
  assert.match(html,/Updating/);
});

test('Booth foul watch follows the displayed quarter when the summary is a quarter behind', () => {
  const teams=[{team_id:'1',team:'AWAY',shortName:'Away',home_away:'away'},{team_id:'2',team:'HOME',shortName:'Home',home_away:'home'}]
    .map(team=>({...team,pts:20,lines:[20]}));
  const foul=(id,period)=>({id,period,clock:'5:00',team_id:'2',text:'Foul',isFoul:true});
  const q1=['1','2','3','4','5'].map(id=>foul(id,1));
  const props={
    box:null,state:{},now:0,branding,events:[],eventId,date:'2026-11-17',navigation:null,
    score:{teams,status:{period:2,label:'Q2',state:'in'},source:'scoreboard',fetchedAt:0},
    choose:()=>{},changeDate:()=>{},refresh:()=>{},exit:()=>{},renderSpotlight:()=>null,
  };
  const render=plays=>renderToStaticMarkup(h(BoothConsole,{...props,
    model:{teams,plays,period:1,winProbability:null,insights:{teamMetrics:{},droughts:{}}}}));
  assert.doesNotMatch(render(q1),/team fouls|booth-bonus/);
  const caughtUp=render([...q1,foul('6',2)]);
  assert.match(caughtUp,/1(<!-- -->)? team fouls/);
  assert.doesNotMatch(caughtUp,/booth-bonus/);
});

test('Booth puts Runs and droughts under the comparison slot so filled columns fit one screen', () => {
  const html=renderToStaticMarkup(h(BoothConsole,{
    model:null,box:null,score:null,state:{},now:0,branding,events:[],eventId,date:'2026-11-17',navigation:null,
    comparisonExtra:'comparison-marker',choose:()=>{},changeDate:()=>{},refresh:()=>{},exit:()=>{},renderSpotlight:()=>null,
  }));
  const order=['aria-label="Team comparison"','comparison-marker','aria-label="Runs and droughts"','aria-label="Quarter splits"']
    .map(text=>html.indexOf(text));
  assert.ok(order.every((at,i)=>at>=0&&(!i||at>order[i-1])),String(order));
});
