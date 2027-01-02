'use client';
import { usageForTeam } from '../lib/visuals/view.mjs';
import { visualColors } from './visuals/theme';
import { useVisualData } from './visuals/use-visual-data';
import { appPlayerId, visualPlayerId } from './visuals/player-ids';
import { UsageEfficiency } from './visuals/usage-efficiency';
import { useEffect, useState } from 'react';
import type { Season } from '../hooks/use-season';
import { ordinal, perPossession } from '../lib/display.mjs';
import { monthDay } from '../lib/season.mjs';
import { number, percent } from './statpack';
import { TeamMark, type TeamBranding } from './team-branding';

type Props = {model:any; branding:TeamBranding; select:(id:string)=>void};
const metrics = [
 ['Effective FG%','efg_pct'],['True shooting','ts_pct'],['Rebounds','reb'],
 ['Offensive rebounds','oreb'],['Assists','ast'],['Turnovers (fewer is better)','to'],
 ['Steals','stl'],['Blocks','blk'],['Bench points','bench_points']
];
// Season and Last 5 compare rates, each with its D-I rank. `lower` marks the ones where less is better.
const seasonMetrics:[string,string,boolean?][] = [
 ['Points per possession','ppp'],['Points allowed per possession','opp_ppp',true],['Effective FG%','efg_pct'],
 ['3-point %','tp_pct'],['Turnover rate','tov_pct',true],['Offensive rebound %','orb_pct'],['Free throw rate','ft_rate']
];
const HEAD_VIEWS=['This game','Season','Last 5'];
export function Leaders({model,branding,select,side}:{side:number}&Props) {
 const team=model.teams[side];
 if(!team) return null;
 const players=model.players.filter((p:any)=>p.team_id===team.team_id && p.ppg!=null).sort((a:any,b:any)=>b.ppg-a.ppg).slice(0,3);
 return <section className="panel leaders" style={{borderTop:'6px solid '+branding.get(team.team_id)?.color}}><TeamMark team={team} brand={branding.get(team.team_id)}/><h2>{team.shortName} leaders</h2>{players.map((p:any)=><button key={p.id} onClick={()=>select(p.id)}><strong>{p.name}</strong><b>{number(p.ppg)}</b><small>PTS · {number(p.rpg)} REB · {number(p.apg)} AST</small></button>)}</section>;
}
export function HeadToHead({model,score,boxUpdating,branding,season,view,onView}:{model:any;score:any;boxUpdating:boolean;branding:TeamBranding;season?:Season;view?:string|null;onView?:(view:string)=>void}) {
 const [a,b]=(score?.teams??[]).map((team:any)=>({...model?.teams.find((box:any)=>box.team_id===team.team_id),...team}));
 if(!a||!b)return null;
 // With no season file the card is this game alone. Before tip-off it opens on Season, until the reader picks a view.
 const data=season?.status==='loaded'?season.data:null;
 const pre=score.status.state==='pre';
 const shown=data?view??(pre?'Season':'This game'):'This game';
 const switcher=data&&<div className="cv-switch" role="group" aria-label="Head to head view">{HEAD_VIEWS.map(name=><button type="button" key={name} aria-pressed={name===shown} onClick={()=>onView?.(name)}>{name}</button>)}</div>;
 const head=<><h2>Head to head</h2>{switcher}</>;
 // The two teams' last counted games, named apart when they differ.
 const dates=[a,b].map(t=>({team:t.team,day:data?.teams[t.team_id]?.through}));
 const through=dates[0].day&&dates[0].day===dates[1].day?'through '+monthDay(dates[0].day):'through '+dates.map(({team,day})=>(day?monthDay(day):'—')+' ('+team+')').join(' and ');
 // One row: each side's bar is scaled within it. With either figure missing there is nothing to compare, so no bars.
 const row=(key:string,label:React.ReactNode,values:(number|null|undefined)[],edge:number|null,cell:(value:number|null|undefined,side:number)=>React.ReactNode)=>{
  const [x,y]=values, both=x!=null&&y!=null, most=both?Math.max(x,y):0;
  const value=(side:number)=><td className={'h2h-value'+(edge===side?' edge':'')}>{cell(values[side],side)}</td>;
  const bar=(side:number)=>{const t=[a,b][side];return <td className="h2h-track">{both&&<span className={'h2h-bar'+(edge!==null&&edge!==side?' trails':'')} aria-hidden="true" style={{width:(most>0?values[side]!/most*100:0)+'%',background:branding.get(t.team_id)?.color}}/>}</td>;};
  return <tr key={key}>{value(0)}{bar(0)}<th scope="row">{label}</th>{bar(1)}{value(1)}</tr>;
 };
 const grid=(rows:React.ReactNode)=><table><thead><tr><th className="h2h-value">{a.team}</th><th aria-label={a.team+' bar'}/><th className="h2h-stat">Stat</th><th aria-label={b.team+' bar'}/><th className="h2h-value">{b.team}</th></tr></thead><tbody>{rows}</tbody></table>;

 if(data&&shown!=='This game'){
  const recent=shown==='Last 5';
  const sides=[a,b].map(t=>{const own=data.teams[t.team_id];return {stats:recent?own?.last5:own?.season,ranks:recent?own?.last5_rank:own?.rank};});
  return <section className="panel h2h">{head}{grid(seasonMetrics.map(([label,key,lower])=>{
   const possession=key.endsWith('ppp'), values=sides.map(side=>side.stats?.[key]);
   const [x,y]=values, gap=x!=null&&y!=null?x-y:0;
   // Bold only a real gap: 3 percentage points, or 0.05 points per possession.
   const edge=Math.abs(gap)>=(possession?.05:.03)-1e-9?((lower?-gap:gap)>0?0:1):null;
   return row(key,<>{label}{lower&&<small>(lower is better)</small>}</>,values,edge,
    (value,side)=><>{(possession?perPossession:percent)(value as number)}<small>{ordinal(sides[side].ranks?.[key])}</small></>);
  }))}<p className="note">{recent?`Each team’s last 5 games, ${through}.`:`Season ${through}.`} D-I games only. Ranks are out of {data.d1_teams} D-I teams.{recent&&sides.some(side=>!side.stats)?' Last 5 needs 5 D-I games.':''}</p></section>;
 }

 // The box is held back until it matches the score, so there may be nothing to compare yet.
 if(!model)return <section className="panel h2h">{head}<p className="note" role="status">{pre?'Box stats start at tip-off.':'Waiting for box stats that match the score.'}</p></section>;
 const ready=score.status.period>=2 || [a,b].some((t:any)=>t.poss_est>=15);
 // A half's totals beside a full game's average would mislead, so the counts get theirs only at Final.
 const seasonUnder=(key:string)=>data&&(score.status.state==='post'||key.endsWith('_pct'));
 return <section className="panel h2h">{head}{boxUpdating&&<span className="warning" role="status">Updating</span>}{grid(metrics.map(([label,k])=>{
  const ratio=k.endsWith('_pct'), diff=(a[k]-b[k])*(ratio?100:1);
  const edge=ready && a[k]!=null && b[k]!=null && Math.abs(diff)>=(ratio?3:2) ? (diff*(k==='to'?-1:1)>0?0:1):null;
  return row(k,label,[a[k],b[k]],edge,(value,side)=>{
   const average=seasonUnder(k)?data!.teams[[a,b][side].team_id]?.season?.[k]:undefined;
   return <>{ratio?percent(value as number):number(value as number)}{average!==undefined&&<small><span>Season </span>{ratio?percent(average):number(average)}</small>}</>;
  });
 }))}{data&&<p className="note">Season averages {through}. D-I games only.</p>}</section>;
}
export type Sorting={sort:string;ascending:boolean;filter:string};
export const SORTING:Sorting={sort:'ppg',ascending:false,filter:''};
export function PlayerExplorer({model,branding,select,view,summary,updating,selectedId,sorting,onSorting}:{sorting?:Sorting;onSorting?:(next:Sorting)=>void;view:string;summary?:unknown;updating?:boolean;selectedId?:string}&Props) {
 // A screen that swaps this table out holds the sorting, so it is still there on the way back.
 const [own,setOwn]=useState(SORTING);
 const {sort,ascending,filter}=sorting??own;
 const change=(next:Partial<Sorting>)=>(onSorting??setOwn)({sort,ascending,filter,...next});
 const cols=[['MIN','min'],['PTS','ppg'],['REB','rpg'],['AST','apg'],['TO','to'],['PF','pf'],['STL','stl'],['BLK','blk'],['TS%','ts_pct'],['USG%','usage']];
 const rows=model.players.filter((p:any)=>p.participation!=='dnp'&&(!filter||p.team_id===filter)).sort((a:any,b:any)=>a[sort]==null?1:b[sort]==null?-1:(ascending?1:-1)*(a[sort]-b[sort]));
 const data=useVisualData(model,summary);
 const teamSelect=<select aria-label="Filter players by team" value={filter} onChange={e=>change({filter:e.target.value})}><option value="">Both teams</option>{model.teams.map((t:any)=><option key={t.team_id} value={t.team_id}>{data?.teams.find(team=>team.team_id===t.team_id)?.school??t.shortName}</option>)}</select>;
 if(view==='Usage map')return <div className="cv-screen cv-rows" style={visualColors}><div className="section-heading">{teamSelect}</div>
  {data?.usage?<UsageEfficiency data={{teams:data.teams,usage:usageForTeam(data.usage,filter)}} branding={branding} updating={updating} selectedId={selectedId?visualPlayerId(model,selectedId):undefined} onSelect={athlete=>select(appPlayerId(model,athlete))}/>:<p className="note">The usage chart starts after tip-off.</p>}</div>;
 return <section className="panel"><div className="section-heading"><h2>Combined player box</h2>{teamSelect}</div><div className="table-scroll"><table><thead><tr><th>Player</th>{cols.map(([title,k])=><th key={k} aria-sort={sort===k?(ascending?'ascending':'descending'):undefined}><button onClick={()=>change({sort:k,ascending:sort===k?!ascending:false})}>{title}{sort===k?(ascending?' ↑':' ↓'):''}</button></th>)}</tr></thead><tbody>{rows.map((p:any)=><tr key={p.id}><th><button className="text-button" onClick={()=>select(p.id)}>{p.name}</button><small>{p.team} · {p.position}</small></th>{cols.map(([,k])=><td key={k}>{k==='ts_pct'?percent(p[k]):number(p[k])}</td>)}</tr>)}</tbody></table></div></section>
}
export function BroadcastLines({lines}:{lines:{key:string;label:string;text:string}[]}) {
 const [copied,setCopied]=useState({key:'',failed:false});
 useEffect(()=>{if(!copied.key)return;const timer=setTimeout(()=>setCopied({key:'',failed:false}),2000);return()=>clearTimeout(timer);},[copied]);
 if(!lines.length)return null;
 async function copy(key:string,text:string){try{await navigator.clipboard.writeText(text);setCopied({key,failed:false})}catch{setCopied({key,failed:true})}}
 return <section className="panel calls"><h2>On-air lines</h2><p className="sr-only" role="status">{!copied.key?'':copied.failed?'Couldn’t copy. Select the line to copy it.':'Line copied'}</p><ul>{lines.map(line=><li key={line.key}><small>{line.label}</small><span>{line.text}</span>
  <button type="button" aria-label={'Copy the '+line.label.toLowerCase()+' line'} onClick={()=>copy(line.key,line.text)}>{copied.key!==line.key?'Copy':copied.failed?'Select to copy':'Copied'}</button></li>)}</ul></section>
}
