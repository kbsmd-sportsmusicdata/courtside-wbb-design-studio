'use client';
import { usageForTeam } from '../lib/visuals/view.mjs';
import { visualColors } from './visuals/theme';
import { useVisualData } from './visuals/use-visual-data';
import { appPlayerId, visualPlayerId } from './visuals/player-ids';
import { UsageEfficiency } from './visuals/usage-efficiency';
import { useEffect, useState } from 'react';
import { number, percent } from './statpack';
import { TeamMark, type TeamBranding } from './team-branding';

type Props = {model:any; branding:TeamBranding; select:(id:string)=>void};
const metrics = [
 ['Effective FG%','efg_pct'],['True shooting','ts_pct'],['Rebounds','reb'],
 ['Offensive rebounds','oreb'],['Assists','ast'],['Turnovers (fewer is better)','to'],
 ['Steals','stl'],['Blocks','blk'],['Bench points','bench_points']
];
export function Leaders({model,branding,select,side}:{side:number}&Props) {
 const team=model.teams[side];
 if(!team) return null;
 const players=model.players.filter((p:any)=>p.team_id===team.team_id && p.ppg!=null).sort((a:any,b:any)=>b.ppg-a.ppg).slice(0,3);
 return <section className="panel leaders" style={{borderTop:'6px solid '+branding.get(team.team_id)?.color}}><TeamMark team={team} brand={branding.get(team.team_id)}/><h2>{team.shortName} leaders</h2>{players.map((p:any)=><button key={p.id} onClick={()=>select(p.id)}><strong>{p.name}</strong><b>{number(p.ppg)}</b><small>PTS · {number(p.rpg)} REB · {number(p.apg)} AST</small></button>)}</section>;
}
export function HeadToHead({model,score,boxUpdating,branding}:{model:any;score:any;boxUpdating:boolean;branding:TeamBranding}) {
 const [a,b]=(score?.teams??[]).map((team:any)=>({...model?.teams.find((box:any)=>box.team_id===team.team_id),...team}));
 if(!a||!b)return null;
 // The box is held back until it matches the score, so there may be nothing to compare yet.
 if(!model)return <section className="panel h2h"><h2>Head to head</h2><p className="note" role="status">{score.status.state==='pre'?'Box stats start at tip-off.':'Waiting for box stats that match the score.'}</p></section>;
 const ready=score.status.period>=2 || [a,b].some((t:any)=>t.poss_est>=15);
 return <section className="panel h2h"><h2>Head to head</h2>{boxUpdating&&<span className="warning" role="status">Updating</span>}<table><thead><tr><th className="h2h-value">{a.team}</th><th aria-label={a.team+' bar'}/><th className="h2h-stat">Stat</th><th aria-label={b.team+' bar'}/><th className="h2h-value">{b.team}</th></tr></thead><tbody>{metrics.map(([label,k])=>{
 const ratio=k.endsWith('_pct'), diff=(a[k]-b[k])*(ratio?100:1);
 const edge=ready && a[k]!=null && b[k]!=null && Math.abs(diff)>=(ratio?3:2) ? (diff*(k==='to'?-1:1)>0?a:b):null;
 // Bars are scaled within their own row. With either figure missing there is nothing to compare, so no bars.
 const both=a[k]!=null&&b[k]!=null;
 const most=Math.max(a[k],b[k]);
 const value=(t:any)=><td className={'h2h-value'+(edge===t?' edge':'')}>{ratio?percent(t[k]):number(t[k])}</td>;
 const bar=(t:any)=><td className="h2h-track">{both&&<span className={'h2h-bar'+(edge&&edge!==t?' trails':'')} aria-hidden="true" style={{width:(most>0?t[k]/most*100:0)+'%',background:branding.get(t.team_id)?.color}}/>}</td>;
 return <tr key={k}>{value(a)}{bar(a)}<th scope="row">{label}</th>{bar(b)}{value(b)}</tr>;
 })}</tbody></table></section>;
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
