import type { TeamBranding } from '../team-branding';
import { number } from '../../lib/display.mjs';
import { Card, ShowNumbers, type Team } from './card';
import { MirroredBars } from './mirrored-bars';

type Data = {teams: Team[]; types: Record<string, Record<string, number | null | undefined>>};

const TYPES = [['PITP','paint'],['SECOND CHANCE PTS','second_chance','counted from plays'],['FAST BREAK PTS','fast_break'],
  ['PTS OFF TOV','off_turnovers'],['BENCH PTS','bench']] as const;

export function PointsByType({data, branding, updating}: {data: Data | null; branding: TeamBranding; updating?: boolean}) {
  if (!data) return null;
  const {teams, types} = data;
  const read = (team: Team, key: string) => types[team.team]?.[key] ?? null;
  const max = Math.max(0, ...teams.flatMap(team => TYPES.map(([, key]) => read(team, key) ?? 0)));
  return <Card title="Points by type" updating={updating}>
    <MirroredBars teams={teams} branding={branding} rows={TYPES.map(([label, key, note]) => {
      const values = teams.map(team => read(team, key));
      return {label, note, values, text: values.map(number), max};
    })}/>
    <p className="cv-note">These overlap, so they don&apos;t add up to the final score.</p>
    <ShowNumbers head={['Points', ...teams.map(team => team.school)]}
      rows={TYPES.map(([label, key]) => [label, ...teams.map(team => number(read(team, key)))])}/>
  </Card>;
}
