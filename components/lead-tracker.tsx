"use client";
import { useCallback, useId, useState } from 'react';
import type { CSSProperties } from 'react';
import { periodEnd, periodName } from '../lib/game-flow.mjs';
import { marginStats } from '../lib/margin.mjs';
import { number } from '../lib/display.mjs';
import { readableText } from '../lib/team-colors.mjs';
import tokens from '../design/tokens.json';

type Team = {team_id: string; team: string; home_away: string; largest_lead?: number | null; lead_changes?: number | null};
type Tile = 'largest' | 'closest' | 'changes' | 'drought';
type Moment = {t: number; period: number; clock: string};
type Series = {periods: number; through: number; points: (Moment & {away: number; home: number})[]} | null;

const PAD = {left: 34, right: 10, top: 26, bottom: 22};
const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const when = (at: Moment) => `${periodName(at.period)} ${at.clock}`;

export function LeadTracker({series, teams, colors, updating, surface = 'light', heading = true, tiles = ['largest', 'closest', 'changes', 'drought']}: {
  series: Series; teams: Team[]; colors: Record<string, string>; updating?: boolean; tiles?: Tile[];
  surface?: 'light' | 'dark'; heading?: boolean;
}) {
  const [width, setWidth] = useState(720);
  const clip = useId();
  // A callback ref, so the plot is measured whenever it appears.
  const plot = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => entry.contentRect.width && setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const away = teams.find(team => team.home_away === 'away'), home = teams.find(team => team.home_away === 'home');
  if (!away || !home) return null;
  const name = (id: string) => (id === home.team_id ? home : away).team;
  const other = (id: string) => (id === home.team_id ? away : home);
  const stats = marginStats(series, teams);

  const values: Partial<Record<Tile, [string, string]>> = {};
  if (stats) {
    const {largest, closest, drought} = stats;
    if (largest) values.largest = [number(largest.margin), `${name(largest.team_id)} largest lead`];
    const passed = !!largest && series!.points.slice(series!.points.findIndex(point => point.t === largest.t) + 1)
      .some(point => (point.home - point.away) * (largest.team_id === home.team_id ? 1 : -1) < 0);
    if (!passed) values.closest = [closest ? number(closest.margin) : '—', `Closest ${largest ? other(largest.team_id).team : away.team} got`];
    values.changes = [number(stats.leadChanges), 'Lead changes'];
    if (drought) values.drought = [duration(drought.seconds), `${name(drought.team_id)} drought, ${periodName(drought.from.period)}${
      drought.to.period === drought.from.period ? '' : `–${periodName(drought.to.period)}`}`];
  } else {
    // Without plays, the team box still knows the largest lead and lead changes.
    const top = [away, home].filter(team => (team.largest_lead ?? 0) > 0).sort((a, b) => b.largest_lead! - a.largest_lead!)[0];
    if (top) values.largest = [number(top.largest_lead), `${top.team} largest lead`];
    const changes = home.lead_changes ?? away.lead_changes;
    if (typeof changes === 'number') values.changes = [number(changes), 'Lead changes'];
  }
  const shownTiles = tiles.filter(tile => values[tile]);
  if (!stats && !shownTiles.length) return null;

  let chart = null;
  if (series && stats) {
    const narrow = width < 480;
    const height = narrow ? 240 : 280;
    const inner = {width: Math.max(1, width - PAD.left - PAD.right), height: height - PAD.top - PAD.bottom};
    const margins = series.points.map(point => point.home - point.away);
    const high = Math.max(0, ...margins), low = Math.max(0, ...margins.map(value => -value));
    const step = Math.max(high, low) > 24 ? 8 : 4;
    // Each side keeps room for its label, even when that team never led.
    // A narrow plot needs a taller empty side, so its label clears the callouts near zero.
    const room = narrow ? .6 : 1 / 3;
    const top = Math.max(step, Math.ceil(Math.max(high, low * room) / step) * step);
    const bottom = Math.max(step, Math.ceil(Math.max(low, high * room) / step) * step);
    const end = Math.max(periodEnd(series.periods), series.through);
    const x = (t: number) => PAD.left + t / end * inner.width;
    const y = (margin: number) => PAD.top + (top - margin) / (top + bottom) * inner.height;
    const steps = series.points.map((point, i) => i ? `H${x(point.t)}V${y(point.home - point.away)}` : `M${x(point.t)} ${y(0)}`).join('');
    const line = `${steps}H${x(series.through)}`;
    const area = `${line}V${y(0)}Z`;
    const grid = [];
    for (let value = -bottom; value <= top; value += step) grid.push(value);
    // Keeps a callout inside the plot, on whichever side of its dot has room.
    const callout = (at: number, text: string) => {
      const size = text.length * 7;
      return x(at) + 8 + size <= width - PAD.right ? {x: x(at) + 8, textAnchor: 'start' as const}
        : {x: Math.max(PAD.left + size, x(at) - 8), textAnchor: 'end' as const};
    };
    const {largest, closest, end: last} = stats;
    const endMargin = Math.abs(last.margin);
    const endLabel = `${series.through >= periodEnd(series.periods) && last.clock === '0:00' ? 'Final' : `${periodName(last.period)} · ${last.clock}`} ${endMargin ? `+${endMargin}` : 'Tied'}`;
    const largestText = largest ? (narrow ? `+${largest.margin} (${when(largest)})` : `+${largest.margin} · largest lead (${when(largest)})`) : '';
    const closestText = closest ? `${closest.margin ? `Cut to ${closest.margin}` : 'Tied'} · ${when(closest)}` : '';
    const sideValue = (point: {t: number}) => series.points.filter(entry => entry.t <= point.t).at(-1)!;
    const marginAt = (at: Moment) => sideValue(at).home - sideValue(at).away;
    const signed = (entry: {team_id: string; margin: number}) => entry.team_id === home.team_id ? entry.margin : -entry.margin;
    const largestY = largest ? y(signed(largest)) : 0;
    const closestY = closest ? y(marginAt(closest)) : 0;
    chart = <div className="lead-plot" ref={plot}>
      <svg width={width} height={height} role="img"
        aria-label={`Score margin by game clock. ${largest ? `${name(largest.team_id)} led by as many as ${largest.margin}.` : 'The score stayed level.'} ${endLabel}.`}>
        <defs>
          <clipPath id={`${clip}home`}><rect x="0" y="0" width={width} height={y(0)}/></clipPath>
          <clipPath id={`${clip}away`}><rect x="0" y={y(0)} width={width} height={height - y(0)}/></clipPath>
        </defs>
        {grid.map(value => <g key={value}><line className={value ? 'lead-grid' : 'lead-zero'} x1={PAD.left} x2={width - PAD.right} y1={y(value)} y2={y(value)}/>
          <text x={PAD.left - 5} y={y(value) + 4} textAnchor="end">{value ? `+${Math.abs(value)}` : '0'}</text></g>)}
        {stats.runs.map((run, i) => <g key={run.from.t}>
          <rect x={x(run.from.t)} y={PAD.top} width={Math.max(2, x(run.to.t) - x(run.from.t))} height={inner.height} fill={colors[run.team_id]} opacity=".18"/>
          <text className="lead-strong" x={(x(run.from.t) + x(run.to.t)) / 2} y={PAD.top + inner.height - 8 - (i % 2) * 16} textAnchor="middle" style={{fill: readableText(colors[run.team_id], surface)}}>{name(run.team_id)} {run.points}–0</text></g>)}
        {Array.from({length: series.periods}, (_, i) => {
          const from = i ? periodEnd(i) : 0, to = periodEnd(i + 1);
          return <g key={i}><line className="lead-grid" x1={x(to)} x2={x(to)} y1={PAD.top} y2={PAD.top + inner.height}/>
            <text x={x((from + to) / 2)} y={height - 6} textAnchor="middle">{periodName(i + 1)}</text></g>;
        })}
        <line className="lead-half" x1={x(1200)} x2={x(1200)} y1={PAD.top} y2={PAD.top + inner.height}/>
        {([home, away] as const).map(team => {
          const side = team === home ? 'home' : 'away';
          return <g key={side} clipPath={`url(#${clip}${side})`}>
            <path d={area} fill={colors[team.team_id]} opacity=".35"/>
            <path d={line} fill="none" stroke={colors[team.team_id]} strokeWidth="2.5"/></g>;
        })}
        <text className="lead-strong" x={PAD.left + 6} y={PAD.top + 14} style={{fill: readableText(colors[home.team_id], surface)}}>{home.team} lead ↑</text>
        <text className="lead-strong" x={PAD.left + 6} y={PAD.top + inner.height - 40} style={{fill: readableText(colors[away.team_id], surface)}}>{away.team} lead ↓{low ? '' : ' (never happened)'}</text>
        {largest && <><circle className="lead-dot" fill={tokens.color.light.accent.value} cx={x(largest.t)} cy={largestY} r="4.5"/>
          <text className="lead-callout" {...callout(largest.t, largestText)} y={largestY + (signed(largest) > 0 ? -8 : 18)}>{largestText}</text></>}
        {closest && <><circle className="lead-dot" fill={tokens.color.light.accent.value} cx={x(closest.t)} cy={closestY} r="4.5"/>
          <text className="lead-callout" {...callout(closest.t, closestText)} y={closestY + 18}>{closestText}</text></>}
        <circle className="lead-dot" fill={tokens.color.light.accent.value} cx={x(series.through)} cy={y(last.margin)} r="4.5"/>
        <text className="lead-callout" x={width - PAD.right} y="14" textAnchor="end">{endLabel}</text>
      </svg>
    </div>;
  }

  return <section className="lead-tracker" aria-label="Lead tracker"
    style={{'--lead-surface': tokens.color[surface === 'dark' ? 'booth' : 'light'].surface.value} as CSSProperties}>
    {(heading || updating) && <div className="lead-head">{heading && <h2>Lead tracker</h2>}{updating && <span className="warning" role="status">Updating</span>}</div>}
    {chart}
    {shownTiles.length > 0 && <ul className="lead-tiles">{shownTiles.map(tile =>
      <li key={tile}><strong>{values[tile]![0]}</strong><span>{values[tile]![1]}</span></li>)}</ul>}
  </section>;
}
