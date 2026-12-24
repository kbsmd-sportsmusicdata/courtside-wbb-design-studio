import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { readGameState } from '../lib/game-state.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';
import { editedHeadline, exportState } from '../lib/export-image.mjs';
import { readableText, singleTeamColors } from '../lib/team-colors.mjs';

const { PostGameRecap } = tsRequire('../components/post-game-recap.tsx', import.meta.url);

test('a halftime feed reads "Halftime" through both adapters', () => {
  const status = {type: {state: 'in', name: 'STATUS_HALFTIME', shortDetail: 'Halftime'}, period: 2, displayClock: '0:00'};
  assert.equal(exportState(readGameState({status})), 'Halftime');
  const summary = adaptSummary({header: {id: '1', competitions: [{status, competitors: []}]}});
  assert.equal(exportState(summary.status), 'Halftime');
});

test('an edited headline is dropped when the suggestion or the period changes, not when the clock ticks', () => {
  const typed = editedHeadline.keep('Mine', {headline: 'Auto', state: 'Q2 · 4:00'});
  assert.equal(editedHeadline(typed, {headline: 'Auto', state: 'Q2 · 3:30'}), 'Mine');
  assert.equal(editedHeadline(typed, {headline: 'Auto', state: 'Q4 · 3:30'}), 'Auto');
  assert.equal(editedHeadline(typed, {headline: 'New', state: 'Q2 · 3:30'}), 'New');
  assert.equal(editedHeadline(null, {headline: 'Auto', state: 'Final'}), 'Auto');
});

test('on a dark panel the recap margin breakdown uses team text readable on dark', () => {
  const model = adaptSummary(JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url))));
  const branding = new Map(model.teams.map(team => [team.team_id, {accent: '#0033a0', color: '#0033a0', logo: null, ink: '#fff'}]));
  const html = renderToStaticMarkup(h(PostGameRecap, {recaps: periodRecaps(model, true), branding, context: new Map(), surface: 'dark',
    date: model.date, record() {}, overview() {}, allPlays() {}, select() {}}));
  const margin = html.slice(html.indexOf('margin-parts'));
  assert.ok(margin.includes(`color:${readableText(singleTeamColors('#0033a0', null, 'dark').color, 'dark')}`));
  assert.ok(!margin.includes(`color:${readableText('#0033a0', 'light')}`));
});
