import type { CSSProperties, ReactNode } from 'react';
import type { TeamBranding } from '../team-branding';
import { visualColors } from './theme';
import { NEUTRAL_TEAM_ACCENT } from '../../lib/team-branding.mjs';

export type Team = {team_id: string; team: string; shortName: string; school: string; home_away: string; fga: number | null};

export function teamStyle(branding: TeamBranding, teamId: string): CSSProperties {
  const brand = branding.get(teamId);
  return {
    '--cv-fill': brand?.color ?? NEUTRAL_TEAM_ACCENT,
    '--cv-accent': brand?.accent ?? NEUTRAL_TEAM_ACCENT,
    // At least 3:1 against the card: white in light mode, the panel in Booth.
    '--cv-mark': brand?.mark ?? NEUTRAL_TEAM_ACCENT,
  } as CSSProperties;
}

export function Card({title, updating, children}: {title: string; updating?: boolean; children: ReactNode}) {
  return <section className="cv-card" style={visualColors} aria-label={title}>
    <div className="cv-head"><h2>{title}</h2>{updating && <span className="cv-updating" role="status">Updating</span>}</div>
    {children}
  </section>;
}

export function ShowNumbers({head, rows, open}: {head: string[]; rows: string[][]; open?: boolean}) {
  return <details className="cv-numbers" open={open}>
    <summary>Show numbers</summary>
    <div className="cv-scroll"><table>
      <thead><tr>{head.map(cell => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
      <tbody>{rows.map(([label, ...cells], row) => <tr key={row}><th scope="row">{label}</th>
        {cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
    </table></div>
  </details>;
}
