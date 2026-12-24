import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SessionLog } from '../lib/session-log.mjs';
import { LivePoller } from '../lib/poller.mjs';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json',import.meta.url)));
const teamIds=new Set(fixture.header.competitions[0].competitors.map(team=>String(team.team.id)));
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const create=(opts={})=>new SessionLog({now:()=>1000,id:()=> 'session-test',...opts});
const success=(data,extra={})=>({type:'request_success',at:1000,eventId:'401918851',date:'20261117',source:'summary',pollId:1,startedAt:900,durationMs:100,retrievedAt:990,nextAt:31000,route:'Browser → ESPN',httpStatus:200,payloadChanged:true,data,...extra});
test('exports separate source snapshots, original metrics, baseline plays and string IDs without credentials',()=>{
 const log=create();log.record(success(fixture,{token:'secret',headers:{Authorization:'secret'},url:'https://example/?token=secret'}));
 const x=log.export();assert.equal(x.schemaVersion,1);const r=x.entries[0];assert.equal(r.snapshot.teams.find(t=>t.team_id==='2579').poss_est,80.5);assert.equal(r.snapshot.players.length,22);
 assert.equal(r.plays.baseline,true);assert.equal(r.plays.baselineCount,484);assert.equal(r.plays.added.length,0);assert.equal(typeof r.plays.baselineRecords[0].id,'string');assert.equal(r.source,'summary');assert.equal(r.at,1000);assert.equal(r.retrievedAt,990);assert.equal(JSON.stringify(x).includes('secret'),false);
 const board={events:[{id:'401918851',status:{type:{state:'in'},period:2,displayClock:'1:01'},competitions:[{competitors:fixture.header.competitions[0].competitors}]}]};
 log.record({...success(board),source:'scoreboard'});const b=log.export().entries.at(-1);assert.equal(b.snapshot.status.clock,'1:01');assert.equal(b.snapshot.teams.length,2);assert.equal(b.snapshot.players,undefined);
});
test('compares play revisions across reload, preserves before/after and omits unchanged detail',()=>{
 const store=storage(),a=create({storage:store});a.record(success(fixture));const b=create({storage:store});
 const changed=structuredClone(fixture);changed.plays[0].text='Provider correction';changed.plays.splice(1,1);changed.plays.push({id:'100000000000000001',text:'New record'});
 b.record(success(changed,{at:2000}));const e=b.export().entries.at(-1);assert.equal(e.plays.baseline,false);assert.equal(e.plays.added.length,1);assert.equal(e.plays.changed.length,1);assert.equal(e.plays.changed[0].before.text,fixture.plays[0].text);assert.equal(e.plays.changed[0].after.text,'Provider correction');assert.equal(e.plays.removed.length,1);
 b.record(success(changed,{at:3000,payloadChanged:false}));const repeat=b.export().entries.at(-1);assert.equal(repeat.snapshot,undefined);assert.equal(repeat.plays.changed.length,0);assert.equal(repeat.plays.total,484);
 const x=b.export();x.entries[0].source='mutated';assert.equal(b.export().entries[0].source,'summary');assert.equal(b.info().startedAt,1000);
});
test('all logging remains usable when storage is unavailable or corrupt, with explicit retention limits',()=>{
 const broken={getItem(){throw Error('denied');},setItem(){throw Error('quota');}};
 const a=create({storage:broken,maxEntries:2,maxBytes:100000});for(let i=0;i<4;i++)a.record({type:'request_error',at:1000+i,source:'summary',message:'offline',status:429,retryAfterMs:90000,nextAt:91000});
 assert.equal(a.info().persistence,'memory');assert.equal(a.export().entries.length,2);assert.equal(a.export().retention.droppedEntries,2);assert.equal(a.export().entries[0].status,429);
 const s=storage();s.setItem('courtside-wbb-session-log-v1','invalid');const b=create({storage:s});b.record({type:'page_open'});assert.equal(b.export().entries.length,1);assert.match(b.info().notice,/restor/i);
 const c=create({maxEntries:100,maxBytes:400});for(let i=0;i<8;i++)c.record({type:'request_error',message:'x'.repeat(300)});assert.ok(c.info().droppedEntries>0);
});
test('poller audit captures retries and final confirmation, while logger exceptions do not break refresh',async()=>{
 let now=1000,fail=true;const events=[],j=fixture,e={id:'401918851',competitions:fixture.header.competitions,status:{type:{state:'post',completed:true}}};
 const p=new LivePoller({teamIds,eventId:'401918851',date:'20261117',now:()=>now,schedule:()=>0,cancel:()=>{},onChange:()=>{},onAudit:r=>events.push(r),fetcher:async k=>{if(k==='summary'&&fail){const err=Error('HTTP 429');err.status=429;err.retryAfter=90000;err.route='Browser → ESPN';throw err;}return {data:k==='summary'?j:{events:[e]},fetchedAt:now,route:'Browser → ESPN',httpStatus:200};}});
 await p.refresh();const error=events.find(e=>e.type==='request_error');assert.equal(error.nextAt,91000);assert.equal(error.status,429);assert.equal(error.route,'Browser → ESPN');
 fail=false;now=92000;await p.refresh();assert.ok(events.some(e=>e.type==='final_confirmed'));assert.equal(events.filter(e=>e.type==='request_start'&&e.source==='summary').length,2);p.stop();
 const other=new LivePoller({teamIds,eventId:'',date:'20261117',onChange:()=>{},onAudit:()=>{throw Error('storage failed');},schedule:()=>0,cancel:()=>{},fetcher:async()=>({data:{events:[]},fetchedAt:now})});await other.refresh();assert.equal(other.state.polls,1);other.stop();
});
test('switch/close records cancelled requests with the originating event and records pause/resume',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r),events=[];
 const p=new LivePoller({teamIds,eventId:'401918851',date:'20261117',onChange:()=>{},onAudit:r=>events.push(r),schedule:()=>0,cancel:()=>{},fetcher:async()=>{await pending;return {data:fixture};}});
 const run=p.refresh();p.pause(true);p.pause(false);p.stop();resolve();await run;
 const cancelled=events.filter(e=>e.type==='request_cancelled');assert.equal(cancelled.length,1);assert.ok(cancelled.every(e=>e.eventId==='401918851'));assert.ok(events.some(e=>e.type==='auto_paused'));assert.ok(events.some(e=>e.type==='auto_resumed'));assert.equal(events.filter(e=>e.type==='request_success').length,0);
});
test('browsing many games bounds saved checkpoints and explicitly re-baselines an evicted game',()=>{
 const store=storage(),log=create({storage:store});for(let i=0;i<24;i++)log.record(success(fixture,{eventId:String(401918851+i)}));
 const saved=JSON.parse(store.getItem('courtside-wbb-session-log-v1'));assert.ok(Object.keys(saved.checkpoints).length<=8);assert.ok(new TextEncoder().encode(JSON.stringify(saved)).length<=3_500_000);assert.ok(log.export().entries.length>1);
 log.record(success(fixture));const r=log.export().entries.at(-1);assert.equal(r.plays.baseline,true);assert.equal(r.plays.baselineReason,'checkpoint_not_retained');assert.ok(log.export().retention.evictedCheckpoints>0);
});
test('valid JSON containing malformed nested state starts a visible new recording instead of disabling audits',()=>{
 for(const mutate of [s=>s.checkpoints['401918851:summary'].plays={},s=>s.entries[0].at='bad',s=>s.droppedEntries=-1]) {
  const store=storage(),a=create({storage:store});a.record(success(fixture));const saved=JSON.parse(store.getItem('courtside-wbb-session-log-v1'));mutate(saved);store.setItem('courtside-wbb-session-log-v1',JSON.stringify(saved));
  const b=create({storage:store});assert.match(b.info().notice,/restor/i);b.record(success(fixture));assert.equal(b.export().entries.length,1);assert.equal(b.export().entries[0].snapshot.players.length,22);
 }
});
test('incomplete snapshots retain successful HTTP metadata while recording a validation error',async()=>{
 let incomplete=false;const events=[];const p=new LivePoller({teamIds,eventId:'401918851',date:'20261117',onChange:()=>{},onAudit:r=>events.push(r),now:()=>1000,schedule:()=>0,cancel:()=>{},fetcher:async kind=>({data:kind==='summary'?(incomplete?{header:fixture.header}:fixture):{events:[]},route:'Sites server → ESPN',httpStatus:200,fetchedAt:999})});
 await p.refresh();incomplete=true;await p.refresh(true);const e=events.find(e=>e.type==='request_error');assert.equal(e.route,'Sites server → ESPN');assert.equal(e.httpStatus,200);assert.equal(e.status,null);assert.equal(e.errorStage,'snapshot_validation');p.stop();
});

test('downloaded session logs include filtered game IDs', () => {
 const log=create();log.record({type:'slate_filtered',source:'scoreboard',hiddenGameIds:['401918851']});
 assert.deepEqual(log.export().entries[0].hiddenGameIds,['401918851']);
});
