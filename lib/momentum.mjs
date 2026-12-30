// The momentum headline (handoff D4): the first rule that fits, or none.
import { article } from './article.mjs';
import { periodEnd, periodName } from './game-flow.mjs';
import { marginStats } from './margin.mjs';

const WIRE_SHARE = .9, SWING = 10, SWING_SECONDS = 600;

// The school name the scoreboard shows; ESPN's short name abbreviates it ("S Dakota St").
export const schoolName = team => team.school || team.shortName;

/** The team that has led and never trailed, with the closest gap, or null. */
export function wireToWire(series, teams) {
  const stats = marginStats(series, teams);
  if (!stats) return null;
  const margins = series.points.map(point => point.home - point.away);
  const side = margins.at(-1) > 0 ? 1 : margins.at(-1) < 0 ? -1 : 0;
  if (!side || margins.some(margin => margin * side < 0)) return null;
  const home = teams.find(team => team.home_away === 'home'), away = teams.find(team => team.home_away === 'away');
  const [leader, other] = side > 0 ? [home, away] : [away, home];
  if (stats.share[leader.team_id] < WIRE_SHARE) return null;
  return {leader, other, share: stats.share[leader.team_id], closest: stats.closest?.margin ? stats.closest : null};
}

// The largest change in margin toward one team between two scores at most ten game minutes apart.
function biggestSwing(points) {
  let best = null;
  points.forEach((from, i) => {
    for (const to of points.slice(i + 1)) {
      if (to.t - from.t > SWING_SECONDS) break;
      const change = (to.home - to.away) - (from.home - from.away);
      if (!best || Math.abs(change) > best.size) best = {size: Math.abs(change), sign: Math.sign(change), from, to};
    }
  });
  return best;
}

export function momentum(series, teams, {final} = {}) {
  if (!series) return null;
  const home = teams.find(team => team.home_away === 'home'), away = teams.find(team => team.home_away === 'away');
  const wire = wireToWire(series, teams);
  if (wire) return `${schoolName(wire.leader)} ${final ? 'led' : 'has led'} wire to wire${
    wire.closest ? `; ${wire.other.team} got within ${wire.closest.margin}` : ''}.`;

  const {points, through} = series;
  const last = points.at(-1), lead = last.home - last.away;
  const swing = biggestSwing(points);
  if (swing?.size >= SWING) {
    const isHome = swing.sign > 0, team = isHome ? home : away;
    const behind = swing.sign * (swing.from.away - swing.from.home);
    const tiedOrLed = points.some(point => point.t >= swing.from.t && point !== swing.from && swing.sign * (point.home - point.away) >= 0);
    if (behind >= SWING && tiedOrLed) {
      const deficit = `${article(behind)} ${behind}-point deficit`;
      // A comeback that still lost must not read like a win (owner, Dec 30, 2026).
      if (final && swing.sign * lead < 0) {
        const winner = isHome ? away : home;
        return `${schoolName(winner)} won ${Math.max(last.home, last.away)}–${Math.min(last.home, last.away)}; ${schoolName(team)} had erased ${deficit}`;
      }
      return `${schoolName(team)} erased ${deficit}`;
    }
    // The handoff asks only that the team leads; the owner asked for 10 or more (Dec 24, 2026).
    if (swing.sign * lead >= SWING) {
      const side = isHome ? 'home' : 'away', opposite = isHome ? 'away' : 'home';
      const scored = swing.to[side] - swing.from[side], allowed = swing.to[opposite] - swing.from[opposite];
      return `${schoolName(team)} pulled away with ${article(scored)} ${scored}–${allowed} run`;
    }
  }

  let period = 0;
  while (period < series.periods && periodEnd(period + 1) <= through) period++;
  if (!period) return null;
  const at = seconds => points.filter(point => point.t <= seconds).at(-1);
  const start = period > 1 ? at(periodEnd(period - 1)) : points[0], end = at(periodEnd(period));
  const won = {home: end.home - start.home, away: end.away - start.away};
  if (won.home === won.away) return null;
  const side = won.home > won.away ? 'home' : 'away', opposite = side === 'home' ? 'away' : 'home';
  if ((side === 'home' ? lead : -lead) <= 0) return null;
  return `${schoolName(side === 'home' ? home : away)} won the ${periodName(period)} ${won[side]}–${won[opposite]} to lead by ${Math.abs(lead)}`;
}
