"use client";
import { useState, type CSSProperties } from 'react';
import { number } from '../../lib/display.mjs';
import { RADAR, radarFrame, radarPoint, tooltipEntries } from '../../lib/visuals/radar.mjs';
import { ShowNumbers } from './card';

export type Axis = {label: string; help?: string};
export type Series = {name: string; color: string; dashed: boolean; values: {score: number | null; detail: string}[]};

const drawn = (series: Series) => series.values.filter(value => value.score !== null).length >= 3;

export function Radar({axes, series, ring, circles, label, openNumbers}: {axes: Axis[]; series: Series[]; ring?: boolean; circles?: boolean; label: string; openNumbers?: boolean}) {
  const [shown, setShown] = useState<string | null>(null);
  const shapes = series.filter(drawn), count = axes.length;
  const frame = radarFrame(count);
  const top = (y: number) => `${100 * (y - frame.top) / frame.height}%`;
  const points = (score: number) => axes.map((_, i) => radarPoint(i, count, score)).map(({x, y}) => `${x},${y}`).join(' ');
  if (!shapes.length) return <p className="cv-empty">Not enough minutes or shots yet</p>;
  return <>
    {series.length > 1 && <div className="cv-legend">{series.map((item, index) =>
      <span key={index} style={{'--cv-series': item.color} as CSSProperties}>
        <i className={`cv-line${item.dashed ? ' cv-dashed' : ''}`}/>{item.name}</span>)}</div>}
    {series.filter(item => !drawn(item)).map((item, index) => <p key={index} className="cv-muted">Not enough minutes or shots yet for {item.name}</p>)}
    <div className="cv-radar" style={{aspectRatio: `${RADAR.width} / ${frame.height}`}}>
      <svg viewBox={`0 ${frame.top} ${RADAR.width} ${frame.height}`} role="img" aria-label={label}>
        {[25, 50, 75, 100].map(level => circles
          ? <circle key={level} className="cv-grid-round" cx={RADAR.cx} cy={RADAR.cy} r={RADAR.radius * level / 100}/>
          : <polygon key={level} className="cv-grid" points={points(level)}/>)}
        {axes.map((axis, i) => {
          const end = radarPoint(i, count, 100);
          return <line key={axis.label} className="cv-grid" x1={RADAR.cx} y1={RADAR.cy} x2={end.x} y2={end.y}/>;
        })}
        {ring && <polygon className="cv-ring" points={points(50)}/>}
        {shapes.map((item, index) => <polygon key={index} className={`cv-shape${item.dashed ? ' cv-dashed' : ''}`}
          style={{'--cv-series': item.color} as CSSProperties}
          points={item.values.flatMap((value, i) => value.score === null ? [] : [radarPoint(i, count, value.score)])
            .map(({x, y}) => `${x},${y}`).join(' ')}/>)}
      </svg>
      {axes.map((axis, i) => {
        const at = radarPoint(i, count, 100, RADAR.label);
        const missing = shapes.every(item => item.values[i].score === null);
        return <span key={axis.label} className={`cv-axis${missing ? ' cv-missing' : ''}`} title={axis.help}
          style={{left: `${at.x}%`, top: top(at.y)}}>{axis.label}{missing && <small>—</small>}</span>;
      })}
      {shapes.flatMap((item, index) => item.values.map((value, i) => {
        if (value.score === null) return null;
        const at = radarPoint(i, count, value.score), key = `${index}:${i}`;
        const words = `${axes[i].label}: ${value.detail} · score ${number(value.score)}`;
        return <button type="button" key={key} className={`cv-dot${item.dashed ? ' cv-hollow' : ''}`}
          style={{'--cv-series': item.color, left: `${at.x}%`, top: top(at.y)} as CSSProperties}
          aria-label={[item.name, words, axes[i].help].filter(Boolean).join('. ')}
          onMouseEnter={() => setShown(key)} onMouseLeave={() => setShown(null)}
          onFocus={() => setShown(key)} onBlur={() => setShown(null)} onClick={() => setShown(key)}
          onKeyDown={event => { if (event.key === 'Escape') setShown(null); }}/>;
      }))}
      {/* Dots can sit on top of each other, so the tooltip covers everything under this one. */}
      {shapes.flatMap((item, index) => item.values.map((value, i) => {
        if (shown !== `${index}:${i}` || value.score === null) return null;
        const at = radarPoint(i, count, value.score), entries = tooltipEntries(shapes, index, i);
        const helps = [...new Set(entries.flatMap(([, a]) => axes[a].help ?? []))];
        return <span key="tip" className="cv-tip" style={{left: `clamp(0px, calc(${at.x}% - 90px), calc(100% - 180px))`, top: top(at.y + 4)}}>
          {entries.map(([s, a]) => <span key={`${s}:${a}`}>
            <b>{shapes[s].name}</b><br/>{axes[a].label}: {shapes[s].values[a].detail} · score {number(shapes[s].values[a].score)}</span>)}
          {helps.map(help => <span key={help} className="cv-muted">{help}</span>)}
        </span>;
      }))}
    </div>
    {ring && <p className="cv-ring-key"><i aria-hidden="true"/>Middle player, this game</p>}
    <ShowNumbers open={openNumbers} head={['Stat', ...series.map(item => item.name)]} rows={axes.map((axis, i) => [axis.label,
      ...series.map(({values}) => values[i].score === null ? '—' : `${number(values[i].score)} (${values[i].detail})`)])}/>
  </>;
}
