"use client";
import { useState } from 'react';
import type { TeamBranding } from '../team-branding';
import { number } from '../../lib/display.mjs';
import { PLAYER_VIEWS, radarValues, toggleHalf } from '../../lib/visuals/radar.mjs';
import { Card } from './card';
import { Radar } from './radar';
import { secondColor, teamAccent, type Surface } from './series-color';
import { picked, type PlayerProps } from './player';

export type RadarView = keyof typeof PLAYER_VIEWS;
type View = RadarView;
const HALVES = [['h1', 'First half'], ['h2', 'Second half']] as const;

export function PlayerRadar({data, branding, playerId, surface = 'light', updating, view: firstView = 'all', onView, only}:
  PlayerProps & {branding: TeamBranding; surface?: Surface; view?: View;
  /** Told of each change, so a screen can reopen the radar as the reader left it. */
  onView?: (view: View) => void;
  /** A screen that lists one of the views shows that one, or nothing. */
  only?: View}) {
  const [choice, setView] = useState<View>(firstView);
  const [on, setOn] = useState({h1: true, h2: true});
  const player = data && picked(data, playerId);
  if (!data || !player || player.scores === 'hidden') return null;
  if (!data.scoresStarted) return <Card title="Player radar" updating={updating}><p className="cv-empty">Scores start in Q2</p></Card>;
  // Halves need lineups that add up to five.
  const views = (only ? [only] : Object.keys(PLAYER_VIEWS) as View[]).filter(key => key !== 'halves' || data.lineupsClean);
  if (!views.length) return null;
  const view = views.includes(choice) ? choice : views[0];
  const {axes, ring} = PLAYER_VIEWS[view];
  const halves = HALVES.map(([key, label]) => ({key, label, half: player.halves?.[key] ?? null,
    why: key === 'h2' && !data.secondHalfStarted ? 'Starts in Q3' : !player.halves?.[key] ? 'Under 5 minutes' : null}));
  const available = halves.filter(item => !item.why).map(item => item.key);
  const showing = available.some(key => on[key]) ? available.filter(key => on[key]) : available.slice(0, 1);
  // Halves are worked out only for players who meet the whole-game minimum.
  const tooFew = view === 'halves' && !player.halves;
  const series = tooFew ? [] : view === 'halves'
    ? halves.filter(item => showing.includes(item.key)).map(({key, label, half}) => ({
      name: label, dashed: key === 'h2',
      color: key === 'h2' ? secondColor(branding, player, surface) : teamAccent(branding, player),
      values: radarValues(axes, half!.score, half),
    }))
    : [{name: player.name, dashed: false, color: teamAccent(branding, player), values: radarValues(axes, player.scores, player)}];
  return <Card title="Player radar" updating={updating}>
    {views.length > 1 && <div className="cv-switch" role="group" aria-label="Radar view">{views.map(key =>
      <button type="button" key={key} aria-pressed={key === view} onClick={() => { setView(key); onView?.(key); }}>{PLAYER_VIEWS[key].label}</button>)}</div>}
    {view === 'halves' && !tooFew && <div className="cv-switch" role="group" aria-label="Halves shown">{halves.map(({key, label, why}) =>
      <button type="button" key={key} disabled={Boolean(why)} aria-pressed={showing.includes(key)}
        onClick={() => setOn(toggleHalf(on, key, available) as typeof on)}>
        {label}{why && <small>{why}</small>}</button>)}</div>}
    {series.length
      ? <Radar axes={axes} series={series} ring={ring} circles={view === 'all'} label={`${PLAYER_VIEWS[view].label} radar for ${player.name}`}/>
      : <p className="cv-empty">{tooFew ? `Halves need ${number(data.minutesNeeded)} minutes played in the game` : 'Not enough minutes or shots yet'}</p>}
    <p className="cv-note">{view === 'halves' ? 'Each half is scored against the qualified players’ full-game rates.' : 'Compared with players in this game'}</p>
  </Card>;
}
