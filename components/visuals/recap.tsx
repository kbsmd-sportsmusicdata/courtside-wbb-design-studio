"use client";
import { useState } from 'react';
import type { TeamBranding } from '../team-branding';
import { CompareRadar } from './compare-radar';
import { picked } from './player';
import { PlayerHeader } from './player-header';
import { PlayerRadar } from './player-radar';
import { PointsByType } from './points-by-type';
import { ScoreBars } from './score-bars';
import type { Surface } from './series-color';
import { ShotDiet } from './shot-diet';
import { StartersBench } from './starters-bench';
import { visualColors } from './theme';
import { UsageEfficiency } from './usage-efficiency';
import type { VisualData } from './use-visual-data';

/** `data` is what a snapshot saved for its quarter, so nothing here counts the game again. */
export function RecapVisuals({data, branding, surface = 'light', updating}: {
  data: VisualData | null | undefined; branding: TeamBranding; surface?: Surface; updating?: boolean;
}) {
  const [pick, setPick] = useState('');
  if (!data) return null;
  const player = picked(data, pick);
  const one = {data, playerId: player?.id ?? pick, updating};
  return <div className="cv-screen cv-rows" style={visualColors}>
    <PointsByType data={data} branding={branding} updating={updating}/>
    <ShotDiet data={data} branding={branding} updating={updating}/>
    <StartersBench data={data} branding={branding} updating={updating}/>
    <UsageEfficiency data={data} branding={branding} updating={updating}/>
    {data.players.length > 0 && <>
      <label className="cv-pick">Player
        <select value={player?.id ?? ''} onChange={event => setPick(event.target.value)}>
          {!player && <option value="">Not in this quarter</option>}
          {data.players.map(item => <option key={item.id} value={item.id}>{`${item.teamName}: ${item.name}`}</option>)}
        </select></label>
      <PlayerHeader {...one} branding={branding}/>
      <div className="cv-pair">
        <ScoreBars {...one}/>
        <PlayerRadar {...one} branding={branding} surface={surface} only="halves"/>
      </div>
      <CompareRadar data={data} branding={branding} surface={surface} updating={updating} view="overall"/>
    </>}
  </div>;
}
