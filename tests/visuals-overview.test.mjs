import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';

const {OverviewVisuals} = tsRequire('../components/visuals/overview.tsx', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const render = (props = {}) => renderToStaticMarkup(h(OverviewVisuals, {model: adaptSummary(raw), summary: raw, branding, ...props}));
const text = html => html.replace(/<[^>]+>/g, '|');

test('Overview shows the shot diet and the Overall comparison', () => {
  const html = render();
  assert.match(html, /aria-label="Shot diet"/);
  assert.match(html, /aria-pressed="true">Overall</);
  assert.match(html, /<polygon/);
});

test('teams are called by their school, without the abbreviation or mascot', () => {
  const html = render();
  assert.match(text(html), /\|South Dakota State\|/);
  assert.match(html, />South Dakota State: Brooklyn Meyer</);
  assert.doesNotMatch(text(html), /\|SDST\||S Dakota St|Jackrabbits|Coyotes/);
});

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
  assert.match(page, /<OverviewVisuals key=\{selection\.id\} model=\{boxModel\} summary=\{state\?\.boxSummary\}/);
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
