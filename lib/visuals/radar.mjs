import { number, percent } from '../display.mjs';
import { signed } from './format.mjs';

// The drawing is 100 wide, with room around the shape for the axis names. `margin` is half a name's height.
export const RADAR = {width: 100, cx: 50, cy: 48, radius: 33, label: 43, margin: 6};

const round = value => Math.round(value * 100) / 100 || 0;

/** Where `score` (0 to 100) sits on axis `index` of `count`, clockwise from the top. */
export function radarPoint(index, count, score, radius = RADAR.radius) {
  const angle = 2 * Math.PI * index / count, distance = radius * score / 100;
  return {x: round(RADAR.cx + distance * Math.sin(angle)), y: round(RADAR.cy - distance * Math.cos(angle))};
}

/** The top and height of a chart with this many axes, so it has no empty band above or below the names. */
export function radarFrame(axes) {
  const ys = Array.from({length: axes}, (_, i) => radarPoint(i, axes, 100, RADAR.label).y);
  const top = round(Math.min(...ys) - RADAR.margin);
  return {top, height: round(Math.max(...ys) + RADAR.margin - top)};
}

const count = (value, one, many = `${one}s`) => Number.isFinite(value) ? `${number(value)} ${value === 1 ? one : many}` : '—';
const made = (makes, attempts) => `${number(makes)} of ${number(attempts)} made`;

const PLAYMAKING = 'Assists per 40 minutes.';
const DEFENSE = 'Steals and blocks only, so it misses on-ball defense.';
const RIM = 'Makes on layups, dunks and tips, per 40 minutes.';
const CORNER = 'Makes from the corner beyond the arc, per 40 minutes.';
const ROLE = 'Usage: the share of possessions she finishes while on court.';

// Each axis: its name, the score it plots, and the stat behind that score.
const axis = (label, key, detail, help) => ({label, key, detail, help});

export const COMPARE_VIEWS = {
  style: {label: 'Style', ring: true, axes: [
    axis('Rim', 'rim_makes_40', p => made(p.counts.rimMade, p.counts.rimAtt), RIM),
    axis('Corner 3', 'corner3_makes_40', p => made(p.counts.cornerMade, p.counts.cornerAtt), CORNER),
    axis('Assists', 'ast_40', p => count(p.counts.ast, 'assist')),
    axis('Rebounds', 'reb_40', p => count(p.counts.reb, 'rebound')),
    axis('Low bad passes', 'bad_pass_tov_40', p => count(p.counts.badPass, 'bad-pass turnover')),
    axis('Low turnovers', 'tov_40', p => count(p.counts.tov, 'turnover')),
  ]},
  overall: {label: 'Overall', ring: false, axes: [
    axis('Scoring', 'pts_40', p => count(p.counts.pts, 'point')),
    axis('Efficiency', 'ts_pct', p => `TS% ${percent(p.ts)}`),
    axis('Playmaking', 'ast_40', p => count(p.counts.ast, 'assist'), PLAYMAKING),
    axis('Defense', 'stl_blk_40', p => `${count(p.counts.stl, 'steal')}, ${count(p.counts.blk, 'block')}`, DEFENSE),
    axis('Rebounds', 'reb_40', p => count(p.counts.reb, 'rebound')),
    axis('Game impact', 'game_score', p => `game score ${number(p.gameScore)}`),
  ]},
};

export const PLAYER_VIEWS = {
  all: {label: 'All-round', ring: false, circles: true, axes: [
    axis('TS%', 'ts_pct', p => percent(p.ts)),
    axis('Steals', 'stl_40', p => count(p.counts.stl, 'steal')),
    axis('Blocks', 'blk_40', p => count(p.counts.blk, 'block')),
    axis('Rebounds', 'reb_40', p => count(p.counts.reb, 'rebound')),
    axis('On/Off', 'on_off', p => signed(p.onOff)),
  ]},
  halves: {label: 'Halves', ring: false, axes: [
    axis('Scoring', 'pts_40', half => count(half.pts, 'point')),
    axis('Efficiency', 'ts_pct', half => `TS% ${percent(half.ts_pct)}`),
    axis('Playmaking', 'ast_40', half => count(half.ast, 'assist'), PLAYMAKING),
    axis('Role load', 'usg_pct', half => `${count(half.fga, 'shot')}, ${count(half.fta, 'free throw')}, ${count(half.tov, 'turnover')}`, ROLE),
    axis('Defense', 'stl_blk_40', half => `${count(half.stl, 'steal')}, ${count(half.blk, 'block')}`, DEFENSE),
  ]},
};

/** One value per axis: the score (null when missing) and the stat behind it. */
export const radarValues = (axes, scores, source) =>
  axes.map(({key, detail}) => ({score: scores?.[key] ?? null, detail: detail(source)}));

/** Turns a half on or off. One available half always stays on; a refused click changes nothing. */
export function toggleHalf(on, key, available) {
  const shown = available.filter(name => on[name]);
  if (!shown.length) shown.push(...available.slice(0, 1));
  if (shown.length === 1 && shown[0] === key) return on;
  return {...on, [key]: !shown.includes(key)};
}

// Dots closer than this, in drawing units, sit on top of each other.
const TOUCHING = 3;

/**
 * Every [series, axis] the tooltip for one dot covers: that stat for everyone, and any dot under it.
 * @param {{values: {score: number | null}[]}[]} series
 * @param {number} seriesIndex
 * @param {number} axisIndex
 * @returns {[number, number][]}
 */
export function tooltipEntries(series, seriesIndex, axisIndex) {
  const count = series[0].values.length;
  const at = radarPoint(axisIndex, count, series[seriesIndex].values[axisIndex].score);
  return series.flatMap(({values}, s) => values.flatMap(({score}, i) => {
    if (score === null) return [];
    const other = radarPoint(i, count, score);
    return i === axisIndex || Math.hypot(other.x - at.x, other.y - at.y) < TOUCHING ? [[s, i]] : [];
  }));
}
