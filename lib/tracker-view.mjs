// The words and scale of the lead tracker, shared by the screen and the exported image.
import { periodEnd, periodName } from './game-flow.mjs';
import { marginStats } from './margin.mjs';
import { number } from './display.mjs';

const duration = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const when = at => `${periodName(at.period)} ${at.clock}`;

/** Tile values as [value, label]; a tile with nothing to say is left out.
 *  @returns {Partial<Record<"largest"|"closest"|"changes"|"drought", [string, string]>>} */
export function trackerTiles(series, teams) {
  const away = teams.find(team => team.home_away === 'away'), home = teams.find(team => team.home_away === 'home');
  const name = id => (id === home.team_id ? home : away).team;
  const stats = marginStats(series, teams);
  /** @type {ReturnType<typeof trackerTiles>} */
  const tiles = {};
  if (stats) {
    const {largest, closest, drought} = stats;
    if (largest) tiles.largest = [number(largest.margin), `${name(largest.team_id)} largest lead`];
    if (!stats.passed) tiles.closest = [closest ? number(closest.margin) : '—',
      `Closest ${largest ? (largest.team_id === home.team_id ? away : home).team : away.team} got`];
    tiles.changes = [number(stats.leadChanges), 'Lead changes'];
    if (drought) tiles.drought = [duration(drought.seconds), `${name(drought.team_id)} drought, ${periodName(drought.from.period)}${
      drought.to.period === drought.from.period ? '' : `–${periodName(drought.to.period)}`}`];
  } else {
    // Without plays, the team box still knows the largest lead and lead changes.
    const top = [away, home].filter(team => (team.largest_lead ?? 0) > 0).sort((a, b) => b.largest_lead - a.largest_lead)[0];
    if (top) tiles.largest = [number(top.largest_lead), `${top.team} largest lead`];
    const changes = home.lead_changes ?? away.lead_changes;
    if (typeof changes === 'number') tiles.changes = [number(changes), 'Lead changes'];
  }
  return tiles;
}

/** What a narrow plot says under the chart instead of inside it. `low` is the away team's best lead.
 * @returns {{above: string, below: string, runs: {team_id: string, period: string, label: string}[]}} */
export function trackerKey(stats, teams, low) {
  const away = teams.find(team => team.home_away === 'away'), home = teams.find(team => team.home_away === 'home');
  return {
    above: `${home.team} lead ↑`, below: `${away.team} lead ↓${low ? '' : ' (never happened)'}`,
    runs: stats.runs.map(run => ({team_id: run.team_id, period: `${periodName(run.from.period)}${run.to.period === run.from.period ? '' : `–${periodName(run.to.period)}`}`,
      label: `${(run.team_id === home.team_id ? home : away).team} ${run.points}–0`})),
  };
}

/** Scale and callouts for the chart. `room` is how tall the empty side is against the used one. */
export function trackerPlot(series, teams, {room = 1 / 3} = {}) {
  const stats = marginStats(series, teams);
  if (!stats) return null;
  const home = teams.find(team => team.home_away === 'home');
  const margins = series.points.map(point => point.home - point.away);
  const high = Math.max(0, ...margins), low = Math.max(0, ...margins.map(value => -value));
  const step = Math.max(high, low) > 24 ? 8 : 4;
  const top = Math.max(step, Math.ceil(Math.max(high, low * room) / step) * step);
  const bottom = Math.max(step, Math.ceil(Math.max(low, high * room) / step) * step);
  const grid = [];
  for (let value = -bottom; value <= top; value += step) grid.push(value);
  const marginAt = at => {
    const point = series.points.filter(entry => entry.t <= at.t).at(-1);
    return point.home - point.away;
  };
  const {largest, closest, end: last} = stats;
  const endMargin = Math.abs(last.margin);
  const finished = series.through >= periodEnd(series.periods) && last.clock === '0:00';
  return {
    stats, low, top, bottom, grid, end: Math.max(periodEnd(series.periods), series.through),
    endLabel: `${finished ? 'Final' : `${periodName(last.period)} · ${last.clock}`} ${endMargin ? `+${endMargin}` : 'Tied'}`,
    endMargin: last.margin,
    largest: largest && {t: largest.t, margin: largest.team_id === home.team_id ? largest.margin : -largest.margin,
      text: `+${largest.margin} · largest lead (${when(largest)})`, short: `+${largest.margin} (${when(largest)})`},
    closest: closest && {t: closest.t, margin: marginAt(closest),
      text: `${closest.margin ? `Cut to ${closest.margin}` : 'Tied'} · ${when(closest)}`},
  };
}
