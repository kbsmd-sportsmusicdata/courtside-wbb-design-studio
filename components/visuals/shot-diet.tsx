import { TeamMark, type TeamBranding } from '../team-branding';
import { wholePercent } from '../../lib/display.mjs';
import { Card, ShowNumbers, teamStyle, type Team } from './card';

type Shots = {made: number; att: number};
type Data = {teams: Team[]; shotDiet: Record<string, {rim: Shots; mid: Shots; three: Shots}>};

const ZONES = [['Rim','rim'],['Midrange','mid'],['3PT','three']] as const;

export function ShotDiet({data, branding, updating}: {data: Data | null; branding: TeamBranding; updating?: boolean}) {
  if (!data) return null;
  const rows = data.teams.map(team => {
    const diet = data.shotDiet[team.team];
    const total = ZONES.reduce((sum, [, key]) => sum + diet[key].att, 0);
    const zones = ZONES.map(([label, key]) => {
      const {made, att} = diet[key];
      // Shares are written as whole numbers; the bar uses the exact share.
      return {label, share: total ? att / total : 0, text: total ? `${wholePercent(att / total)} · ${made}-${att}` : '—'};
    });
    return {team, total, zones};
  });
  if (rows.every(row => !row.total)) return null;
  return <Card title="Shot diet" updating={updating}>
    {rows.map(({team, total, zones}) => <div className="cv-diet" key={team.team_id} style={teamStyle(branding, team.team_id)}>
      <div className="cv-diet-team"><TeamMark team={team} brand={branding.get(team.team_id)} compact/><b>{team.school}</b>
        {team.fga !== null && team.fga !== total && <span className="cv-muted">From {total} of {team.fga} shots</span>}</div>
      <div className="cv-stack" aria-hidden="true">{zones.map((zone, i) => zone.share > 0 &&
        <span key={zone.label} className={`cv-zone-${i}`} style={{width: `${100 * zone.share}%`}}/>)}</div>
      <ul className="cv-key">{zones.map((zone, i) => <li key={zone.label}><i className={`cv-zone-${i}`}/>{`${zone.label} ${zone.text}`}</li>)}</ul>
    </div>)}
    <ShowNumbers head={['Team', ...ZONES.map(([label]) => label)]}
      rows={rows.map(({team, zones}) => [team.school, ...zones.map(zone => zone.text)])}/>
  </Card>;
}
