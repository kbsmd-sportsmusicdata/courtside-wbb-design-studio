import test from 'node:test';
import assert from 'node:assert/strict';
import {runningScores} from '../lib/game-flow.mjs';

const teams=(away,home)=>[{lines:away},{lines:home}];
test('accumulates the reference quarters to the final and halftime scores',()=>{
  const path=runningScores(teams([15,15,23,18],[15,13,14,5]),{state:'post',period:4});
  assert.deepEqual(path.map(p=>[p.time,p.away,p.home]),[[0,0,0],[600,15,15],[1200,30,28],[1800,53,42],[2400,71,47]]);
});
test('places the active quarter at the current clock and keeps future quarters blank',()=>{
  const path=runningScores(teams([21,19,17,0],[12,17,29,0]),{state:'in',period:3,clock:'0:36'});
  assert.deepEqual(path.at(-1),{time:1764,away:57,home:58});
});
test('uses five-minute overtime and stops at a missing period',()=>{
  const scores=teams([10,10,10,10,5],[10,10,10,10,2]);
  assert.equal(runningScores(scores,{state:'in',period:5,clock:'2:00'}).at(-1).time,2580);
  assert.equal(runningScores(teams([10,null,10],[10,5,8]),{state:'post',period:3}).length,2);
  assert.deepEqual(runningScores(scores,{state:'pre',period:0}),[]);
});
