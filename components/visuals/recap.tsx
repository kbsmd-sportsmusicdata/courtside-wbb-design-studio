"use client";
import { useState } from 'react';
import type { TeamBranding } from '../team-branding';
import { picked } from './player';
import { PlayerHeader } from './player-header';
import { PlayerRadar } from './player-radar';
import { PointsByType } from './points-by-type';
import { ScoreBars } from './score-bars';
import type { Surface } from './series-color';
import { ShotDiet } from './shot-diet';
import { StartersBench } from './starters-bench';
import type { VisualData } from './use-visual-data';

// `data` is what a snapshot saved for its quarter, so nothing here counts the game again.

/** Points by type beside Shot diet, then Starters vs bench. */
export function RecapMix({data, branding, updating}: {data: VisualData; branding: TeamBranding; updating?: boolean}) {
  return <>
    <div className="recap-row">
      <PointsByType data={data} branding={branding} updating={updating}/>
      <ShotDiet data={data} branding={branding} updating={updating}/>
    </div>
    {data.groups && <StartersBench data={{...data, groups: data.groups}} branding={branding} updating={updating}/>}
  </>;
}

/** One player, picked inside the header: Game scores beside the radar. */
export function RecapPlayer({data, branding, surface = 'light', updating}: {
  data: VisualData; branding: TeamBranding; surface?: Surface; updating?: boolean;
}) {
  const [pick, setPick] = useState('');
  const player = picked(data, pick);
  const one = {data, playerId: player?.id ?? pick, updating};
  const picker = <label className="cv-pick">Player
    <select value={player?.id ?? ''} onChange={event => setPick(event.target.value)}>
      {!player && <option value="">Not in this quarter</option>}
      {data.players.map(item => <option key={item.id} value={item.id}>{`${item.teamName}: ${item.name}`}</option>)}
    </select></label>;
  return <>
    {player ? <PlayerHeader {...one} branding={branding} picker={picker}/>
      : <section className="cv-card cv-player" aria-label="Player header">{picker}</section>}
    <div className="recap-row">
      <ScoreBars {...one}/>
      <PlayerRadar {...one} branding={branding} surface={surface} only="halves"/>
    </div>
  </>;
}
