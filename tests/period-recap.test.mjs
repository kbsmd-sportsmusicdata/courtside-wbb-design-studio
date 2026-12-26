import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {adaptSummary} from '../lib/statpack.mjs';
import {periodRecap} from '../lib/period-recap.mjs';
import {rebuildRecapBox} from '../lib/recap-rebuild.mjs';
const model=adaptSummary(JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json',import.meta.url))));
test('a confirmed final uses current box totals and incorporates corrections',()=>{
 const result=periodRecap(model,true,null);assert.ok(result.final && result.box);assert.equal(result.last.length,5);assert.ok(result.stars.every(Boolean));
 const teams=model.teams.map(t=>({...t,ast:21}));assert.equal(periodRecap({...model,teams},true,result).teams[0].ast,21);
});
test('late opening and switching games cannot leak current stats into a completed period',()=>{
 const mid={...model,status:{period:3,state:'in',clock:'7:00',detail:'7:00 - 3rd'}};
 const r=periodRecap({...mid,teams:mid.teams.map(t=>({...t,ast:999}))},false,null);assert.equal(r.through,2);assert.equal(r.stats_source,'rebuilt');assert.notEqual(r.teams[0].ast,999);assert.ok(r.last.every(p=>p.period.number<=2));
 const teams=r.teams.map(t=>({...t,ast:5}));
 // The halftime box: each player's points by then, so they add up to the halftime score.
 const scored=rebuildRecapBox(teams,model.boxScorePlayers,mid.plays.filter(p=>p.period.number<=2),2).players;
 const atHalf=players=>players.map(p=>({...p,ppg:p.ppg==null?null:scored.find(s=>s.id===p.id)?.ppg??0}));
 const half={...mid,teams,players:atHalf(mid.players),boxScorePlayers:atHalf(mid.boxScorePlayers),status:{period:2,clock:'0:00',detail:'Halftime',state:'in'},plays:mid.plays.filter(p=>p.period.number<=2)};
 const saved=periodRecap(half,false,null);assert.ok(saved.box);
 assert.equal(periodRecap(mid,false,saved),saved);
 assert.equal(periodRecap({...mid,eventId:'different'},false,saved).stats_source,'rebuilt');
 assert.equal(periodRecap({...mid,status:{...mid.status,period:1}},false,null),null);
});

test('confirmed final recaps preserve team totals when quarter splits lag',()=>{
 const teams=model.teams.map((team,i)=>i?team:{...team,lines:[team.lines[0]-1,...team.lines.slice(1)]});
 const headerScore={teams:model.teams.map(team=>({...team,pts:team.ppg})).reverse()};
 const result=periodRecap({...model,teams},true,null,headerScore);
 assert.equal(result.final,true);
 assert.deepEqual(result.teams.map(team=>team.ppg),model.teams.map(team=>team.ppg));
 assert.deepEqual(result.teams[0].lines,model.teams[0].lines);
});

test('a header split that does not match the confirmed total is ignored',()=>{
 const teams=model.teams.map((team,i)=>i?team:{...team,lines:[team.lines[0]-1,...team.lines.slice(1)]});
 const headerScore={teams:teams.map(team=>({...team,pts:team.ppg,lines:team.lines.slice(0,-1)}))};
 const result=periodRecap({...model,teams},true,null,headerScore);
 assert.equal(result.teams[0].ppg,model.teams[0].ppg);
 assert.deepEqual(result.teams[0].lines,teams[0].lines);
});
