import type { TeamBranding } from '../team-branding';
import { teamStyle, type Team } from './card';

export type BarRow = {label: string; note?: string; values: (number | null)[]; text: string[]; max: number; faded?: boolean[]};

// Away bars grow left and home bars grow right from the labels in the middle.
export function MirroredBars({teams, branding, rows}: {teams: Team[]; branding: TeamBranding; rows: BarRow[]}) {
  const [away, home] = teams;
  const side = (row: BarRow, i: number) => {
    const value = row.values[i];
    return <div className={`cv-side ${i ? 'cv-home' : 'cv-away'}`} style={teamStyle(branding, teams[i].team_id)}>
      <span className="cv-value">{row.text[i]}</span>
      <span className="cv-track">{value !== null && row.max > 0 && <span className={`cv-bar${row.faded?.[i] ? ' cv-faded' : ''}`} style={{width: `${100 * value / row.max}%`}}/>}</span>
    </div>;
  };
  return <div className="cv-mirror">
    <div className="cv-mirror-row cv-mirror-head">
      <span className="cv-away-name" style={teamStyle(branding, away.team_id)}>{away.school}</span><span/>
      <span className="cv-home-name" style={teamStyle(branding, home.team_id)}>{home.school}</span>
    </div>
    {rows.map(row => <div className="cv-mirror-row" key={row.label} role="group"
      aria-label={`${row.label}: ${away.school} ${row.text[0]}, ${home.school} ${row.text[1]}`}>
      {side(row, 0)}
      <span className="cv-label">{row.label}{row.note && <small>{row.note}</small>}</span>
      {side(row, 1)}
    </div>)}
  </div>;
}
