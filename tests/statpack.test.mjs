import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary, reconcilePlays, gameStatus, playInsights } from '../lib/statpack.mjs';
import { endpoint, retryDelay, fetchJson, validatePayload } from '../lib/feed.mjs';
import { alignedGameDate } from '../lib/selection.mjs';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json',import.meta.url)));
const expected=JSON.parse(fs.readFileSync(new URL('./fixtures/reference-metrics.json',import.meta.url)));
test('direct event IDs align to Eastern game date even on an empty selected slate',()=>assert.equal(alignedGameDate('2026-11-18T00:00Z',[],'401918851','2026-12-01'),'2026-11-17'));

test('all original Python team and player values match the real SC–FGCU fixture',()=>{
 const result=adaptSummary(fixture);
 for(const kind of ['teams','players']) for(const row of expected[kind]) {
  const actual=result[kind].find(r=>kind==='teams'?r.team_id===row.team_id:r.id===row.id);
  for(const [key,value] of Object.entries(row)) assert.deepEqual(actual[key],value,`${kind} ${row.id??row.team_id} ${key}`);
 }
 assert.equal(result.plays.length,484); assert.equal(result.teams.find(t=>t.team_id==='2579').ppg,116);
});
test('final status falls back to line-score periods without inventing a clock',()=>{
 const s=gameStatus(fixture.header.competitions[0]);assert.equal(s.period,4);assert.equal(s.clock,'');assert.equal(s.state,'post');
});
test('bench points use a complete player box and distinguish zero from unavailable',()=>{
 const benchPoints=j=>adaptSummary(j).teams.map(team=>team.bench_points);
 assert.deepEqual(benchPoints(fixture),[19,46]);

 const j=structuredClone(fixture);
 const away=j.boxscore.players[0].statistics[0];
 const points=away.keys.indexOf('points');
 const reserves=away.athletes.filter(player=>!player.starter&&!player.didNotPlay);
 const awayScore=j.header.competitions[0].competitors.find(c=>c.homeAway==='away');
 awayScore.score='59';
 assert.deepEqual(benchPoints(j),[19,46]); // The game score can be ahead of the player box.

 for(const player of reserves) player.stats[points]='0';
 away.totals[points]='39';
 assert.deepEqual(benchPoints(j),[0,46]);
 reserves[0].stats[points]='';
 assert.deepEqual(benchPoints(j),[null,46]);
 reserves[0].stats[points]='2';
 assert.deepEqual(benchPoints(j),[null,46]);
 j.boxscore.players.shift();
 assert.deepEqual(benchPoints(j),[null,46]);
});
test('ID reconciliation detects duplicates, changed and removed records despite nonmonotonic sequence',()=>{
 const old=[{id:'100000000000000001',sequenceNumber:'90',text:'old'},{id:'100000000000000002',sequenceNumber:'1'}];
 const r=reconcilePlays(old,[{...old[0],text:'corrected'},{id:'100000000000000003'}, {id:'100000000000000003'}]);
 assert.deepEqual(r.added.map(x=>x.id),['100000000000000003']);assert.equal(r.changed.length,1);assert.equal(r.removed.length,1);assert.equal(r.plays.length,2);
 const repeat=reconcilePlays(r.plays,r.plays);assert.equal(repeat.added.length+repeat.changed.length+repeat.removed.length,0);
});
test('misses do not score; missing team is safe; corrected snapshots recompute watch tallies',()=>{
 const play={id:'1',period:{number:1},clock:{displayValue:'9:00'},scoreValue:3,scoringPlay:false,team:{id:'t'},participants:[{athlete:{id:'a'}}]};
 assert.equal(playInsights([play],['t']).tallies.a?.q1_points??0,0);
 const r=playInsights([{...play,scoringPlay:true}, {id:'2',text:'Start game'}],['t']);assert.equal(r.tallies.a.q1_points,3);assert.equal(r.current.points,3);
 assert.equal(playInsights([{...play,scoringPlay:true,scoreValue:2}],['t']).tallies.a.q1_points,2);
});
test('positional stats use keys, missing box values stay unavailable, zero attempts yield null',()=>{
 const j=structuredClone(fixture);const g=j.boxscore.players[0].statistics[0];g.keys.reverse();g.athletes.forEach(a=>a.stats?.reverse());
 assert.deepEqual(adaptSummary(j).players,adaptSummary(fixture).players);
 j.boxscore.teams[0].statistics=[];const t=adaptSummary(j).teams.find(t=>t.team_id===String(j.boxscore.teams[0].team.id));assert.equal(t.efg_pct,null);assert.equal(t.poss_est,null);
});
test('unused live roster rows with empty stats do not suppress usage for active players',()=>{
 const before=adaptSummary(fixture),j=structuredClone(fixture);j.boxscore.players[0].statistics[0].athletes.push({athlete:{id:'unused',displayName:'Unused roster row'},didNotPlay:false,stats:[]});
 const after=adaptSummary(j);for(const p of before.players)assert.equal(after.players.find(a=>a.id===p.id).usage,p.usage);
 assert.equal(after.players.find(a=>a.athlete_id==='unused').usage,null);
});
test('full slate endpoint and bounded exponential backoff preserve contract',()=>{
 assert.equal(endpoint('scoreboard','20261118'),'https://site.api.espn.com/apis/site/v2/sports/basketball/womens-college-basketball/scoreboard?dates=20261118&groups=50&limit=500');
 assert.deepEqual([1,2,3].map(n=>retryDelay(n)),[60000,120000,120000]);assert.equal(retryDelay(1,180000),180000);
 assert.throws(()=>endpoint('summary','bad'));assert.throws(()=>validatePayload({header:{id:'wrong'}},'summary','401918851'));
});
test('HTTP 429 preserves Retry-After and malformed JSON is rejected',async()=>{
 await assert.rejects(fetchJson('https://example.test',async()=>new Response('',{status:429,headers:{'retry-after':'90'}})),e=>e.status===429&&e.retryAfter===90000);
 await assert.rejects(fetchJson('https://example.test',async()=>new Response('not JSON')));
});
