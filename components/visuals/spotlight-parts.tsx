import type { ReactNode } from 'react';
import type { TeamBranding } from '../team-branding';
import { signed } from '../../lib/visuals/format.mjs';
import { picked } from './player';
import { PlayerHeader } from './player-header';
import { visualPlayerId } from './player-ids';
import { visualColors } from './theme';
import { useVisualData, type BoxModel } from './use-visual-data';

type Props = {model: BoxModel | null; summary: unknown; playerId: string};

// The parts of V5a and V6b that join the Player spotlight card. Usage and TS% are already on it.
export function SpotlightHeader({model, summary, branding, playerId}: Props & {branding: TeamBranding}): ReactNode {
  const data = useVisualData(model, summary);
  if (!data) return null;
  return <PlayerHeader data={data} branding={branding} playerId={visualPlayerId(model as never, playerId)} perForty={false}/>;
}

export function SpotlightImpact({model, summary, playerId}: Props) {
  const data = useVisualData(model, summary);
  const player = data && picked(data, visualPlayerId(model as never, playerId));
  if (!player) return null;
  return <section className="cv-card cv-joined" style={visualColors} aria-label="This game">
    <ul className="cv-tiles">{[['Net rating', signed(player.netRating)], ['On/Off', signed(player.onOff)]].map(([label, value]) =>
      <li key={label}><b>{value}</b><span>{label}</span></li>)}</ul>
    <p className="cv-note">Net rating and On/Off swing a lot in one game.</p>
  </section>;
}
