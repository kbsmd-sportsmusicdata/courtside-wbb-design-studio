import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { visualInput } from '../lib/visuals/input.mjs';
import { visualData } from '../lib/visuals/view.mjs';
import { matchupBranding } from '../lib/team-branding.mjs';

const { StartersBench } = tsRequire('../components/visuals/index.ts', import.meta.url);
const { visualColors } = tsRequire('../components/visuals/theme.ts', import.meta.url);
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../components/visuals/visuals.css');
const tokens = JSON.parse(read('../design/tokens.json'));

const contrast = (a, b) => {
  const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test('Booth bars are filled with the team color checked against the card', () => {
  const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
  const data = visualData(visualInput(adaptSummary(raw), raw), raw.plays);
  const branding = matchupBranding(raw.header.competitions[0], raw, 'dark').byTeam;
  const html = renderToStaticMarkup(h(StartersBench, {data, branding}));
  const marks = [...new Set([...html.matchAll(/--cv-mark:(#[0-9A-F]{6})/g)].map(match => match[1]))];
  assert.equal(marks.length, 2);
  for (const mark of marks) assert.ok(contrast(mark, tokens.color.booth.surface.value) >= 3, `${mark} is too faint`);
  assert.match(css, /\.booth \.cv-bar \{ --cv-fill: var\(--cv-mark/);
});

test('a faded bar is outlined so its length can be seen', () => {
  assert.match(css, /\.cv-bar\.cv-faded \{[^}]*box-shadow: inset 0 0 0 1px var\(--cv-mark/);
});

test('the Players spotlight shows Updating when the feed is late', () => {
  assert.match(read('../app/page.tsx'), /<PlayersPage [^>]*late=\{summaryLate\}/);
  assert.match(read('../components/players-page.tsx'), /const updating = boxUpdating \|\| late;[\s\S]*<Spotlight full [^>]*boxUpdating=\{updating\}/);
});

test('the radar sizes come from design tokens', () => {
  assert.equal(visualColors['--cv-radar-max'], tokens.layout['radar-max-width']);
  assert.equal(visualColors['--cv-radar-paired-max'], tokens.layout['radar-paired-max-width']);
  assert.match(css, /\.cv-radar \{[^}]*max-width: var\(--cv-radar-max\)/);
  assert.match(css, /\.cv-pair \.cv-radar \{ max-width: var\(--cv-radar-paired-max\)/);
});
