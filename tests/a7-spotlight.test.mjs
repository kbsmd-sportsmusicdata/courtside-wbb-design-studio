import test from 'node:test';
import assert from 'node:assert/strict';
import { gameScore, spotlightPlayers } from '../lib/player-spotlight.mjs';

const teams = [{team_id:'1', shortName:'IU Indianapolis'}, {team_id:'2',shortName:'South Dakota State'}];
const players = [
  {id:'2:1', team_id:'2', name:'Audrey Shindelar', ppg:17, min:24, game_score:14.9},
  {id:'1:2', team_id:'1', name:'Teammate', ppg:9, min:30, game_score:10},
  {id:'1:1', team_id:'1', name:'Hailey Smith', ppg:17, min:32, game_score:12.1},
  {id:'1:3', team_id:'1', name:'Reserve', ppg:9, min:8, game_score:13},
];

test('away and home groups sort by points then minutes, independently of the default tie-break', () => {
  const {groups, player} = spotlightPlayers(teams, players);
  assert.deepEqual(groups.map(g => [g.team.shortName, g.players.map(p => p.id)]),
    [['IU Indianapolis',['1:1','1:2','1:3']],['South Dakota State',['2:1']]]);
  assert.equal(player.name, 'Audrey Shindelar');
});

test('an explicit selection stays selected through reordering and a temporarily missing player', () => {
  const selected = '1:1';
  for (const updated of [players, [{...players[0],ppg:21},...players.slice(1)], players.filter(p=>p.id!==selected), players]) {
    const view=spotlightPlayers(teams,updated,selected);
    assert.equal(view.selectedId,selected);
    assert.equal(view.player?.id,updated.some(p=>p.id===selected)?selected:undefined);
  }
});

test('game score uses the locked formula and stays unavailable when an input is missing', () => {
  const box = {pts:17,fgm:6,fga:10,ftm:3,fta:4,oreb:1,dreb:2,stl:1,ast:2,blk:0,pf:2,tov:1};
  assert.ok(Math.abs(gameScore(box)-13.9)<1e-9);
  assert.equal(gameScore({...box,dreb:null}),null);
});
