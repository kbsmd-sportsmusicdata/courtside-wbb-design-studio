import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {adaptSummary} from '../lib/statpack.mjs';
import {periodRecaps} from '../lib/period-recap.mjs';
import {rebuildRecapBox} from '../lib/recap-rebuild.mjs';

const model=adaptSummary(JSON.parse(fs.readFileSync(new URL('./fixtures/401915894-recap.json',import.meta.url))));
const late={...model,status:{state:'in',period:4,clock:'6:22',detail:'6:22 - 4th'}};
const event='401915894';
const key=n=>event+'_Q'+n;

test('opening in Q4 rebuilds all three completed quarters from ESPN plays',()=>{
 const snapshots=periodRecaps(late,false);
 assert.deepEqual(Object.keys(snapshots),[key(1),key(2),key(3)]);
 const expected=[
  [[9,19],[4,2],[2,6]],
  [[28,35],[7,9],[5,12]],
  [[42,49],[11,14],[7,13]],
 ];
 for(const [i,[pts,to,ast]] of expected.entries()){
  const q=snapshots[key(i+1)];
  assert.equal(q.stats_source,'rebuilt');
  assert.equal(q.minutesAsOf,'Q4 6:22');
  assert.deepEqual(q.teams.map(t=>t.ppg),pts);
  assert.deepEqual(q.teams.map(t=>t.to),to);
  assert.deepEqual(q.teams.map(t=>t.ast),ast);
  q.teams.forEach((t,side)=>{
   const players=q.players.filter(p=>p.team_id===t.team_id);
   assert.equal(players.reduce((total,p)=>total+p.ppg,0),pts[side]);
   assert.ok(Number.isFinite(t.poss_est));
   assert.ok(players.every(p=>p.usage===null));
  });
 }
 const q3=snapshots[key(3)];
 assert.deepEqual(q3.teams.map(t=>[t.fga,t.fta,t.oreb,t.dreb]),[[37,12,3,18],[46,5,10,22]]);
 assert.ok(q3.stars.every(p=>p.min===model.players.find(m=>p.id===m.id).min));
 assert.ok(q3.last.every(p=>p.period.number<=3));
});

test('a missing scoring play keeps exact quarter scores and omits the box',()=>{
 const missing=late.plays.find(p=>p.period.number===2&&p.scoringPlay);
 const snapshots=periodRecaps({...late,plays:late.plays.filter(p=>p.id!==missing.id)},false);
 assert.equal(snapshots[key(1)].stats_source,'rebuilt');
 for(const n of [2,3]){
  const snap=snapshots[key(n)];
  assert.equal(snap.stats_source,'score_only');
  assert.deepEqual(snap.players,[]);
  assert.deepEqual(snap.last,[]);
  assert.equal(snap.teams[0].to,undefined);
 }
 assert.deepEqual(snapshots[key(3)].teams.map(t=>t.ppg),[42,49]);
 assert.equal(periodRecaps(late,false,snapshots)[key(3)].stats_source,'rebuilt');
 assert.equal(periodRecaps(model,true,snapshots)[key(3)].stats_source,'rebuilt');
 assert.equal(periodRecaps({...late,plays:[]},false)[key(3)].stats_source,'score_only');
});

test('a live capture keeps its stats; Final refresh corrects historical line scores',()=>{
 const teams=late.teams.map(t=>({...t,ppg:t.lines[0]+t.lines[1],to:7,fgm:12,fga:25,poss_est:31}));
 const plays=late.plays.filter(p=>p.period.number<=2);
 // The halftime box: each player's points by then, so they add up to the halftime score.
 const box=rebuildRecapBox(teams.map(t=>({...t,lines:t.lines.slice(0,2)})),late.boxScorePlayers,plays,2);
 const scored=box.players;
 const atHalf=players=>players.map(p=>({...p,ppg:p.ppg==null?null:scored.find(s=>s.id===p.id)?.ppg??0}));
 const halftime={
  ...late, status:{state:'in',period:2,clock:'0:00',detail:'Halftime'}, plays,
  teams:teams.map((t,i)=>({...t,fgm:box.teams[i].fgm,tpm:box.teams[i].tpm,ftm:box.teams[i].ftm})),
  players:atHalf(late.players), boxScorePlayers:atHalf(late.boxScorePlayers),
 };
 const captured=periodRecaps(halftime,false);
 assert.equal(captured[key(2)].stats_source,'live');
 const lateSnapshots=periodRecaps(late,false,captured);
 assert.equal(lateSnapshots[key(2)],captured[key(2)]);
 const final={...model,teams:model.teams.map((t,i)=>i?t:{...t,lines:[10,...t.lines.slice(1)],ppg:t.ppg+1})};
 const corrected=periodRecaps(final,true,lateSnapshots);
 assert.equal(corrected[key(2)].teams[0].ppg,29);
 assert.equal(corrected[key(2)].teams[0].to,7);
 assert.equal(corrected[key(2)].teams[0].ppp,28/31);
 assert.equal(corrected[key(2)].scoreCorrected,true);
 assert.equal(corrected[event+'_FINAL'].final,true);
});

test('saved rebuilds are revalidated when scoring plays disappear and recover',()=>{
 const saved=periodRecaps(late,false);
 const missing=late.plays.find(p=>p.period.number===2&&p.scoringPlay);
 const revised={...late,plays:late.plays.filter(p=>p.id!==missing.id)};
 const corrected=periodRecaps(revised,false,saved);
 assert.equal(corrected[key(1)].stats_source,'rebuilt');
 // A saved quarter with stats is never traded for a score-only one.
 for(const n of [2,3]){
  assert.equal(corrected[key(n)].stats_source,'rebuilt');
  assert.deepEqual(corrected[key(n)].players,saved[key(n)].players);
 }
 assert.deepEqual(corrected[key(3)].teams.map(t=>t.ppg),[42,49]);
 assert.equal(periodRecaps(late,false,corrected)[key(3)].stats_source,'rebuilt');
});

test('saved rebuilds update when ESPN corrects a non-scoring play',()=>{
 const saved=periodRecaps(late,false);
 const turnover=late.plays.find(p=>p.period.number===2&&p.team?.id===late.teams[0].team_id&&/turnover/i.test(p.type?.text));
 assert.ok(turnover);
 const revised={...late,status:{...late.status,clock:'5:11'},plays:late.plays.filter(p=>p.id!==turnover.id)};
 const corrected=periodRecaps(revised,false,saved);
 assert.equal(corrected[key(3)].stats_source,'rebuilt');
 assert.equal(corrected[key(3)].teams[0].to,saved[key(3)].teams[0].to-1);
 assert.equal(corrected[key(3)].minutesAsOf,'Q4 5:11');
});

test('a final line-score correction keeps a saved rebuild and marks its score corrected',()=>{
 const saved=periodRecaps(late,false);
 const final={...model,teams:model.teams.map((t,i)=>i?t:{...t,lines:[10,...t.lines.slice(1)],ppg:t.ppg+1})};
 const corrected=periodRecaps(final,true,saved);
 assert.equal(corrected[key(3)].stats_source,'rebuilt');
 assert.equal(corrected[key(3)].scoreCorrected,true);
 assert.deepEqual(corrected[key(3)].teams.map(t=>t.ppg),[43,49]);
 assert.equal(corrected[key(3)].teams[0].fga,saved[key(3)].teams[0].fga);
 assert.equal(corrected[event+'_FINAL'].final,true);
});
