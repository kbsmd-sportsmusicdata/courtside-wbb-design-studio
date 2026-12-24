import test from 'node:test';
import assert from 'node:assert/strict';
import { boothEdge, boothFoulWatch, boothDroughts, boothFreshness, latestWinProbability, boothPeriodLabel } from '../lib/booth.mjs';
import { adaptBoothBox, adaptBoothGame, adaptBoothSlate } from '../lib/booth-data.mjs';
import { playInsights } from '../lib/statpack.mjs';

const teams = [{team_id:'1',home_away:'away',ppg:2},{team_id:'2',home_away:'home',ppg:1}];
const status = (period,clock) => ({state:'in',period,clock});
const play = (team,period,clock,type,points=0) => ({team:{id:team},period:{number:period},clock:{displayValue:clock},type:{text:type},scoringPlay:points>0,scoreValue:points});

test('edges start in Q2, skip possessions and missing values, and favor fewer turnovers', () => {
  assert.equal(boothEdge(1,'fg_pct',.5,.4),null);
  assert.equal(boothEdge(2,'poss',70,60),null);
  assert.equal(boothEdge(2,'fg_pct',null,.4),null);
  assert.equal(boothEdge(2,'fg_pct',.4,.4),'even');
  assert.equal(boothEdge(2,'fg_pct',.5,.4),'away');
  assert.equal(boothEdge(2,'tov',4,8),'away');
  assert.equal(boothEdge(2,'tov_rate',.2,.1),'home');
  assert.equal(boothPeriodLabel(5),'OT');
  assert.equal(boothPeriodLabel(6),'2OT');
});

test('foul watch resets each quarter, carries Q4 through overtime, and hides bonus without plays', () => {
  const players = [{id:'a',team_id:'1',fouls:3},{id:'b',team_id:'2',fouls:2}];
  const fouls = [play('2',3,'9:00','PersonalFoul'), ...Array.from({length:4},()=>play('2',4,'5:00','PersonalFoul')),play('2',5,'4:00','Shooting Foul')];
  const q4=boothFoulWatch(teams,players,adaptBoothGame({teams,plays:fouls,insights:{},status:{period:4}}).plays,4);
  assert.deepEqual(q4.map(row=>[row.teamFouls,row.bonus]),[[0,false],[4,false]]);
  const overtime=boothFoulWatch(teams,players,adaptBoothGame({teams,plays:fouls,insights:{},status:{period:5}}).plays,5);
  assert.deepEqual(overtime.map(row=>[row.teamFouls,row.bonus]),[[0,true],[5,false]]);
  assert.deepEqual(overtime[0].players,[players[0]]);
  assert.deepEqual(boothFoulWatch(teams,players,[],5)[0],{teamId:'1',players:[players[0]],teamFouls:null,bonus:null});
});

test('droughts appear at three minutes and a made free throw resets the clock', () => {
  const shots=[play('1',1,'8:00','Layup',2),play('2',1,'5:30','Free Throw',1)];
  const at=clock=>boothDroughts(teams,playInsights(shots,[],{teams,status:status(1,clock)}).droughts);
  assert.deepEqual(at('5:01'),[]);
  assert.deepEqual(at('5:00'),[{teamId:'1',seconds:180}]);
  assert.deepEqual(boothDroughts(teams,{}),[]);
});

test('freshness distinguishes missing, current, late and delayed feeds', () => {
  assert.equal(boothFreshness(0,100000),'missing');
  assert.equal(boothFreshness(1000,76000),'current');
  assert.equal(boothFreshness(1000,76001),'late');
  assert.equal(boothFreshness(1000,301001),'delayed');
});

test('win probability uses the latest valid ESPN sample and preserves a real zero', () => {
  assert.equal(latestWinProbability(undefined),null);
  assert.deepEqual(latestWinProbability([{homeWinPercentage:.524}]),{home:.524,away:.476});
  assert.equal(latestWinProbability([{homeWinPercentage:.999}]).home,.999);
  assert.deepEqual(latestWinProbability([{homeWinPercentage:.4},{homeWinPercentage:1},{homeWinPercentage:null}]),{home:1,away:0});
});


test('Booth box, play and slate adapters expose normalized names', () => {
  const box=adaptBoothBox({
    teams:[{team_id:'1',team:'IUI',shortName:'IU Indianapolis',tov_pct:.24,orb_pct:0,to:4,poss_est:56.4}],
    players:[{id:'player',team_id:'1',name:'Player',pf:3}],
  });
  assert.deepEqual([box.teams[0].tov_rate,box.teams[0].oreb_pct,box.teams[0].tov,box.teams[0].poss],[.24,0,4,56.4]);
  assert.ok(!('tov_pct' in box.teams[0])&&!('poss_est' in box.teams[0]));
  assert.equal(box.players[0].fouls,3);
  const plays=[{...play('1',2,'4:00','PersonalFoul'),id:'987',text:'Personal foul'}];
  const game=adaptBoothGame({teams,plays,insights:{},status:{period:2}});
  assert.deepEqual(game.plays,[{id:'987',team_id:'1',period:2,clock:'4:00',text:'Personal foul',isFoul:true}]);
  const [item]=adaptBoothSlate([{id:42,status:{type:{state:'in'}},shortName:'TEST',competitions:[{competitors:[
    {team:{id:'1'},homeAway:'away',curatedRank:{current:8}}, {team:{id:'2'},homeAway:'home'},
  ]}]}]);
  assert.equal(item.id,'42');
  assert.equal(item.label,'TEST');
  assert.equal(item.state,'in');
  assert.equal(item.ranked,true);
  assert.ok(!('competitions' in item));
});

test('foul watch hides team fouls and the bonus until there are plays for the displayed period', () => {
  const fouls = period => Array.from({length:5},()=>play('2',period,'5:00','PersonalFoul'));
  const counts = (plays, period) => boothFoulWatch(teams,[],adaptBoothGame({teams,plays,insights:{},status:{period}}).plays,period)
    .map(row=>[row.teamFouls,row.bonus]);
  const hidden = [[null,null],[null,null]];
  assert.deepEqual(counts(fouls(1),2),hidden);
  assert.deepEqual(counts([...fouls(1),play('1',2,'9:40','Jump Shot')],2),[[0,false],[0,false]]);
  assert.deepEqual(counts(fouls(4),5),hidden);
  assert.deepEqual(counts([...fouls(4),play('1',5,'4:40','Jump Shot')],5),[[0,true],[5,false]]);
});
