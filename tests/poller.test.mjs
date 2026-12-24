import test from 'node:test';import assert from 'node:assert/strict';
import { LivePoller } from '../lib/poller.mjs';
const teamIds=new Set(['a','b']);
const competitors=()=>[{team:{id:'a'},score:'2',linescores:[{value:2}]},{team:{id:'b'},score:'0',linescores:[{value:0}]}];
const event=id=>({id,competitions:[{status:{period:1,type:{state:'in'}},competitors:competitors()}],status:{type:{state:'in'}}});
const summary=id=>({header:{id,competitions:[{date:'2026-11-18T22:00Z',competitors:competitors(),status:{type:{state:'in'}}}]},plays:[]});
const result=data=>({data,fetchedAt:1000,route:'test'});
function build(fetcher){let state;const p=new LivePoller({teamIds,eventId:'401918851',date:'20261118',fetcher,onChange:s=>state=s,schedule:()=>0,cancel:()=>{},now:()=>1000});return {p,state:()=>state};}
test('partial failure retains summary and updates the healthy scoreboard independently',async()=>{
 let fail=false;const {p,state}=build(async(k)=>{if(k==='summary'&&fail)throw new Error('offline');return result(k==='summary'?summary('401918851'):{events:[event('401918851')]});});
 await p.refresh();const good=state().summary.data;fail=true;await p.refresh(true);
 assert.equal(state().summary.data,good);assert.equal(state().summary.errors,1);assert.equal(state().scoreboard.errors,0);assert.equal(state().summary.nextAt,61000);p.stop();
});
test('stopped poller ignores pending responses and avoids overlapping requests',async()=>{
 let resolve;const wait=new Promise(r=>resolve=r);let calls=0;const {p,state}=build(async(k)=>{calls++;await wait;return result(k==='summary'?summary('401918851'):{events:[]});});
 const pending=p.refresh();await p.refresh();assert.equal(calls,1);p.stop();resolve();await pending;assert.equal(state().summary.data,null);
});
test('final polling stops only when both feeds agree that selected game is complete',async()=>{
 let both=false;const {p,state}=build(async(k)=>{const j=summary('401918851');j.header.competitions[0].status.type={state:'post',completed:true};const e=event('401918851');e.competitions[0].competitors=j.header.competitions[0].competitors;e.status.type={state:both?'post':'in',completed:both};e.competitions[0].status.type=e.status.type;return result(k==='summary'?j:{events:[e]});});
 await p.refresh();assert.equal(state().final,false);both=true;await p.refresh(true);assert.equal(state().final,true);p.stop();
});
test('timer callbacks are invoked without a poller receiver, as browser APIs require',()=>{
 let called=false;const p=new LivePoller({teamIds,eventId:'',date:'20261118',onChange:()=>{},cancel:function(){assert.equal(this,undefined);called=true;}});p.stop();assert.equal(called,true);
});
test('a successful scoreboard is emitted before a pending summary finishes',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r);const {p,state}=build(async k=>{if(k==='summary')await pending;return result(k==='summary'?summary('401918851'):{events:[event('401918851')]});});
 const run=p.refresh();await new Promise(r=>setImmediate(r));assert.ok(state().scoreboard.data);assert.equal(state().summary.data,null);resolve();await run;p.stop();
});
test('a header-only regression cannot discard populated last-good boxes and plays',async()=>{
 let partial=false;const j=summary('401918851');j.boxscore={teams:[{team:{id:'a'}}],players:[{team:{id:'a'}}]};j.plays=[{id:'123',text:'Good'}];
 const {p,state}=build(async k=>result(k==='summary'?(partial?summary('401918851'):j):{events:[event('401918851')]}));await p.refresh();partial=true;await p.refresh(true);assert.equal(state().summary.data,j);assert.match(state().summary.error,/incomplete/i);assert.equal(state().delta.removed.length,0);p.stop();
});
test('disagreeing final scores continue polling for reconciliation',async()=>{
 const {p,state}=build(async k=>{const j=summary('401918851');j.header.competitions[0].status.type={state:'post',completed:true};const e=event('401918851');e.status.type={state:'post',completed:true};e.competitions[0].competitors[0].score='3';return result(k==='summary'?j:{events:[e]});});await p.refresh();assert.equal(state().final,false);p.stop();
});
