'use client';
import { useState } from 'react';
import { number, percent } from './statpack';
import { TeamMark, type TeamBranding } from './team-branding';

type Props = {model:any; branding:TeamBranding; select:(id:string)=>void};
const metrics = [
 ['Points','ppg'],['Effective FG%','efg_pct'],['True shooting','ts_pct'],['Rebounds','reb'],
 ['Offensive rebounds','oreb'],['Assists','ast'],['Turnovers','to'],['Turnover rate','tov_pct'],
 ['Steals','stl'],['Blocks','blk'],['Bench points','bench_points'],['Est. possessions','poss_est']
];
export function Leaders({model,branding,select,side}:{side:number}&Props) {
 const team=model.teams[side];
 if(!team) return null;
 const players=model.players.filter((p:any)=>p.team_id===team.team_id && p.ppg!=null).sort((a:any,b:any)=>b.ppg-a.ppg).slice(0,3);
 return <section className="panel leaders" style={{borderTop:'6px solid '+branding.get(team.team_id)?.color}}><TeamMark team={team} brand={branding.get(team.team_id)}/><h2>{team.shortName} leaders</h2>{players.map((p:any)=><button key={p.id} onClick={()=>select(p.id)}><strong>{p.name}</strong><b>{number(p.ppg)}</b><small>PTS · {number(p.rpg)} REB · {number(p.apg)} AST</small></button>)}</section>;
}
export function HeadToHead({model,branding}:{model:any;branding:TeamBranding}) {
 const [a,b]=model.teams;
 if(!a||!b)return null;
 const ready=model.status.period>=2 || model.teams.some((t:any)=>t.poss_est>=15);
 return <section className="panel h2h"><h2>Head to head</h2><table><thead><tr><th>{a.team}</th><th>Stat</th><th>{b.team}</th></tr></thead><tbody>{metrics.map(([label,k])=>{
 const ratio=k.endsWith('_pct'), diff=(a[k]-b[k])*(ratio?100:1);
 const edge=ready && a[k]!=null && b[k]!=null && k!=='poss_est' && Math.abs(diff)>=(ratio?3:2) ? (diff*(k==='to'||k==='tov_pct'?-1:1)>0?a:b):null;
 function cell(t:any){return <td className={edge===t?'edge':''} style={edge===t?{backgroundColor:branding.get(t.team_id)?.color,color:branding.get(t.team_id)?.ink,borderBottomColor:branding.get(t.team_id)?.accent}:undefined}>{ratio?percent(t[k]):number(t[k],k==='poss_est'?1:0)}</td>}
 return <tr key={k}>{cell(a)}<th scope="row">{label}</th>{cell(b)}</tr>;
 })}</tbody></table></section>;
}
export function PlayerExplorer({model,branding,select,view}:{view:string}&Props) {
 const [sort,setSort]=useState('ppg'), [ascending,setAscending]=useState(false),[filter,setFilter]=useState('');
 const cols=[['MIN','min'],['PTS','ppg'],['REB','rpg'],['AST','apg'],['TO','to'],['PF','pf'],['STL','stl'],['BLK','blk'],['TS%','ts_pct'],['USG%','usage']];
 const rows=model.players.filter((p:any)=>p.participation!=='dnp'&&(!filter||p.team_id===filter)).sort((a:any,b:any)=>a[sort]==null?1:b[sort]==null?-1:(ascending?1:-1)*(a[sort]-b[sort]));
 const points=rows.filter((p:any)=>p.min>=10&&p.usage!=null&&p.ts_pct!=null);
 const xmax=Math.max(40,...points.map((p:any)=>Math.ceil(p.usage/10)*10)), ymax=Math.max(100,...points.map((p:any)=>Math.ceil(10*p.ts_pct)*10));
 return <section className="panel"><div className="section-heading"><h2>{view==='Usage map'?'Usage × efficiency':'Combined player box'}</h2><select aria-label="Filter players by team" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Both teams</option>{model.teams.map((t:any)=><option key={t.team_id} value={t.team_id}>{t.shortName}</option>)}</select></div>{view==='Usage map'?<>
 <p className="note">True shooting % · {model.teams[0]?.team} circles / {model.teams[1]?.team} diamonds</p>
 <svg viewBox="0 0 640 238" role="group" aria-label="Player usage versus true shooting"><rect x="42" y="12" width="570" height="180" fill="#f4f7f7"/>{[0,0.5,1].map(f=><g key={f}><text x="4" y={195-f*180}>{Math.round(ymax*f)}%</text><path d={'M42 '+(192-f*180)+'h570'} stroke="#bbc8cc"/><text x={38+f*558} y="213">{Math.round(xmax*f)}%</text></g>)}<text x="280" y="234">Usage rate</text>{points.map((p:any)=>{
 const x=42+570*p.usage/xmax,y=192-180*p.ts_pct*100/ymax,r=4+Math.min(5,p.min/8),color=branding.get(p.team_id)?.accent||'#4f6d7a';
 return <g key={p.id} role="button" tabIndex={0} aria-label={p.name+' '+number(p.usage,1)+'% usage, '+percent(p.ts_pct)+' true shooting'} onClick={()=>select(p.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(p.id)}}}><title>{p.name} · {percent(p.ts_pct)} TS</title>{p.team_id===model.teams[0].team_id?<circle cx={x} cy={y} r={r} fill={color}/>:<rect x={x-r} y={y-r} width={2*r} height={2*r} fill={color} transform={'rotate(45 '+x+' '+y+')'}/>}</g>;
 })}</svg><p className="note">{points.length?'Select a mark for the player spotlight. Size reflects minutes played.':'Waiting for players with 10+ minutes and both rates available.'}</p></>:<div className="table-scroll"><table><thead><tr><th>Player</th>{cols.map(([title,k])=><th key={k} aria-sort={sort===k?(ascending?'ascending':'descending'):undefined}><button onClick={()=>{setAscending(sort===k?!ascending:false);setSort(k)}}>{title}{sort===k?(ascending?' ↑':' ↓'):''}</button></th>)}</tr></thead><tbody>{rows.map((p:any)=><tr key={p.id}><th><button className="text-button" onClick={()=>select(p.id)}>{p.name}</button><small>{p.team} · {p.position}</small></th>{cols.map(([,k])=><td key={k}>{k==='ts_pct'?percent(p[k]):number(p[k],k==='usage'||k==='min'?1:0)}</td>)}</tr>)}</tbody></table></div>}</section>
}
export function Recap({model,final}:{model:any;final:boolean}) {
 const [a,b]=model.teams;if(!a||!b)return null;
 const through=final?Math.min(a.lines.length,b.lines.length):Math.max(0,(model.status.period||1)-(model.status.phase==='halftime'||/halftime|end of/i.test(model.status.detail||'')?0:1));
 const periods=Array.from({length:through},(_,i)=>i).filter(i=>a.lines[i]!=null&&b.lines[i]!=null);
 let margin=0;
 return <section className="panel recap"><h2>{final?'Post-game recap':'Period recap'}</h2><p>{final?a.shortName+' '+number(a.ppg)+' · '+b.shortName+' '+number(b.ppg):'Completed periods only'}</p><div className="flow">{periods.map(i=>{margin+=a.lines[i]-b.lines[i];return <div key={i}><small>{i<4?'Q'+(i+1):'OT'+(i-3)}</small><strong>{a.lines[i]} – {b.lines[i]}</strong><span>{margin===0?'Tied':(margin>0?a.team:b.team)+' by '+Math.abs(margin)}</span></div>})}</div>{!periods.length&&<p>Quarter scoring appears after the first completed period.</p>}</section>
}

export function BroadcastLines({model}:{model:any}) {
 const [copied,setCopied]=useState('');
 const top=[...model.players].filter(p=>p.ppg!=null).sort((a,b)=>b.ppg-a.ppg)[0];
 const lines=model.teams.filter((t:any)=>t.ppg!=null).map((t:any)=>({name:t.shortName,line:t.shortName+' · '+number(t.ppg)+' points, '+number(t.reb)+' rebounds, '+number(t.ast)+' assists.'}));
 if(top)lines.push({name:top.name,line:top.name+' · '+number(top.ppg)+' PTS · '+number(top.rpg)+' REB · '+number(top.apg)+' AST.'});
 async function copy(line:string){try{await navigator.clipboard.writeText(line);setCopied('Copied to clipboard.')}catch{setCopied('Select the text to copy it manually.')}}
 return <section className="panel calls"><h2>On-air lines</h2><div>{lines.map((row:any)=><button key={row.name} onClick={()=>copy(row.line)}><small>{row.name}</small>{row.line}</button>)}</div><span role="status">{copied}</span></section>
}
