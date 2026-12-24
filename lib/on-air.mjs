// Up to three on-air lines built from rules (handoff A4). A rule that doesn't fire adds nothing.
import { article } from './article.mjs';
import { periodName } from './game-flow.mjs';
import { marginStats } from './margin.mjs';
import { schoolName, wireToWire } from './momentum.mjs';
import { usageMapEligibility } from './usage-map.mjs';
import { number } from './display.mjs';

const RUN = 8, DROUGHT_SECONDS = 180;
const when = at => `${periodName(at.period)} ${at.clock}`;
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function marginStory(series, teams, final) {
  const stats = marginStats(series, teams);
  if (!stats?.largest) return null;
  const wire = wireToWire(series, teams);
  if (wire) return `${schoolName(wire.leader)} ${final ? 'led' : 'has led'} for ${number(Math.round(wire.share * 100))}% of the game${
    wire.closest ? `; ${wire.other.team} got within ${wire.closest.margin} at ${when(wire.closest)}` : ''}.`;
  const leader = teams.find(team => team.team_id === stats.largest.team_id);
  return `${schoolName(leader)} led by as many as ${stats.largest.margin}, at ${when(stats.largest)}.`;
}

// A run still open, otherwise the longest drought of three minutes or more. Live games only.
function runOrDrought(series, teams, status) {
  // While the plays lag the header, who scored last isn't known.
  if (!series || series.behind.length || status.state !== 'in') return null;
  const plays = series.points.filter(point => point.team_id);
  const last = plays.at(-1);
  if (!last) return null;
  const side = teams.find(team => team.team_id === last.team_id).home_away;
  const otherSide = side === 'home' ? 'away' : 'home';
  const before = [...series.points].reverse().find(point => point[otherSide] < last[otherSide]);
  // Points since the other side last scored.
  const opening = series.points.find(point => point[otherSide] === last[otherSide]);
  const run = last[side] - opening[side];
  if ((before || last[otherSide] === 0) && run >= RUN)
    return `${teams.find(team => team.team_id === last.team_id).team} is on ${article(run)} ${run}–0 run.`;

  const droughts = teams.map(team => ({team, seconds: series.through - (plays.filter(point => point.team_id === team.team_id).at(-1)?.t ?? 0)}))
    .filter(entry => entry.seconds >= DROUGHT_SECONDS).sort((a, b) => b.seconds - a.seconds);
  return droughts.length ? `${droughts[0].team.team} has gone ${clock(droughts[0].seconds)} without scoring.` : null;
}

function topScorer(players, status) {
  const top = players.filter(player => player.name && player.ppg > 0)
    .sort((a, b) => b.ppg - a.ppg || (b.game_score ?? -Infinity) - (a.game_score ?? -Infinity))[0];
  if (!top) return null;
  const qualifies = usageMapEligibility([top], status).eligible.length === 1 && Number.isFinite(top.ts_pct);
  return `${top.name} · ${number(top.ppg)} PTS${qualifies ? ` on ${number(top.ts_pct * 100)} TS%` : ''}`;
}

/** @returns {{key: string, label: string, text: string}[]} */
export function onAirLines({series, teams, players, status}) {
  return [
    ['margin', 'Margin', marginStory(series, teams, status.state === 'post')],
    ['run', 'Right now', runOrDrought(series, teams, status)],
    ['scorer', 'Top scorer', topScorer(players, status)],
  ].flatMap(([key, label, text]) => text ? [{key: String(key), label: String(label), text}] : []);
}
