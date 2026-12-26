import type { TeamBranding } from '../team-branding';
import { CompareRadar, type CompareChoice } from './compare-radar';
import { visualPlayerId } from './player-ids';
import { PlayerRadar, type RadarView } from './player-radar';
import { ScoreBars } from './score-bars';
import type { Surface } from './series-color';
import { StartersBench } from './starters-bench';
import { visualColors } from './theme';
import { useVisualData, type BoxModel } from './use-visual-data';

export type PlayersChoice = {radar?: RadarView; compare?: CompareChoice};

/** The Players screen's cards, between the spotlight and the box scores. `choice` is where the reader left the radars. */
export function PlayersVisuals({model, summary, branding, playerId, surface = 'light', updating, choice, onChoice}: {
  model: BoxModel | null; summary: unknown; branding: TeamBranding; playerId: string; surface?: Surface;
  updating?: boolean; choice?: PlayersChoice; onChoice?: (choice: PlayersChoice) => void;
}) {
  const data = useVisualData(model, summary);
  if (!data) return null;
  const one = {data, playerId: visualPlayerId(model as never, playerId), updating};
  return <div className="cv-screen cv-rows" style={visualColors}>
    <div className="cv-pair cv-level">
      <ScoreBars {...one}/>
      <PlayerRadar {...one} branding={branding} surface={surface} view={choice?.radar}
        onView={radar => onChoice?.({...choice, radar})}/>
    </div>
    {data.players.length > 0 && <CompareRadar data={data} branding={branding} surface={surface} updating={updating}
      view={choice?.compare?.view} players={choice?.compare?.players}
      onChange={compare => onChoice?.({...choice, compare})}/>}
  </div>;
}

export function PlayersBench({model, summary, branding, updating}: {
  model: BoxModel | null; summary: unknown; branding: TeamBranding; updating?: boolean;
}) {
  const data = useVisualData(model, summary);
  if (!data) return null;
  return <div className="cv-screen cv-rows" style={visualColors}>
    <StartersBench data={data} branding={branding} updating={updating}/>
  </div>;
}
