import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {trackerKey} from '../lib/tracker-view.mjs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const teams = [{team_id: '1', team: 'DUKE', home_away: 'away'}, {team_id: '2', team: 'USC', home_away: 'home'}];
const runs = [{team_id: '2', points: 10, from: {period: 1}, to: {period: 2}}, {team_id: '1', points: 8, from: {period: 5}, to: {period: 5}}];

test('the key names the side above the line, the side below it, and each run with its period', () => {
  assert.deepEqual(trackerKey({runs}, teams, 4), {
    above: 'USC lead ↑', below: 'DUKE lead ↓',
    runs: [{team_id: '2', label: 'USC 10–0', period: 'Q1–Q2'}, {team_id: '1', label: 'DUKE 8–0', period: 'OT1'}],
  });
});

test('a team that never led is still said to have never led', () => {
  assert.equal(trackerKey({runs: []}, teams, 0).below, 'DUKE lead ↓ (never happened)');
});

test('a narrow plot keeps team and run labels out of the chart and lists them under it', () => {
  const source = read('../components/lead-tracker.tsx');
  assert.match(source, /!narrow && <text className="lead-strong"/);
  assert.match(source, /narrow && <ul className="lead-key"/);
});
