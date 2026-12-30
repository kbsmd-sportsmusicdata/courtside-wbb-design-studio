import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';
import {visualInput} from '../lib/visuals/input.mjs';
import {visualData} from '../lib/visuals/view.mjs';

const {OverviewShotDiet, PlayerHeader} = tsRequire('../components/visuals/index.ts', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const render = (props = {}) => renderToStaticMarkup(h(OverviewShotDiet, {model: adaptSummary(raw), summary: raw, branding, ...props}));

test('it says Updating when the box score is behind', () => {
  assert.doesNotMatch(render(), /Updating/);
  assert.match(render({updating: true}), /role="status">Updating</);
});

test('nothing is shown before tip-off or without a box score', () => {
  const model = adaptSummary(raw);
  assert.equal(render({model: {...model, status: {...model.status, state: 'pre'}}}), '');
  assert.equal(render({model: null, summary: undefined}), '');
});

test('the page places it on Overview, fed by the held box summary', () => {
  const page = read('../app/page.tsx');
  assert.match(page, /<OverviewShotDiet model=\{boxModel\} summary=\{state\?\.boxSummary\}/);
  assert.match(page, /import '\.\.\/components\/visuals\/visuals\.css';/);
});

test('visual colors come from the design tokens', () => {
  assert.doesNotMatch(read('../components/visuals/visuals.css'), /#[0-9a-f]{3,8}\b/i);
  const tokens = JSON.parse(read('../design/tokens.json'));
  const html = render();
  assert.ok(html.includes(`--cv-light-panel:${tokens.color.light.surface.value}`));
  assert.ok(html.includes(`--cv-booth-panel:${tokens.color.booth.surface.value}`));
});

test('game score and player order are the app\'s own', () => {
  assert.match(read('../lib/visuals/input.mjs'), /from '\.\.\/player-spotlight\.mjs'/);
  assert.match(read('../lib/visuals/view.mjs'), /spotlightPlayers\(/);
  assert.doesNotMatch(read('../lib/visuals/input.mjs'), /function gameScore/);
});

test('a play ESPN repeats is counted once', () => {
  const summary = structuredClone(raw);
  summary.plays.push(...structuredClone(raw.plays.filter(play => play.shootingPlay)));
  assert.doesNotMatch(render({model: adaptSummary(summary), summary}), /From \d+ of \d+ shots/);
});

test('the player header carries the design tokens too', () => {
  const data = visualData(visualInput(adaptSummary(raw), raw), raw.plays);
  const tokens = JSON.parse(read('../design/tokens.json'));
  const html = renderToStaticMarkup(h(PlayerHeader, {data, branding, playerId: ''}));
  assert.ok(html.includes(`--cv-light-panel:${tokens.color.light.surface.value}`));
});

test('the new spacing and sizes are design tokens', () => {
  const css = read('../components/visuals/visuals.css');
  const added = css.slice(css.indexOf('.cv-screen'));
  assert.doesNotMatch(added.replace(/\/\*[\s\S]*?\*\//g, ''), /\d+px/);
});

test('Overview shows the shot diet', () => {
  assert.match(render(), /aria-label="Shot diet"/);
});
