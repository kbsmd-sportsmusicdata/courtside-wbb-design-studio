import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary } from '../lib/statpack.mjs';
import { teamContextById } from '../lib/team-context.mjs';
import { marginBreakdown, marginHeadline } from '../lib/margin-parts.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const context = teamContextById(raw.header.competitions[0], raw);
const teams = adaptSummary(raw).teams.map(team => ({...team, school: context.get(team.team_id)?.school}));
const byKey = result => Object.fromEntries(result.parts.map(part => [part.key, part]));

test('B2: event 401915894 splits into the handoff values and sums to 8', () => {
  const result = marginBreakdown(teams), parts = byKey(result);
  for (const [key, exact, shown] of [['shooting', 6.21, 6], ['oreb', 3.91, 4], ['possessions', 1.73, 2], ['turnovers', -1.95, -2], ['freeThrows', -1.9, -2]]) {
    assert.ok(Math.abs(parts[key].exact - exact) <= .01, `${key} ${parts[key].exact}`);
    assert.equal(parts[key].shown, shown, key);
  }
  assert.ok(Math.abs(result.parts.reduce((sum, part) => sum + part.exact, 0) - 8) < 1e-9);
  assert.equal(result.margin, 8);
  assert.equal(result.rounded, false);
  assert.deepEqual(result.parts.map(part => part.key), ['shooting', 'oreb', 'possessions', 'turnovers', 'freeThrows']);
  assert.deepEqual(result.parts.map(part => part.detail), [
    'SDST 1.03 vs IUIN 0.92 pts per shot', 'SDST 12 vs IUIN 8', 'SDST 69 vs IUIN 67 est. trips', 'IUIN 15 vs SDST 17', 'IUIN 14-22 vs SDST 7-11']);
});

test('B2: exact and shown parts sum to the margin for varied box scores', () => {
  let seed = 7, roundedSeen = 0;
  const next = (low, high) => { seed = (seed * 48271) % 2147483647; return low + seed % (high - low + 1); };
  for (let game = 0; game < 400; game++) {
    const box = side => {
      const fga = next(30, 80), fgm = next(10, Math.min(fga, 35)), tpm = next(0, Math.min(fgm, 12)), fta = next(0, 30), ftm = next(0, fta);
      return {team_id: side, team: side, home_away: side, fga, fgm, tpm, fta, ftm, oreb: next(0, 20), to: next(3, 28), ppg: 2 * fgm + tpm + ftm};
    };
    const pair = [box('away'), box('home')];
    const result = marginBreakdown(pair);
    assert.equal(result.margin, pair[1].ppg - pair[0].ppg);
    assert.ok(Math.abs(result.parts.reduce((sum, part) => sum + part.exact, 0) - result.margin) < 1e-9);
    assert.equal(result.parts.reduce((sum, part) => sum + part.shown, 0), result.margin);
    assert.ok(result.parts.every(part => Number.isInteger(part.shown)));
    roundedSeen += result.rounded;
  }
  assert.ok(roundedSeen > 0);
});

test('B2: a box that misses the score, or lacks a stat, gives no breakdown', () => {
  assert.equal(marginBreakdown([{...teams[0], ppg: teams[0].ppg + 2}, teams[1]]), null);
  assert.equal(marginBreakdown([{...teams[0], to: null}, teams[1]]), null);
  assert.equal(marginBreakdown(teams.slice(0, 1)), null);
});

test('B2: the headline names the biggest part behind the leader', () => {
  const result = marginBreakdown(teams);
  assert.equal(marginHeadline(result, {final: true}), "Shooting was the biggest part of South Dakota State's 8-point margin");
  assert.equal(marginHeadline(result, {final: false}), "Shooting was the biggest part of South Dakota State's 8-point lead");
  // The screens' box records carry no school name; it comes from the team lookup.
  const bare = marginBreakdown(teams.map(team => ({...team, school: undefined, shortName: 'S Dakota St'})));
  assert.equal(marginHeadline(bare, {final: true, teams}), "Shooting was the biggest part of South Dakota State's 8-point margin");
  const plural = {...result, parts: result.parts.filter(part => part.key !== 'shooting')};
  assert.equal(marginHeadline(plural, {final: true}), "Offensive rebounds were the biggest part of South Dakota State's 8-point margin");
  assert.equal(marginHeadline({...result, margin: 0}, {final: false}), 'Where each team found its points in a tie game');
});
