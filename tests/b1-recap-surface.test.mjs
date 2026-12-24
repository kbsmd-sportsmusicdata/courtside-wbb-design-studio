import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';
import { readableText } from '../lib/team-colors.mjs';

const { PostGameRecap } = tsRequire('../components/post-game-recap.tsx', import.meta.url);
const model = adaptSummary(JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url))));
const branding = new Map(model.teams.map(team => [team.team_id, {accent: '#0033a0', color: '#0033a0', logo: null, ink: '#fff'}]));

test('on a dark panel the recap tracker uses labels readable on dark', () => {
  const html = renderToStaticMarkup(h(PostGameRecap, {recaps: periodRecaps(model, true), branding, context: new Map(), surface: 'dark',
    overview() {}, allPlays() {}, select() {}}));
  assert.ok(html.includes(`fill:${readableText('#0033a0', 'dark')}`));
  assert.ok(!html.includes(`fill:${readableText('#0033a0', 'light')}`));
});
