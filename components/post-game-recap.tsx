'use client';
import { useState, type ReactNode } from 'react';
import { rateNumber } from '../lib/display.mjs';
import { periodName } from '../lib/game-flow.mjs';
import { momentum } from '../lib/momentum.mjs';
import { marginBreakdown } from '../lib/margin-parts.mjs';
import { exportTeams } from '../lib/export-image.mjs';
import { marginStats } from '../lib/margin.mjs';
import { trackerTiles } from '../lib/tracker-view.mjs';
import { singleTeamColors } from '../lib/team-colors.mjs';
import type { ExportRecord } from './export-button';
import { RecapMix, RecapPlayer } from './visuals/recap';
import { CompareRadar } from './visuals/compare-radar';
import { UsageEfficiency } from './visuals/usage-efficiency';
import { visualColors } from './visuals/theme';
import { MarginBreakdown } from './margin-breakdown';
import { MarginExport, TrackerExport } from './share-buttons';
import { LeadTracker } from './lead-tracker';
import { TeamComparison, number, percent } from './statpack';
import type { TeamBranding } from './team-branding';

type Props={recaps:Record<string,any>; branding:TeamBranding; context:ReadonlyMap<string,any>; overview:()=>void; allPlays:()=>void; select:(id:string)=>void; date:string; record:ExportRecord; surface?:'light'|'dark'; updating?:boolean; openQuarter?:number|null};
const factors=[
 ['eFG%','efg_pct'],['TS%','ts_pct'],['TOV%','tov_pct'],['OREB%','orb_pct'],['Pts / poss','ppp'],['Assists','ast'],['Turnovers','to']
];
// A quarter saved before Points by type has no other place for bench points.
const benchFactor=['Bench pts','bench_points'];
function rate(t:any){return 'ppp' in t ? t.ppp : Number.isFinite(t.ppg)&&t.poss_est>0?t.ppg/t.poss_est:null}
function duration(v:any){return Number.isFinite(v)?Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0'):'—'}
function Section({title,children}:{title:string;children:ReactNode}){
 return <section className="recap-section"><h2 className="recap-section-title">{title}</h2>{children}</section>;
}
export function PostGameRecap({recaps,branding,context,overview,allPlays,select,date,record,surface='light',updating=false,openQuarter=null}:Props){
 const [selected,setSelected]=useState('');
 const entries=Object.entries(recaps);
 const r=(selected && recaps[selected]) || entries.at(-1)?.[1];
 if(!r)return <section className="panel"><h2>Post-game recap</h2><p>The first recap is available after Q1.</p><button onClick={overview}>Live overview</button></section>;
 const {teams,through,final,box}=r;
 const color=(i:number)=>branding.get(teams[i].team_id)?.color || '#4f6d7a';
 const label=final?'Final · complete':'Through '+periodName(through);
 const periods=Array.from({length:through},(_,i)=>i);
 const unavailable='Stats not captured for this quarter';
 // Ball security and Efficiency stay hidden until they have headline rules.
 const shareTeams=exportTeams(teams,context,branding);
 const share={status:{state:final?'post':'in',period:through,clock:'0:00'},through:final?undefined:through,date,record};
 const colors=Object.fromEntries(shareTeams.map((t:{team_id:string})=>[t.team_id,singleTeamColors(branding.get(t.team_id)?.color,null,surface).color]));
 // Hidden before Q2; a snapshot with only a score says so instead.
 const breakdown=through>=2&&box?marginBreakdown(teams):null;
 const headline=momentum(r.margin,teams.map((t:{team_id:string})=>({...t,school:context.get(t.team_id)?.school})),{final});
 const provenance=r.stats_source==='rebuilt'?'Rebuilt':r.stats_source==='score_only'?'Score only':null;
 const tiles=trackerTiles(r.margin,teams) as Record<string,[string,string]|undefined>;
 const shownTiles=['largest','closest','changes','drought'].filter(tile=>tiles[tile]);
 const flow=box||Boolean(r.margin&&marginStats(r.margin,teams));
 const visuals=r.visuals;
 // A live snapshot is frozen once its break is over; a recounted or final one is remade on each poll.
 const canChange=final||r.stats_source!=='live'||through===openQuarter;
 const late=updating&&canChange&&r===entries.at(-1)?.[1];
 // Unclear lineups hide a quarter's player scores, which leaves these sections with nothing to show.
 const playerViews=visuals&&visuals.players.length>0&&!visuals.players.some((p:{scores:unknown})=>p.scores==='hidden');
 return <section className="post-recap" style={visualColors}>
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
 {r.pending&&<p className="warning" role="status">Updating: waiting for the box score to catch up with the score.</p>}
 {r.playersShort&&<p className="warning" role="status">Player stats aren’t shown for this quarter: the plays don’t credit every basket to a player.</p>}
 {r.stats_source==='score_only'&&<p className="warning" role="status">{unavailable}</p>}
 <section className="recap-score panel" aria-label="Recap score">{teams.map((t:any,i:number)=>{const ctx=context.get(t.team_id);return <div className={'recap-side side-'+i} key={t.team_id} style={{borderColor:color(i)}}><small>{[i?'Home':'Away',ctx?.conference,ctx?.overall].filter(Boolean).join(' · ')}</small><h2>{ctx?.rank?'#'+ctx.rank+' ':''}{t.shortName}</h2><strong>{number(t.ppg)}</strong></div>})}
 <div className="recap-splits"><b>{label}</b><div className="table-scroll"><table aria-label="Recap quarter scores"><thead><tr><th>Team</th>{periods.map(i=><th key={i}>{periodName(i+1)}</th>)}</tr></thead><tbody>{teams.map((t:any)=><tr key={t.team_id}><th>{t.team}</th>{periods.map(i=><td key={i}>{number(t.lines[i])}</td>)}</tr>)}</tbody></table></div></div></section>
 {headline&&<div className="recap-stories"><article className="panel recap-storyline"><h2>Storylines for the booth</h2><small>Momentum</small><h3>{headline}</h3></article></div>}
 {flow&&<Section title="How the game went"><div className="recap-row wide-first">
 <section className="panel recap-flow"><h2>Game flow</h2>{r.margin?<LeadTracker surface={surface} heading={false} tiles={[]} action={<TrackerExport series={r.margin} teams={shareTeams} {...share}/>} series={r.margin} teams={teams} colors={Object.fromEntries(teams.map((t:{team_id:string},i:number)=>[t.team_id,branding.get(t.team_id)?.accent||color(i)]))}/>:<p className="note">{box?'Play-by-play isn’t available for the lead tracker.':unavailable}</p>}</section>
 {(shownTiles.length>0||box)&&<section className="panel recap-numbers">{shownTiles.length>0&&<ul className="lead-tiles">{shownTiles.map(tile=><li key={tile}><strong>{tiles[tile]![0]}</strong><span>{tiles[tile]![1]}</span></li>)}</ul>}
 {box&&<table aria-label="Recap runs"><thead><tr><th>Runs</th>{teams.map((t:any)=><th key={t.team_id}>{t.team}</th>)}</tr></thead><tbody>{[['Longest run','longestRun'],['Largest lead','largestLead'],['Longest drought','longestDrought']].map(([name,k])=><tr key={k}><th>{name}</th>{teams.map((t:any)=>{const v=r.metrics?.[t.team_id]?.[k];return <td key={t.team_id}>{k==='longestDrought'?duration(v):v==null?'—':k==='longestRun'?v+'–0':v}</td>})}</tr>)}</tbody></table>}</section>}
 </div></Section>}
 {box&&<Section title="What made the difference"><div className="recap-row">
 <section className="panel"><h2>Team comparison</h2><div className="recap-key">{teams.map((t:any,i:number)=><b key={t.team_id} style={{borderColor:color(i)}}>{t.team}</b>)}</div><div className="recap-factors">{(visuals?factors:[...factors,benchFactor]).map(([name,key])=>{
 const vals=teams.map((t:any)=>key==='ppp'?rate(t):t[key]);const max=Math.max(0,...vals.filter(Number.isFinite));
 const cells=vals.map((v:any)=>key==='ppp'?rateNumber(v):key.endsWith('_pct')?percent(v):number(v));
 const better=vals.every(Number.isFinite)&&vals[0]!==vals[1]?((vals[0]>vals[1])!==['to','tov_pct'].includes(key)?0:1):-1;
 return <div className="recap-factor" key={key}>{[0,1].map(i=><div key={i} className={'factor-side f'+i}><span style={{fontWeight:better===i?800:400}}>{cells[i]}</span>{Number.isFinite(vals[i])&&<div className="track"><i style={{width:(max?100*vals[i]/max:0)+'%',background:color(i)}}/></div>}</div>)}<strong>{name}</strong></div>})}</div><p className="note">Bold marks the edge. Lower is better for turnovers and turnover rate.</p><details><summary>Show full box score</summary><TeamComparison teams={teams} branding={branding}/></details></section>
 {through>=2&&<section className="panel recap-margin">{breakdown?<MarginBreakdown foldMethod surface={surface} result={breakdown} colors={colors} asOf={final?'Final':'Through '+periodName(through)} action={<MarginExport result={breakdown} teams={shareTeams} {...share}/>}/>:<><h2>Where the margin came from</h2><p>{unavailable}</p></>}</section>}
 </div>
 {visuals&&<RecapMix data={visuals} branding={branding} updating={late}/>}
 </Section>}
 {box&&!r.playersShort&&<Section title="Who stood out"><div className="recap-row wide-second">
 <div className="recap-stars">{teams.map((t:any,i:number)=>{const p=r.stars[i];return <article className="panel" style={{borderLeft:'5px solid '+color(i)}} key={t.team_id}><small>{['Top performer',t.team,p?.position,p?number(p.min)+' MIN':null].filter(Boolean).join(' · ')}</small><h3>{p?.name??'Player totals unavailable'}</h3>{p&&<><div className="star-line">{[['PTS',number(p.ppg)],['REB',number(p.rpg)],['AST',number(p.apg)],['TS%',percent(p.ts_pct)],['USG%',number(p.usage)]].map(([l,v])=><div key={l}><b>{v}</b><small>{l}</small></div>)}</div>{r.stats_source!=='rebuilt'&&<button onClick={()=>select(p.id)}>Full line</button>}</>}</article>})}</div>
 {visuals&&<UsageEfficiency data={visuals} branding={branding} updating={late}/>}
 </div></Section>}
 {playerViews&&<>
 <Section title="Player close-up"><RecapPlayer data={visuals} branding={branding} surface={surface} updating={late}/></Section>
 <Section title="Compare two players"><div className="recap-compare"><CompareRadar data={visuals} branding={branding} surface={surface} updating={late} view="overall"/></div></Section>
 </>}
 {box&&<section className="panel recap-last" aria-label="Last plays"><details><summary>Last plays</summary><ol className="recap-plays">{r.last.map((p:any)=><li key={p.id}><small>{periodName(p.period?.number)} {p.clock?.displayValue}</small><span>{p.text}</span><b>{number(p.awayScore)}–{number(p.homeScore)}</b></li>)}</ol>{!r.last.length&&<p>Play-by-play is unavailable.</p>}</details><button onClick={allPlays}>Open play-by-play</button></section>}
 </section>
}
