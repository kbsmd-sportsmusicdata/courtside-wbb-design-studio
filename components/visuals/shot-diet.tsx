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
    const zones = ZONES.map(([, key]) => {
      const {made, att} = diet[key];
      // Shares are written as whole numbers; the bar uses the exact share.
      const share = total ? att / total : null;
      return {made, att, share, percent: wholePercent(share)};
    });
    return {team, total, zones};
  });
  if (rows.every(row => !row.total)) return null;
  return <Card title="Shot diet" updating={updating}>
    <div className="cv-diet-teams">
      {rows.map(({team, total}) => <div className="cv-diet-team" key={team.team_id}>
        <TeamMark team={team} brand={branding.get(team.team_id)} compact/><b>{team.school}</b>
        {team.fga !== null && team.fga !== total && <span className="cv-muted">From {total} of {team.fga} shots</span>}
      </div>)}
    </div>
    <p className="cv-note">Share of attempts · 0–100% · made–attempted</p>
    {ZONES.map(([label], index) => <div className="cv-diet-zone" key={label} role="group" aria-label={label}>
      <b>{label}</b>
      {rows.map(({team, zones}, side) => {
        const zone = zones[index];
        const opponent = rows[1 - side]?.zones[index];
        const shareLeads = zone.share !== null && opponent?.share != null && zone.share > opponent.share;
        const attemptsLead = zone.share !== null && opponent?.share != null && zone.att > opponent.att;
        return <div className="cv-diet-row" key={team.team_id} style={teamStyle(branding, team.team_id)}>
          <strong>{team.team || team.shortName || team.school}</strong>
          <div className="cv-track" aria-hidden="true">{zone.share !== null && zone.share > 0 &&
            <span className="cv-bar" style={{width: `${100 * zone.share}%`}}/>}</div>
          <span className="cv-diet-value">{zone.share === null ? '—' : <>
            {shareLeads ? <strong>{zone.percent}</strong> : zone.percent}{' · '}{zone.made}{'-'}{attemptsLead ? <strong>{zone.att}</strong> : zone.att}
          </>}</span>
        </div>;
      })}
    </div>)}
    <ShowNumbers head={['Team', ...ZONES.map(([label]) => label)]}
      rows={rows.map(({team, zones}) => [team.school, ...zones.map(zone => zone.share === null ? '—' : `${zone.percent} · ${zone.made}-${zone.att}`)])}/>
  </Card>;
}
