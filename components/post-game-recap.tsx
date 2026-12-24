'use client';
import { useState } from 'react';
import { rateNumber } from '../lib/display.mjs';
import { periodName } from '../lib/game-flow.mjs';
import { LeadTracker } from './lead-tracker';
import { TeamComparison, number, percent } from './statpack';
import type { TeamBranding } from './team-branding';

type Props={recaps:Record<string,any>; branding:TeamBranding; context:ReadonlyMap<string,any>; overview:()=>void; allPlays:()=>void; select:(id:string)=>void; surface?:'light'|'dark'};
const factors=[
 ['eFG%','efg_pct'],['TS%','ts_pct'],['TOV%','tov_pct'],['OREB%','orb_pct'],['Pts / poss','ppp'],['Assists','ast'],['Turnovers','to'],['Bench pts','bench_points']
];
function rate(t:any){return 'ppp' in t ? t.ppp : Number.isFinite(t.ppg)&&t.poss_est>0?t.ppg/t.poss_est:null}
function duration(v:any){return Number.isFinite(v)?Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0'):'—'}
function scoreLabel(a:number,b:number,teams:any[]){return a===b?'Tied':teams[a>b?0:1].shortName+' by '+Math.abs(a-b)}
export function PostGameRecap({recaps,branding,context,overview,allPlays,select,surface='light'}:Props){
 const [selected,setSelected]=useState('');
 const entries=Object.entries(recaps);
 const r=(selected && recaps[selected]) || entries.at(-1)?.[1];
 if(!r)return <section className="panel"><h2>Post-game recap</h2><p>The first recap is available after Q1.</p><button onClick={overview}>Live overview</button></section>;
 const {teams,through,final,box}=r,[a,b]=teams;
 const color=(i:number)=>branding.get(teams[i].team_id)?.color || '#4f6d7a';
 const label=final?'Final · complete':'Through '+periodName(through);
 const periods=Array.from({length:through},(_,i)=>i);
 let margin:number|null=0;
 const margins=periods.map(i=>margin=margin!==null&&Number.isFinite(a.lines[i])&&Number.isFinite(b.lines[i])?margin+a.lines[i]-b.lines[i]:null);
 const last=margins.at(-1);
 const unavailable='Stats not captured for this quarter';
 const provenance=r.stats_source==='rebuilt'?'Rebuilt':r.stats_source==='score_only'?'Score only':null;
 return <section className="post-recap">
 <header className="recap-title">
 <h1>Post-game recap</h1><b className={final?'confirmed':''}>{label}{provenance?' · '+provenance:''}</b>
 {entries.length>1&&<label>Recap period <select value={recaps[selected]?selected:''} onChange={e=>setSelected(e.target.value)}>
   <option value="">Latest</option>
   {entries.map(([key,snapshot])=><option key={key} value={key}>{snapshot.final?'Final':'Through '+periodName(snapshot.through)}</option>)}
 </select></label>}
 {final&&<span>Confirmed by the scoreboard and summary.</span>}
 {r.scoreCorrected&&<span>Score corrected</span>}
 {r.minutesAsOf&&<span>Minutes as of {r.minutesAsOf}</span>}
 {!final&&<button onClick={overview}>Live overview</button>}
 </header>
 {r.stats_source==='score_only'&&<p className="warning" role="status">{unavailable}</p>}
 <section className="recap-score panel" aria-label="Recap score">{teams.map((t:any,i:number)=>{const ctx=context.get(t.team_id);return <div className={'recap-side side-'+i} key={t.team_id} style={{borderColor:color(i)}}><small>{[i?'Home':'Away',ctx?.conference,ctx?.overall].filter(Boolean).join(' · ')}</small><h2>{ctx?.rank?'#'+ctx.rank+' ':''}{t.shortName}</h2><strong>{number(t.ppg)}</strong></div>})}
 <div className="recap-splits"><b>{label}</b><div className="table-scroll"><table aria-label="Recap quarter scores"><thead><tr><th>Team</th>{periods.map(i=><th key={i}>{periodName(i+1)}</th>)}</tr></thead><tbody>{teams.map((t:any)=><tr key={t.team_id}><th>{t.team}</th>{periods.map(i=><td key={i}>{number(t.lines[i])}</td>)}</tr>)}</tbody></table></div></div></section>
 <h2>Storylines for the booth</h2><div className="recap-stories">
 <article className="panel"><small>Momentum</small><h3>{last==null?'Period scoring unavailable':scoreLabel(a.ppg,b.ppg,teams)}</h3><p>{through>=2&&margins[1]!=null?'Halftime: '+scoreLabel(a.lines[0]+a.lines[1],b.lines[0]+b.lines[1],teams)+'. ':''}{periodName(through)} scoring · {number(a.lines.at(-1))}–{number(b.lines.at(-1))}</p></article>
 {box&&<><article className="panel"><small>Ball security</small><h3>{Number.isFinite(a.to)&&Number.isFinite(b.to)?(a.to===b.to?'Even on turnovers':teams[a.to<b.to?0:1].shortName+' committed '+Math.abs(a.to-b.to)+' fewer turnovers'):'Turnover comparison unavailable'}</h3><p>{teams.map((t:any)=>t.team+' '+number(t.to)+' TO · '+percent(t.tov_pct)+' TOV%').join(' / ')}</p></article>
 <article className="panel"><small>Efficiency</small><h3>{rateNumber(rate(a))} vs {rateNumber(rate(b))} points per possession</h3><p>{teams.map((t:any)=>t.team+' '+number(t.poss_est)+' estimated possessions').join(' / ')}</p></article></>}</div>
 <div className="recap-columns"><section className="panel"><h2>Team comparison</h2><div className="recap-key">{teams.map((t:any,i:number)=><b key={t.team_id} style={{borderColor:color(i)}}>{t.team}</b>)}</div>{box?<>{factors.map(([name,key])=>{
 const vals=teams.map((t:any)=>key==='ppp'?rate(t):t[key]);const max=Math.max(0,...vals.filter(Number.isFinite));
 const cells=vals.map((v:any)=>key==='ppp'?rateNumber(v):key.endsWith('_pct')?percent(v):number(v));
 const better=vals.every(Number.isFinite)&&vals[0]!==vals[1]?((vals[0]>vals[1])!==['to','tov_pct'].includes(key)?0:1):-1;
 return <div className="recap-factor" key={key}>{[0,1].map(i=><div key={i} className={'factor-side f'+i}><span style={{fontWeight:better===i?800:400}}>{cells[i]}</span>{Number.isFinite(vals[i])&&<div className="track"><i style={{width:(max?100*vals[i]/max:0)+'%',background:color(i)}}/></div>}</div>)}<strong>{name}</strong></div>})}<p className="note">Bold marks the edge. Lower is better for turnovers and turnover rate.</p><details><summary>Show full box score</summary><TeamComparison teams={teams} branding={branding}/></details></>:<p>Box stats unavailable.</p>}</section>
 <section className="panel"><h2>Game flow</h2>{r.margin?<LeadTracker surface={surface} heading={false} series={r.margin} teams={teams} colors={Object.fromEntries(teams.map((t:{team_id:string},i:number)=>[t.team_id,branding.get(t.team_id)?.accent||color(i)]))}/>:<p className="note">{box?'Play-by-play isn’t available for the lead tracker.':unavailable}</p>}
 {box&&<table aria-label="Recap runs"><thead><tr><th>Runs</th>{teams.map((t:any)=><th key={t.team_id}>{t.team}</th>)}</tr></thead><tbody>{[['Longest run','longestRun'],['Largest lead','largestLead'],['Longest drought','longestDrought']].map(([name,k])=><tr key={k}><th>{name}</th>{teams.map((t:any)=>{const v=r.metrics?.[t.team_id]?.[k];return <td key={t.team_id}>{k==='longestDrought'?duration(v):v==null?'—':k==='longestRun'?v+'–0':v}</td>})}</tr>)}</tbody></table>}</section></div>
 {box&&<div className="recap-columns"><section><h2>Top performers</h2><div className="recap-stars">{teams.map((t:any,i:number)=>{const p=r.stars[i];return <article className="panel" style={{borderLeft:'5px solid '+color(i)}} key={t.team_id}><small>{t.team}{p?' · '+[p.position,number(p.min)+' MIN'].filter(Boolean).join(' · '):''}</small><h3>{p?.name??'Player totals unavailable'}</h3>{p&&<><div className="star-line">{[['PTS',number(p.ppg)],['REB',number(p.rpg)],['AST',number(p.apg)],['TS%',percent(p.ts_pct)],['USG%',number(p.usage)]].map(([l,v])=><div key={l}><b>{v}</b><small>{l}</small></div>)}</div>{r.stats_source!=='rebuilt'&&<button onClick={()=>select(p.id)}>Full line</button>}</>}</article>})}</div></section>
 <section className="panel"><h2>Last plays</h2><button onClick={allPlays}>Open play-by-play</button><ol className="recap-plays">{r.last.map((p:any)=><li key={p.id}><small>{periodName(p.period?.number)} {p.clock?.displayValue}</small><span>{p.text}</span><b>{number(p.awayScore)}–{number(p.homeScore)}</b></li>)}</ol>{!r.last.length&&<p>Play-by-play is unavailable.</p>}</section></div>}</section>
}
