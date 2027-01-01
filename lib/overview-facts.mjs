// The run, lead and drought facts under Overview's lead tracker. A missing figure is left out, never written as 0.
import { trackerTiles } from './tracker-view.mjs';

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Fewer unanswered points than this is not called a run.
const RUN_NOW_MIN = 5;

export function overviewFacts(model, series, teams, status) {
  const {current, teamMetrics = {}, droughts = {}} = model?.insights ?? {};
  const sides = model?.teams ?? [];
  const each = (label, value, write) => {
    const parts = sides.map(team => [team, value(team)]).filter(([, v]) => v != null)
      .map(([team, v]) => `${team.shortName || team.team} ${write(v)}`);
    return parts.length ? `${label}: ${parts.join(', ')}` : null;
  };
  // `live` is false at halftime and between quarters, when nothing is happening "now".
  const running = status?.live ? sides.find(team => team.team_id === current?.teamId) : null;
  const opponent = running && sides.find(team => team !== running);
  // Without plays the team box still knows the lead changes.
  const changes = trackerTiles(series, teams).changes?.[0];
  return [
    running && current.points >= RUN_NOW_MIN && `${running.shortName || running.team} ${current.points}–0 run now`,
    opponent && droughts[opponent.team_id] > 0 && `${opponent.shortName || opponent.team} without a point for ${clock(droughts[opponent.team_id])}`,
    each('Largest lead', team => teamMetrics[team.team_id]?.largestLead ?? team.largest_lead, String),
    changes != null && `Lead changes: ${changes}`,
    each('Longest run', team => teamMetrics[team.team_id]?.longestRun, v => `${v}–0`),
    each('Longest drought', team => teamMetrics[team.team_id]?.longestDrought, clock),
  ].filter(Boolean);
}
