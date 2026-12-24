import type { TeamBranding } from '../team-branding';
import { NEUTRAL_TEAM_ACCENT } from '../../lib/team-branding.mjs';
import { singleTeamColors } from '../../lib/team-colors.mjs';
import type { Player } from './player';

export type Surface = 'light' | 'dark';

export const teamAccent = (branding: TeamBranding, player: Player) => branding.get(player.team_id)?.accent ?? NEUTRAL_TEAM_ACCENT;

/** A second shape from the same team takes the team's other color, or the neutral one. */
export function secondColor(branding: TeamBranding, player: Player, surface: Surface) {
  const other = player.alternateColor ? singleTeamColors(player.alternateColor, null, surface).mark : null;
  return other && other !== teamAccent(branding, player) ? other : 'var(--cv-neutral)';
}
