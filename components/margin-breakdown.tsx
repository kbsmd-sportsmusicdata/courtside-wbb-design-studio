import type { CSSProperties, ReactNode } from 'react';
import { marginBreakdown, methodLine } from '../lib/margin-parts.mjs';
import { readableText } from '../lib/team-colors.mjs';

type Result = NonNullable<ReturnType<typeof marginBreakdown>>;

/** `compact` fits the Booth comparison slot: one row per part, without the box numbers. */
export function MarginBreakdown({result, colors, asOf, updating, surface = 'light', compact = false, action, foldMethod = false}: {
  result: Result; colors: Record<string, string>; asOf: string; updating?: boolean;
  surface?: 'light' | 'dark'; compact?: boolean; action?: ReactNode; foldMethod?: boolean;
}) {
  const {home, away, margin, parts, leader} = result;
  const most = Math.max(1, ...parts.map(part => Math.abs(part.shown)));
  const ink = (id: string) => ({color: readableText(colors[id], surface)});
  const method = <p className="margin-method">{compact ? `Box-score points; the five parts add up to the margin${result.rounded ? ' (rounded)' : ''}.` : methodLine(result)}</p>;
  return <section className={`margin-parts${compact ? ' compact' : ''}`} aria-label="Where the margin came from">
    <div className="lead-head"><h2>Where the margin came from</h2>{updating && <span className="warning" role="status">Updating</span>}{action}</div>
    <p className="margin-net">{margin ? `${leader.team} +${Math.abs(margin)}` : 'Tied'} · {asOf}</p>
    <div className="margin-ends"><span style={ink(away.team_id)}>← {away.team}</span><span style={ink(home.team_id)}>{home.team} →</span></div>
    <ul>{parts.map(part => {
      const toHome = part.team_id === home.team_id;
      const value = part.shown ? `+${Math.abs(part.shown)} ${part.team}` : '0';
      return <li key={part.key}>
        <span className="margin-name">{part.label}</span>
        <span className="margin-bar" aria-hidden="true"><i className={toHome ? 'to-home' : 'to-away'}
          style={{width: `${Math.abs(part.shown) / most * 50}%`, background: colors[part.team_id]} as CSSProperties}/></span>
        <b style={ink(part.team_id)}>{value}</b>
        {!compact && <small>{part.detail}</small>}
      </li>;
    })}</ul>
    {foldMethod ? <details className="margin-how"><summary>How this is worked out</summary>{method}</details> : method}
  </section>;
}
