import { chronological, playInsights } from './statpack.mjs';
import { remainingGameSeconds } from './scoring-momentum.mjs';

export function periodRecap(model, confirmed, saved) {
  if (!model || model.teams.length !== 2 || model.status.state === 'pre') return null;
  const {period,state,detail,clock}=model.status;
  const final=confirmed && state==='post';
  const breakTime=/half.?time|end (?:of |q|ot|\d)/i.test(detail) || remainingGameSeconds(clock)===0;
  const through=final || breakTime || state==='post' ? period : period-1;
  if (!(through>0)) return null;
  const lines=model.teams.map(t=>t.lines.slice(0,through));
  const sums=lines.map(row=>row.length===through && row.every(Number.isFinite) ? row.reduce((a,b)=>a+b,0) : null);
  const matched=model.teams.every((t,i)=>sums[i]!=null && sums[i]===t.ppg);
  const box=final || (state==='in' && breakTime && matched && model.plays.every(p=>!(p.period?.number>through)));
  if (!box && saved?.eventId===model.eventId && saved.through===through && saved.box && !saved.final && saved.teams.every((t,i)=>t.ppg===sums[i])) return saved;
  const teams=model.teams.map((t,i)=>box?{...t,lines:lines[i]}:{team:t.team,team_id:t.team_id,shortName:t.shortName,lines:lines[i],ppg:sums[i]});
  const plays=chronological(model.plays.filter(p=>final || (p.period?.number>0 && p.period.number<=through)));
  const metrics=box?model.insights.teamMetrics:playInsights(plays,[],{teams,status:{period:through,clock:'0:00',state:'in'}}).teamMetrics;
  const stars=teams.map(t=>box ? model.players.filter(p=>p.team_id===t.team_id && Number.isFinite(p.ppg)).sort((a,b)=>b.ppg-a.ppg || (b.apg??0)-(a.apg??0))[0]??null : null);
  return {eventId:model.eventId,through,final,box,teams,stars,metrics,count:plays.length,last:plays.slice(-5).reverse()};
}
