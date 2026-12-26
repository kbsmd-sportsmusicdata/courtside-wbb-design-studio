"use client";
import { useState } from 'react';
import type { TeamBranding } from '../team-branding';
import { COMPARE_VIEWS, radarValues } from '../../lib/visuals/radar.mjs';
import { Card } from './card';
import { useWide } from './use-wide';
import { Radar } from './radar';
import { secondColor, teamAccent, type Surface } from './series-color';
import type { Player, PlayerData } from './player';

type View = keyof typeof COMPARE_VIEWS;
export type CompareChoice = {view: View; players: [string, string]};
type Props = {data: PlayerData | null; branding: TeamBranding; surface?: Surface; updating?: boolean;
  /** Where the chart starts; the reader's own picks and view then stay put. */
  view?: View; players?: [string, string];
  /** Told of each change, so a screen can reopen the chart as the reader left it. */
  onChange?: (choice: CompareChoice) => void};

// The side's top game score among players with enough minutes to be scored, or among all of them before anyone has.
const best = (players: Player[], side: number) => {
  const team = players.filter(player => player.side === side), scored = team.filter(player => player.scores);
  return (scored.length ? scored : team)
    .reduce<Player | undefined>((top, player) => !top || (player.gameScore ?? -Infinity) > (top.gameScore ?? -Infinity) ? player : top, undefined);
};

export function CompareRadar({data, branding, surface = 'light', updating, view: firstView = 'style', players, onChange}: Props) {
  const [view, setView] = useState<View>(firstView);
  const [picks, setPicks] = useState<string[]>(players ?? ['', '']);
  const wide = useWide();
  if (!data || data.players.some(player => player.scores === 'hidden')) return null;
  const title = 'Compare two players';
  if (!data.scoresStarted) return <Card title={title} updating={updating}><p className="cv-empty">Scores start in Q2</p></Card>;
  const ids = picks.map((id, i) => id || best(data.players, i)?.id || '');
  const chosen = ids.map(id => data.players.find(player => player.id === id));
  const {axes, ring} = COMPARE_VIEWS[view];
  const series = chosen.flatMap((player, i) => !player ? [] : [{
    name: player.name, dashed: i === 1,
    color: i === 1 && chosen[0]?.team_id === player.team_id ? secondColor(branding, player, surface) : teamAccent(branding, player),
    values: radarValues(axes, player.scores, player),
  }]);
  // On a wide card the controls sit beside the chart, so neither side is left empty.
  return <Card title={title} updating={updating}><div className="cv-compare">
    <div className="cv-switch" role="group" aria-label="Comparison view">{(Object.keys(COMPARE_VIEWS) as View[]).map(key =>
      <button type="button" key={key} aria-pressed={key === view} onClick={() => { setView(key); onChange?.({view: key, players: picks as [string, string]}); }}>{COMPARE_VIEWS[key].label}</button>)}</div>
    <div className="cv-pickers">{['First player', 'Second player'].map((label, i) =>
      <label key={label}>{label}<select value={chosen[i] ? ids[i] : ''}
        onChange={event => {
          const next = ids.map((id, j) => j === i ? event.target.value : id) as [string, string];
          setPicks(next);
          onChange?.({view, players: next});
        }}>
        {!chosen[i] && <option value="">Not in this game</option>}
        {data.players.map(player => <option key={player.id} value={player.id} disabled={player.id === ids[1 - i]}>{`${player.teamName}: ${player.name}`}</option>)}
      </select></label>)}</div>
    {series.length < 2 && <p className="cv-muted">Not in this game yet: pick another player.</p>}
    {series.length > 0 && <Radar openNumbers={wide} axes={axes} series={series} ring={ring} label={`${title}: ${series.map(item => item.name).join(' and ')}`}/>}
    <p className="cv-note">Compared with players in this game</p>
  </div></Card>;
}
