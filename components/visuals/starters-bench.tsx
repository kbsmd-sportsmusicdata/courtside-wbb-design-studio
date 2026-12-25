import type { TeamBranding } from '../team-branding';
import { number, percent } from '../../lib/display.mjs';
import { Card, ShowNumbers, type Team } from './card';
import { MirroredBars } from './mirrored-bars';

type Line = Record<string, number | null>;
type Groups = Record<string, {starters: Line; bench: Line}>;
type Data = {teams: Team[]; starterCounts: Record<string, number>; groups: Groups};

const STATS = [['PTS','pts'],['REB','reb'],['AST','ast'],['STL','stl'],['BLK','blk'],['TOV','tov'],
  ['FG%','fg_pct'],['3P%','tp_pct'],['FT%','ft_pct']] as const;
const GROUPS = [['starters','Starters'],['bench','Bench']] as const;

// Fewer is better for these.
const LOWER_IS_BETTER = new Set<string>(['tov']);

// The weaker side of a row. A tie or a missing value fades neither.
const weaker = (key: string, [away, home]: (number | null)[]) => {
  if (away === null || home === null || away === home) return [false, false];
  const awayWeaker = LOWER_IS_BETTER.has(key) ? away > home : away < home;
  return [awayWeaker, !awayWeaker];
};

const isShare = (key: string) => key.endsWith('_pct');
const write = (key: string, value: number | null) =>
  isShare(key) ? percent(value === null ? null : value / 100) : number(value);

export function StartersBench({data, branding, updating}: {data: Data | null; branding: TeamBranding; updating?: boolean}) {
  if (!data) return null;
  const {teams, groups, starterCounts} = data;
  if (teams.some(team => starterCounts[team.team] !== 5))
    return <Card title="Starters vs bench" updating={updating}><p className="cv-empty">Starters aren&apos;t listed yet</p></Card>;
  // Each stat keeps one scale across all four of its bars; percentages always run to 100.
  const max = (key: string) => isShare(key) ? 100
    : Math.max(0, ...teams.flatMap(team => GROUPS.map(([group]) => groups[team.team][group][key] ?? 0)));
  return <Card title="Starters vs bench" updating={updating}>
    <div className="cv-pair">{GROUPS.map(([group, title]) => <div key={group}>
      <h3>{title}</h3>
      <MirroredBars teams={teams} branding={branding} rows={STATS.map(([label, key]) => {
        const values = teams.map(team => groups[team.team][group][key]);
        return {label, values, text: values.map(value => write(key, value)), max: max(key), faded: weaker(key, values)};
      })}/>
    </div>)}</div>
    <p className="cv-note">Solid bar = the better side. Compare bars within a row, not between rows.</p>
    <p className="cv-note">Team rebounds and team turnovers aren&apos;t credited to a player, so these can add up to less than the team total.</p>
    <ShowNumbers head={['Stat', ...teams.flatMap(team => GROUPS.map(([, title]) => `${team.school} ${title.toLowerCase()}`))]}
      rows={STATS.map(([label, key]) => [label,
        ...teams.flatMap(team => GROUPS.map(([group]) => write(key, groups[team.team][group][key])))])}/>
  </Card>;
}
