// Splits a score margin into five parts that add up to it exactly (handoff B2).
import { number } from './display.mjs';

const K = .475; // the same free-throw factor as every possession count
const NEEDED = ['ppg', 'fgm', 'fga', 'tpm', 'ftm', 'fta', 'oreb', 'to'];
const perShot = team => (team.ppg - team.ftm) / team.fga;
const possessions = team => team.fga - team.oreb + team.to + K * team.fta;

const PARTS = [
  {key: 'shooting', label: 'Shooting', verb: 'was', unit: ' pts per shot', value: team => perShot(team).toFixed(2)},
  {key: 'oreb', label: 'Offensive rebounds', verb: 'were', unit: '', value: team => number(team.oreb)},
  {key: 'turnovers', label: 'Turnovers', verb: 'were', unit: '', value: team => number(team.to)},
  {key: 'freeThrows', label: 'Free throws', verb: 'were', unit: '', value: team => `${number(team.ftm)}-${number(team.fta)}`},
  {key: 'possessions', label: 'Extra possessions', verb: 'were', unit: ' est. trips', value: team => number(Math.round(possessions(team)))},
];

/**
 * @typedef {{key: string, label: string, verb: string, exact: number, shown: number, team_id: string, team: string, detail: string}} Part
 * @typedef {{team_id: string, team: string, shortName: string, school?: string, ppg: number}} Side
 * @typedef {{margin: number, rounded: boolean, pps: number, parts: Part[], leader: Side, trailer: Side, home: Side, away: Side}} Breakdown
 */

/** Null when a stat is missing or the box points don't match the score. Positive parts favor home.
 *  @returns {Breakdown | null} */
export function marginBreakdown(teams) {
  const home = teams.find(team => team.home_away === 'home'), away = teams.find(team => team.home_away === 'away');
  const complete = team => team && NEEDED.every(key => Number.isFinite(team[key])) && team.fga > 0 &&
    2 * team.fgm + team.tpm + team.ftm === team.ppg;
  if (!complete(home) || !complete(away)) return null;

  const fga = (home.fga + away.fga) / 2, pps = (perShot(home) + perShot(away)) / 2;
  const exact = {
    shooting: (perShot(home) - perShot(away)) * fga,
    oreb: (home.oreb - away.oreb) * pps,
    turnovers: -(home.to - away.to) * pps,
    freeThrows: home.ftm - away.ftm - K * (home.fta - away.fta) * pps,
    possessions: (possessions(home) - possessions(away)) * pps,
  };
  const margin = home.ppg - away.ppg;
  const parts = PARTS.map(part => ({key: part.key, label: part.label, verb: part.verb, exact: exact[part.key],
    shown: Math.round(exact[part.key]) || 0, team_id: '', team: '', detail: ''}));
  const gap = margin - parts.reduce((sum, part) => sum + part.shown, 0);
  if (gap) {
    const largest = parts.reduce((best, part) => Math.abs(part.exact) > Math.abs(best.exact) ? part : best);
    largest.shown += gap;
  }

  const leader = margin < 0 ? away : home, trailer = leader === home ? away : home;
  const toLeader = part => part.exact * (leader === home ? 1 : -1);
  for (const part of parts) {
    const {value, unit} = PARTS.find(entry => entry.key === part.key);
    const favored = part.exact >= 0 ? home : away, other = favored === home ? away : home;
    part.team_id = favored.team_id;
    part.team = favored.team;
    part.detail = `${favored.team} ${value(favored)} vs ${other.team} ${value(other)}${unit}`;
  }
  // The leader's side first, then the other side; largest first within each.
  parts.sort((a, b) => (toLeader(b) >= 0) - (toLeader(a) >= 0) || Math.abs(b.exact) - Math.abs(a.exact));
  return {margin, rounded: gap !== 0, pps, parts, leader, trailer, home, away};
}

/** @param {Breakdown} result @param {{final: boolean, teams?: {team_id: string, school?: string}[]}} options */
export function marginHeadline(result, {final, teams = []}) {
  if (!result.margin) return 'Where each team found its points in a tie game';
  const toLeader = part => part.exact * Math.sign(result.margin);
  const top = result.parts.reduce((best, part) => toLeader(part) > toLeader(best) ? part : best);
  const name = teams.find(team => team.team_id === result.leader.team_id)?.school || result.leader.school || result.leader.shortName;
  return `${top.label} ${top.verb} the biggest part of ${name}'s ${Math.abs(result.margin)}-point ${final ? 'margin' : 'lead'}`;
}

export const methodLine = result => 'Method: points = shots × points per shot + free throws. Shooting = gap in points per shot × average shots. ' +
  `Rebounds, turnovers, free-throw trips and extra possessions = the shots each one added or took away × average points per shot (${result.pps.toFixed(2)}). ` +
  (result.rounded ? 'Rounded to whole points; the largest part is adjusted so they add up.' : 'Shown as whole points.');
