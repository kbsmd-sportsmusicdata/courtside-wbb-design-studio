import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary } from '../lib/statpack.mjs';
import { teamContextById } from '../lib/team-context.mjs';
import { marginSeries } from '../lib/margin.mjs';
import { marginBreakdown } from '../lib/margin-parts.mjs';
import { EXPORT_SIZES, drawExport, exportDate, exportState } from '../lib/export-image.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const context = teamContextById(raw.header.competitions[0], raw);
const model = adaptSummary(raw);
const teams = model.teams.map(team => ({...team, school: context.get(team.team_id)?.school,
  conference: context.get(team.team_id)?.conference, score: team.ppg, color: team.home_away === 'home' ? '#4D70BD' : '#B94C59', logo: null}));
const series = marginSeries(model.plays, model.teams.map(team => ({...team, pts: team.ppg})), model.status);

// Records what is written where; width is estimated from the font size.
function canvas() {
  const texts = [], fills = [], state = {font: '10px x'};
  const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(state.font)[1]);
  const measure = text => ({width: String(text).length * size() * .55});
  const ctx = new Proxy({}, {
    get: (_, key) => {
      if (key === 'measureText') return measure;
      if (key === 'fillText') return (text, x, y) => {
        const width = measure(text).width, shift = state.textAlign === 'right' ? width : state.textAlign === 'center' ? width / 2 : 0;
        texts.push({text: String(text), left: x - shift, right: x - shift + width, y, size: size()});
      };
      if (key === 'fillRect') return (x, y, w, h) => fills.push({x, y, w, h});
      return key in state ? state[key] : () => {};
    },
    set: (_, key, value) => { state[key] = value; return true; },
  });
  return {ctx, texts, fills};
}

const spec = (kind, size) => ({kind, size, teams, state: 'Final', date: exportDate('2026-12-19T19:00Z'), handle: '@courtside_test',
  headline: 'South Dakota State led wire to wire; IUIN got within 1.', series, breakdown: marginBreakdown(teams)});

test('B3: the game state and date read as the handoff writes them', () => {
  assert.equal(exportState({state: 'in', period: 4, clock: '4:54'}), 'Q4 · 4:54');
  assert.equal(exportState({state: 'in', period: 5, clock: '1:00'}), 'OT1 · 1:00');
  assert.equal(exportState({state: 'post', period: 4}), 'Final');
  assert.equal(exportState({state: 'in', period: 3, clock: '4:00'}, {through: 3}), 'Through Q3');
  assert.equal(exportState({state: 'in', period: 2, clock: '0:00', name: 'STATUS_HALFTIME'}), 'Halftime');
  assert.equal(exportDate('2026-12-19T19:00Z'), 'Sat, Dec 19, 2026');
});

test('B3: every size of both visuals carries everything that must be on the image, inside its edges', () => {
  assert.deepEqual(EXPORT_SIZES.map(size => `${size.width}×${size.height}`), ['1920×1080', '1080×1920', '1080×1080', '1080×1350', '1920×300']);
  for (const kind of ['tracker', 'margin']) for (const size of EXPORT_SIZES) {
    const {ctx, texts, fills} = canvas();
    drawExport(ctx, spec(kind, size));
    const all = texts.map(item => item.text.toUpperCase()).join(' | ');
    const where = `${kind} ${size.width}×${size.height}`;
    for (const needed of ['IU INDIANAPOLIS', 'SOUTH DAKOTA STATE', 'IUIN', 'SDST', '60', '68', 'FINAL', 'SAT, DEC 19, 2026', 'SOURCE: ESPN · COURTSIDE / WBB', '@COURTSIDE_TEST'])
      assert.ok(all.includes(needed), `${where} lacks ${needed}`);
    assert.ok(texts.map(item => item.text).join(' ').toUpperCase().includes('GOT WITHIN 1.'), `${where} lacks the headline`);
    for (const item of texts) assert.ok(item.left >= -1 && item.right <= size.width + 1 && item.y - item.size * .8 >= -1 && item.y <= size.height + 1, `${where} spills: ${item.text}`);
    const background = fills.some(fill => fill.w === size.width && fill.h === size.height);
    assert.equal(background, size.key !== 'lower', `${where} background`);
  }
});

test('B3: the wide and tall images hold the boards\' content', () => {
  for (const size of EXPORT_SIZES.slice(0, 2)) {
    const tracker = canvas(), margin = canvas();
    drawExport(tracker.ctx, spec('tracker', size));
    drawExport(margin.ctx, spec('margin', size));
    const has = (drawn, text) => assert.ok(drawn.texts.some(item => item.text.includes(text)), `${size.key} lacks ${text}`);
    for (const text of ['+12 · largest lead (Q1 1:58)', 'Cut to 1 · Q3 5:46', 'IUIN 8–0', 'Final +8', 'SDST lead', 'never happened', 'SDST LARGEST LEAD', 'CLOSEST IUIN GOT', 'LEAD CHANGES', '4:31', 'SDST DROUGHT, Q2–Q3'])
      has(tracker, text);
    for (const text of ['POINTS TO IUIN', 'POINTS TO SDST', 'Shooting', 'Offensive rebounds', 'Extra possessions', 'Turnovers', 'Free throws', '+6', '+4', '+2', '−2',
      'SDST 1.03 vs IUIN 0.92 pts per shot', 'IUIN 14-22 vs SDST 7-11', 'Net: SDST +8', '6 + 4 + 2 − 2 − 2 = 8 · matches the final, 68–60']) has(margin, text);
  }
});
