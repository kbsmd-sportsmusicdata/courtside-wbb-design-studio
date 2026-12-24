// Builds the preview's test states on the server. Each missing state only takes data away
// from a finished game; nothing is made up.
import iuin from '../../tests/fixtures/visuals/401915894.json';
import fgcu from '../../tests/fixtures/401918851.json';
import { periodRecaps } from '../../lib/period-recap.mjs';
import { adaptSummary } from '../../lib/statpack.mjs';
import { matchupBranding } from '../../lib/team-branding.mjs';
import { visualInput } from '../../lib/visuals/input.mjs';
import { visualData } from '../../lib/visuals/view.mjs';

/** @type {[string, string, any][]} */
const GAMES = [['401915894', 'IUIN at SDST', iuin], ['401918851', 'FGCU at SC', fgcu]];

const build = (raw, plays = raw.plays) => visualData(visualInput(adaptSummary(raw), raw), plays);

/** @returns {{label: string, data: any, updating: boolean}[]} */
function states(id, raw) {
  const full = build(raw);
  const noStarter = structuredClone(raw);
  noStarter.boxscore.players[0].statistics[0].athletes.find(row => row.starter).starter = false;
  const noTeamCounts = structuredClone(raw);
  for (const team of noTeamCounts.boxscore.teams)
    team.statistics = team.statistics.filter(stat => !['fastBreakPoints', 'turnoverPoints'].includes(stat.name));
  const noAttempts = structuredClone(full);
  noAttempts.groups[full.teams[0].team].bench.ft_pct = null;
  const shots = raw.plays.filter(play => play.shootingPlay && play.pointsAttempted > 1);
  const recaps = periodRecaps(adaptSummary(raw), true);
  const snapshot = recaps[`${id}_Q3`];
  const noPhoto = structuredClone(raw);
  for (const group of noPhoto.boxscore.players) for (const row of group.statistics[0].athletes) delete row.athlete.headshot;
  const substitution = raw.plays.find(play => play.type?.text === 'Substitution');
  /** @type {[string, any, boolean?][]} */
  const list = [
    ['Final', full],
    ['Updating', full, true],
    ['Starters not listed', build(noStarter)],
    ['No bench free throws', noAttempts],
    ['No fast break or turnover points', build(noTeamCounts)],
    ['Two shots missing from plays', build(raw, raw.plays.filter(play => !shots.slice(0, 2).includes(play)))],
    ['No plays', build(raw, [])],
    ['No photos', build(noPhoto)],
    ['One substitution missing', build(raw, raw.plays.filter(play => play !== substitution))],
    ['Q1 snapshot (before Q2)', visualData(visualInput(recaps[`${id}_Q1`], raw), raw.plays, 1)],
    ['Nobody over the usage minimum', {...full, usage: {points: [], belowMinimum: full.usage.points.length + full.usage.belowMinimum, minimumMinutes: full.usage.minimumMinutes}}],
    ['Rebuilt Q3 snapshot', visualData(visualInput(snapshot, raw), raw.plays, 3)],
    ['Score-only snapshot (all hide)', null],
  ];
  return list.map(([label, data, updating = false]) => ({label, data, updating}));
}

const teamColors = (raw, surface) => [...matchupBranding(raw.header.competitions[0], raw, surface).byTeam];

export function previewGames() {
  return GAMES.map(([id, label, raw]) => ({
    id, label, states: states(id, raw),
    branding: {light: teamColors(raw, 'light'), dark: teamColors(raw, 'dark')},
  }));
}
