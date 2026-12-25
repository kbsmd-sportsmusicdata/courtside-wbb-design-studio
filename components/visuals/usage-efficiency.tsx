"use client";
import { useCallback, useState } from 'react';
import { TeamMark, type TeamBranding } from '../team-branding';
import { number, percent } from '../../lib/display.mjs';
import { USAGE_MAP_MINIMUM } from '../../lib/visuals/config.mjs';
import { placeLabels } from '../../lib/visuals/labels.mjs';
import { Card, ShowNumbers, teamStyle, type Team } from './card';

type Point = {id: string; name: string; shortName: string | null; team_id: string; usg: number; ts: number; min: number; gameScore: number | null};
type Data = {teams: Team[]; usage: {points: Point[]; belowMinimum: number; unavailable?: number; minimumMinutes: number | null} | null};

const PAD = {left: 40, right: 8, top: 8, bottom: 40};
// A diamond's side that gives it the same area as a circle of radius 1.
const DIAMOND_SIDE = Math.sqrt(Math.PI);

// Whole tens around the values, so the bubbles use the plot instead of starting at zero.
function domain(values: number[]) {
  if (!values.length) return [0, 1];
  const low = Math.max(0, Math.floor((Math.min(...values) - .05) * 10) / 10);
  const high = Math.ceil((Math.max(...values) + .05) * 10) / 10;
  return [low, high];
}
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);

export function UsageEfficiency({data, branding, updating, selectedId, onSelect}: {
  data: Data | null; branding: TeamBranding; updating?: boolean; selectedId?: string; onSelect?: (id: string) => void;
}) {
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // A callback ref, so the plot is measured even when it first appears after data arrives.
  const plot = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  if (!data?.usage) return null;
  const {points, belowMinimum, unavailable = 0, minimumMinutes} = data.usage;
  const height = width < 480 ? 360 : 400;
  const inner = {width: Math.max(1, width - PAD.left - PAD.right), height: height - PAD.top - PAD.bottom};
  const x = domain(points.map(point => point.usg)), y = domain(points.map(point => point.ts));
  const px = (usg: number) => (usg - x[0]) / (x[1] - x[0]) * inner.width;
  const py = (ts: number) => (y[1] - ts) / (y[1] - y[0]) * inner.height;
  const guide = {x: px(average(points.map(point => point.usg))), y: py(average(points.map(point => point.ts)))};
  const bubbles = points.map(point => {
    const home = point.team_id === data.teams[1]?.team_id;
    const size = 2.2 * Math.sqrt(point.min);
    const at = {x: px(point.usg), y: py(point.ts)};
    return {...point, ...at, home, size, r: home ? size * DIAMOND_SIDE / Math.SQRT2 : size,
      distance: Math.abs(at.x - guide.x) / inner.width + Math.abs(at.y - guide.y) / inner.height};
  });
  const labels = placeLabels(bubbles, inner);
  // Everyone without a name on the chart, in number order.
  const unnamed = bubbles.map(bubble => ({bubble, label: labels.find(label => label.id === bubble.id)}))
    .filter(({label}) => !label || label.number)
    .map(({bubble, label}) => ({bubble, number: label?.number}))
    .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity));
  // Larger first, so a small mark is drawn on top of a large one and stays reachable.
  const drawn = [...bubbles].sort((a, b) => b.size - a.size);
  const shown = bubbles.find(bubble => bubble.id === active);
  const selected = selectedId ?? picked;
  const teamName = (id: string) => data.teams.find(team => team.team_id === id)?.school ?? '';
  return <Card title="Usage vs efficiency" updating={updating}>
    <div className="cv-legend">{data.teams.map((team, i) => <span key={team.team_id} style={teamStyle(branding, team.team_id)}>
      <i className={`cv-mark ${i ? 'cv-diamond' : 'cv-circle'}`}/><TeamMark team={team} brand={branding.get(team.team_id)} compact/>
      {team.school} {i ? 'diamonds' : 'circles'}</span>)}<span className="cv-muted">Size: minutes</span></div>
    <div className="cv-plot" ref={plot} style={{height}}>
      {points.length > 0 && <>
        <div className="cv-area" style={{left: PAD.left, top: PAD.top, width: inner.width, height: inner.height}}>
          <div className="cv-guide-x" style={{left: guide.x}}/><div className="cv-guide-y" style={{top: guide.y}}/>
          {drawn.map(bubble => <button type="button" key={bubble.id}
            className={`cv-bubble ${bubble.home ? 'cv-diamond' : 'cv-circle'}${bubble.id === selected ? ' cv-selected' : ''}`}
            style={{...teamStyle(branding, bubble.team_id), left: bubble.x, top: bubble.y}}
            aria-label={`${bubble.name}, ${teamName(bubble.team_id)}: ${percent(bubble.usg)} usage, ${percent(bubble.ts)} true shooting, ${number(bubble.min)} minutes`}
            aria-pressed={bubble.id === selected}
            onPointerEnter={() => setActive(bubble.id)} onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(bubble.id)} onBlur={() => setActive(null)}
            onClick={() => {setPicked(bubble.id); setActive(bubble.id); onSelect?.(bubble.id);}}>
            <i style={{width: (bubble.home ? DIAMOND_SIDE : 2) * bubble.size, height: (bubble.home ? DIAMOND_SIDE : 2) * bubble.size}}/>
          </button>)}
          {labels.map(label => <span key={label.id} className={`cv-name${label.number ? ' cv-number' : ''}`} style={{left: label.x, top: label.y, width: label.width}}>{label.text}</span>)}
          {shown && <div className="cv-tip" role="status" style={{
            left: Math.min(Math.max(shown.x - 90, 0), Math.max(0, inner.width - 180)),
            top: shown.y > 90 ? shown.y - shown.r - 76 : shown.y + shown.r + 6,
          }}><b>{shown.name}</b><span>{percent(shown.usg)} usage · {percent(shown.ts)} TS</span><span>{number(shown.min)} minutes</span></div>}
        </div>
        {[0, 1].map(i => <span key={`y${i}`} className="cv-tick-y" style={{top: PAD.top + (i ? 0 : inner.height)}}>{percent(y[i])}</span>)}
        {[0, 1].map(i => <span key={`x${i}`} className={`cv-tick-x cv-tick-${i}`} style={i ? {right: PAD.right} : {left: PAD.left}}>{percent(x[i])}</span>)}
        <span className="cv-axis-x">Usage rate →</span><span className="cv-axis-y">TS% ↑</span>
      </>}
      {!points.length && <p className="cv-empty">{unavailable ? "Usage can't be worked out: a team total is missing" : 'No players meet the minimum yet'}</p>}
    </div>
    {unnamed.length > 0 && <ul className="cv-name-key">{unnamed.map(({bubble, number: mark}) =>
      <li key={bubble.id} style={teamStyle(branding, bubble.team_id)}>
        <b>{mark ?? '–'}</b><i className={`cv-mark ${bubble.home ? 'cv-diamond' : 'cv-circle'}`}/>{bubble.name}</li>)}</ul>}
    <p className="cv-note">Dashed lines are the average of the players shown. Select a mark to keep a player highlighted.</p>
    <p className="cv-note">{belowMinimum} {belowMinimum === 1 ? 'player' : 'players'} below the minimum of {minimumMinutes === null
      ? `${percent(USAGE_MAP_MINIMUM.elapsedMinutesShare)} of elapsed game time` : `${number(minimumMinutes)} minutes`} and {USAGE_MAP_MINIMUM.trueShotAttempts} true shot attempts.</p>
    {points.length > 0 && unavailable > 0 && <p className="cv-note">{unavailable} {unavailable === 1 ? 'player is' : 'players are'} left out because a stat is missing.</p>}
    <ShowNumbers head={['Player', 'Team', 'Usage', 'TS%', 'MIN']}
      rows={points.map(point => [point.name, teamName(point.team_id), percent(point.usg), percent(point.ts), number(point.min)])}/>
  </Card>;
}
