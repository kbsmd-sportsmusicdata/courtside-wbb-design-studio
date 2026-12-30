"use client";
import { useCallback, useId, useState } from 'react';
import type { ReactNode } from 'react';
import type { CSSProperties } from 'react';
import { periodEnd, periodName } from '../lib/game-flow.mjs';
import { marginStats } from '../lib/margin.mjs';
import { trackerKey, trackerPlot, trackerTiles } from '../lib/tracker-view.mjs';
import { readableText } from '../lib/team-colors.mjs';
import tokens from '../design/tokens.json';

type Team = {team_id: string; team: string; home_away: string; largest_lead?: number | null; lead_changes?: number | null};
type Tile = 'largest' | 'closest' | 'changes' | 'drought';
type Moment = {t: number; period: number; clock: string};
type Series = {periods: number; through: number; points: (Moment & {away: number; home: number})[]} | null;

const PAD = {left: 34, right: 10, top: 26, bottom: 22};

export function LeadTracker({series, teams, colors, updating, surface = 'light', heading = true, action, tiles = ['largest', 'closest', 'changes', 'drought'], facts = [], compact = false}: {
  series: Series; teams: Team[]; colors: Record<string, string>; updating?: boolean; tiles?: Tile[]; facts?: string[]; compact?: boolean;
  surface?: 'light' | 'dark'; heading?: boolean; action?: ReactNode;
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
  const values: Partial<Record<Tile, [string, string]>> = trackerTiles(series, teams);
  const stats = marginStats(series, teams);
  const shownTiles = tiles.filter(tile => values[tile]);
  if (!stats && !shownTiles.length && !facts.length) return null;

  let chart = null;
  if (series && stats) {
    const narrow = width < 480;
    const height = compact ? parseInt(tokens.layout[narrow ? 'lead-compact-narrow-height' : 'lead-compact-height']) : narrow ? 240 : 280;
    const inner = {width: Math.max(1, width - PAD.left - PAD.right), height: height - PAD.top - PAD.bottom};
    // Each side keeps room for its label, even when that team never led.
    // A narrow plot needs a taller empty side, so its label clears the callouts near zero.
    const view = trackerPlot(series, teams, {room: narrow ? .6 : 1 / 3})!;
    const {top, bottom, grid, end, low, endLabel, largest, closest} = view;
    const x = (t: number) => PAD.left + t / end * inner.width;
    const y = (margin: number) => PAD.top + (top - margin) / (top + bottom) * inner.height;
    const steps = series.points.map((point, i) => i ? `H${x(point.t)}V${y(point.home - point.away)}` : `M${x(point.t)} ${y(0)}`).join('');
    const line = `${steps}H${x(series.through)}`;
    const area = `${line}V${y(0)}Z`;
    // Keeps a callout inside the plot, on whichever side of its dot has room.
    const callout = (at: number, text: string) => {
      const size = text.length * 7;
      return x(at) + 8 + size <= width - PAD.right ? {x: x(at) + 8, textAnchor: 'start' as const}
        : {x: Math.max(PAD.left + size, x(at) - 8), textAnchor: 'end' as const};
    };
    const largestText = largest ? (narrow ? largest.short : largest.text) : '';
    const largestY = largest ? y(largest.margin) : 0;
    const closestY = closest ? y(closest.margin) : 0;
    // Under its dot, unless that would set it across the zero line: then just past the line, on the empty side.
    let closestText = closestY + 18;
    if (closest && closestText - 10 <= y(0) && closestText + 3 >= y(0)) closestText = closest.margin < 0 ? y(0) - 6 : y(0) + 14;
    const key = trackerKey(stats, teams, low);
    chart = <><div className="lead-plot" ref={plot}>
      <svg width={width} height={height} role="img"
        aria-label={`Score margin by game clock. ${largest ? `${name(stats.largest!.team_id)} led by as many as ${stats.largest!.margin}.` : 'The score stayed level.'} ${endLabel}.`}>
        <defs>
          <clipPath id={`${clip}home`}><rect x="0" y="0" width={width} height={y(0)}/></clipPath>
          <clipPath id={`${clip}away`}><rect x="0" y={y(0)} width={width} height={height - y(0)}/></clipPath>
        </defs>
        {grid.map(value => <g key={value}><line className={value ? 'lead-grid' : 'lead-zero'} x1={PAD.left} x2={width - PAD.right} y1={y(value)} y2={y(value)}/>
          <text x={PAD.left - 5} y={y(value) + 4} textAnchor="end">{value ? `+${Math.abs(value)}` : '0'}</text></g>)}
        {stats.runs.map((run, i) => <g key={run.from.t}>
          <rect x={x(run.from.t)} y={PAD.top} width={Math.max(2, x(run.to.t) - x(run.from.t))} height={inner.height} fill={colors[run.team_id]} opacity=".18"/>
          {!narrow && <text className="lead-strong" x={(x(run.from.t) + x(run.to.t)) / 2} y={PAD.top + inner.height - 8 - (i % 2) * 16} textAnchor="middle" style={{fill: readableText(colors[run.team_id], surface)}}>{key.runs[i].label}</text>}</g>)}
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
        {!narrow && <text className="lead-strong" x={PAD.left + 6} y={PAD.top + 14} style={{fill: readableText(colors[home.team_id], surface)}}>{key.above}</text>}
        {!narrow && <text className="lead-strong" x={PAD.left + 6} y={PAD.top + inner.height - 40} style={{fill: readableText(colors[away.team_id], surface)}}>{key.below}</text>}
        {largest && <><circle className="lead-dot" fill={tokens.color.light.accent.value} cx={x(largest.t)} cy={largestY} r="4.5"/>
          <text className="lead-callout" {...callout(largest.t, largestText)} y={largestY + (largest.margin > 0 ? -8 : 18)}>{largestText}</text></>}
        {closest && <><circle className="lead-dot" fill={tokens.color.light.accent.value} cx={x(closest.t)} cy={closestY} r="4.5"/>
          <text className="lead-callout" {...callout(closest.t, closest.text)} y={closestText}>{closest.text}</text></>}
        <circle className="lead-dot" fill={tokens.color.light.accent.value} cx={x(series.through)} cy={y(view.endMargin)} r="4.5"/>
        <text className="lead-callout" x={width - PAD.right} y="14" textAnchor="end">{endLabel}</text>
      </svg>
    </div>
    {narrow && <ul className="lead-key">
      <li style={{color: readableText(colors[home.team_id], surface)}}>{key.above}</li>
      <li style={{color: readableText(colors[away.team_id], surface)}}>{key.below}</li>
      {key.runs.map((run, i) => <li key={i}><i aria-hidden="true" style={{background: colors[run.team_id]}}/>{run.label} run, {run.period}</li>)}
    </ul>}</>;
  }

  return <section className="lead-tracker" aria-label="Lead tracker"
    style={{'--lead-surface': tokens.color[surface === 'dark' ? 'booth' : 'light'].surface.value} as CSSProperties}>
    {(heading || updating || action) && <div className="lead-head">{heading && <h2>Lead tracker</h2>}{updating && <span className="warning" role="status">Updating</span>}{action}</div>}
    {chart}
    {shownTiles.length > 0 && <ul className="lead-tiles">{shownTiles.map(tile =>
      <li key={tile}><strong>{values[tile]![0]}</strong><span>{values[tile]![1]}</span></li>)}</ul>}
    {facts.length > 0 && <ul className="lead-facts">{facts.map(fact => <li key={fact}>{fact}</li>)}</ul>}
  </section>;
}
