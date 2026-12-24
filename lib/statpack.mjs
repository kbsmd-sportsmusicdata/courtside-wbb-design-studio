import { latestWinProbability } from './booth.mjs';
import { remainingGameSeconds, scoringMomentum } from './scoring-momentum.mjs';
import { playerParticipation } from './player-participation.mjs';
import { gameScore } from './player-spotlight.mjs';

export const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
// Match Python round(float, n): round the exact binary float, ties to even.
const round=(v,n=4)=>{
 if(v===null||!Number.isFinite(v))return null;
 const bits=new DataView(new ArrayBuffer(8));bits.setFloat64(0,Math.abs(v));const raw=bits.getBigUint64(0),exp=Number((raw>>52n)&2047n),mant=(raw&((1n<<52n)-1n))+(exp?1n<<52n:0n),power=(exp||1)-1023-52;
 let a=mant*10n**BigInt(n),b=1n;if(power>=0)a<<=BigInt(power);else b<<=BigInt(-power);
 let q=a/b;const r=a%b;if(r*2n>b||(r*2n===b&&q%2n===1n))q++;
 return Math.sign(v)*Number(q)/10**n;
};
const ratio=(a,b)=>a===null||!b?null:round(a/b);
const sum=(...a)=>a.some(v=>v===null)?null:a.reduce((s,v)=>s+v,0);
const mul=(a,b)=>a===null||b===null?null:a*b;
const pair=v=>{const m=String(v??'').match(/^\s*(\d+)\s*-\s*(\d+)/);return m?[+m[1],+m[2]]:[null,null];};
const mins=v=>String(v??'').includes(':')?String(v).split(':').reduce((m,s,i)=>m+Number(s)/(i?60:1),0):num(v);
export function gameStatus(comp={}) {
 const s=comp.status??{}, t=s.type??{}, detail=t.shortDetail||t.detail||'', m=detail.match(/(\d+:\d+)\s*-\s*(\d+)/);
 return {state:t.state??'pre',name:t.name??'',completed:!!t.completed,detail,period:num(s.period)||num(m?.[2])||Math.max(0,...(comp.competitors??[]).map(c=>c.linescores?.length??0)),clock:s.displayClock||m?.[1]||''};
}
export function competitionTeams(comp={}) {
 return (comp.competitors??[]).map(c=>({team_id:String(c.team?.id),team:c.team?.abbreviation??'',name:c.team?.displayName??'',shortName:c.team?.shortDisplayName??c.team?.location??c.team?.displayName??'',home_away:c.homeAway,ppg:num(c.score),lines:(c.linescores??[]).map(l=>num(l.displayValue??l.value))})).sort((a,b)=>a.home_away==='away'?-1:b.home_away==='away'?1:0);
}
export function reconcilePlays(previous=[],incoming=[]) {
 const old=new Map(previous.filter(p=>p.id!=null).map(p=>[String(p.id),p]));
 const now=new Map(incoming.filter(p=>p.id!=null).map(p=>[String(p.id),p]));
 const added=[],changed=[],removed=[];
 for(const [id,p] of now) {if(!old.has(id))added.push(p);else if(stable(old.get(id))!==stable(p))changed.push(p);}
 for(const [id,p] of old)if(!now.has(id))removed.push(p);
 // IDs remain strings: ESPN's 18-digit play IDs exceed safe integer precision.
 return {plays:[...now.values()],added,changed,removed,duplicates:incoming.length-now.size};
}
function stable(v) {return JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,k)=>(o[k]=x[k],o),{}):x);}
export function chronological(plays) {
 const seconds=p=>remainingGameSeconds(p.clock?.displayValue)??0;
 return [...plays].sort((a,b)=>(a.period?.number??0)-(b.period?.number??0)||seconds(b)-seconds(a));
}
export function playInsights(plays,teamIds=[], game) {
 const tallies={},get=id=>tallies[id]??=( {q1_points:0,half_assists:0,q1_rebounds:0} );
 const ordered=chronological(plays);
 for(const p of ordered) {
  const q=p.period?.number??0,parts=(p.participants??[]).map(x=>x.athlete?.id).filter(Boolean),type=p.type?.text??'';
  if(p.scoringPlay&&num(p.scoreValue)>0) {
   if(q===1&&parts[0])get(parts[0]).q1_points+=num(p.scoreValue);
   if(q>0&&q<=2&&p.shootingPlay&&parts[1]&&!/free ?throw/i.test(type))get(parts[1]).half_assists++;
  }
  if(q===1&&parts[0]&&/rebound/i.test(type)&&!/dead ?ball/i.test(type))get(parts[0]).q1_rebounds++;
 }
 return {tallies,...scoringMomentum(ordered,game?.teams??teamIds.map(team_id=>({team_id})),game?.status)};
}
function trueShotAttempts(fga, fta) {
 return sum(fga, mul(.44, fta));
}
export function trueShooting(pts, fga, fta) {
 return ratio(pts, mul(2, trueShotAttempts(fga, fta)));
}
export function teamRates({ppg,fgm,fga,tpm,tpa,fta,oreb,to}, opponentDreb) {
 const den=sum(fga,mul(.475,fta),to);
 return {
  efg_pct: ratio(sum(fgm,mul(.5,tpm)),fga), ts_pct: trueShooting(ppg,fga,fta),
  ft_rate: ratio(fta,fga), three_pa_rate: ratio(tpa,fga), pct_points_3p: ratio(mul(3,tpm),ppg),
  tov_pct: ratio(to,den), orb_pct: ratio(oreb,sum(oreb,opponentDreb)),
  poss_est: round(sum(den,oreb===null?null:-oreb),1),
 };
}
export function adaptSummary(j) {
 const comp=j.header?.competitions?.[0]??{},meta=competitionTeams(comp),raw=new Map((j.boxscore?.teams??[]).map(t=>[String(t.team.id),Object.fromEntries((t.statistics??[]).map(s=>[s.name,s.displayValue]))]));
 const teams=meta.map(c=>{
  const m=raw.get(c.team_id)??{},opp=meta.find(t=>t.team_id!==c.team_id),om=raw.get(opp?.team_id)??{},[fgm,fga]=pair(m['fieldGoalsMade-fieldGoalsAttempted']),[tpm,tpa]=pair(m['threePointFieldGoalsMade-threePointFieldGoalsAttempted']),[ftm,fta]=pair(m['freeThrowsMade-freeThrowsAttempted']);
  const oreb=num(m.offensiveRebounds),to=num(m.totalTurnovers)??num(m.turnovers);
  return {...c,allowed_ppg:opp?.ppg??null,pitp_pg:num(m.pointsInPaint),fast_break_pg:num(m.fastBreakPoints),points_off_turnovers_pg:num(m.turnoverPoints),...teamRates({ppg:c.ppg,fgm,fga,tpm,tpa,fta,oreb,to},num(om.defensiveRebounds)),fgm,fga,tpm,tpa,ftm,fta,oreb,dreb:num(m.defensiveRebounds),reb:num(m.totalRebounds),ast:num(m.assists),to,stl:num(m.steals),blk:num(m.blocks),pf:num(m.fouls),largest_lead:num(m.largestLead),lead_changes:num(m.leadChanges)};
 });
 const boxScorePlayers=[];
 const benchPointsByTeam=new Map();
 const {plays}=reconcilePlays([],j.plays??[]);
 const entered=new Set(plays.filter(play=>play.type?.text==='Substitution'&&/\bsubbing in\b/i.test(play.text??'')).flatMap(play=>
  (play.participants??[]).filter(entry=>entry.athlete?.id!=null).map(entry=>`${play.team?.id}:${entry.athlete.id}`)));
 for(const grp of j.boxscore?.players??[]) {
  const tid=String(grp.team.id),t=teams.find(t=>t.team_id===tid),stat=grp.statistics?.[0]??{},keys=stat.keys??[],rows=(stat.athletes??[]).map(a=>({a,s:Object.fromEntries(keys.map((k,i)=>[k,a.stats?.[i]]))})),teamMin=keys.includes('minutes')?rows.reduce((v,r)=>v+(r.a.didNotPlay?0:mins(r.s.minutes)??0),0):null;
  for(const {a,s} of rows) {
   const [fgm,fga]=pair(s['fieldGoalsMade-fieldGoalsAttempted']),[tpm,tpa]=pair(s['threePointFieldGoalsMade-threePointFieldGoalsAttempted']),[ftm,fta]=pair(s['freeThrowsMade-freeThrowsAttempted']),min=mins(s.minutes),pts=num(s.points),to=num(s.turnovers),ud=mul(min,sum(t?.fga??null,mul(.44,t?.fta??null),t?.to??null));
   const id=`${tid}:${a.athlete.id}`;
   const participation=playerParticipation(a,min,entered.has(id));
   const counts = {rpg:num(s.rebounds),apg:num(s.assists),oreb:num(s.offensiveRebounds),dreb:num(s.defensiveRebounds),stl:num(s.steals),blk:num(s.blocks),to,pf:num(s.fouls)};
   const game_score = gameScore({pts,fgm,fga,ftm,fta,oreb:counts.oreb,dreb:counts.dreb,stl:counts.stl,ast:counts.apg,blk:counts.blk,pf:counts.pf,tov:to});
   boxScorePlayers.push({id,athlete_id:String(a.athlete.id),team_id:tid,team:t?.team??'',name:a.athlete.displayName??'',jersey:a.athlete.jersey??'',position:a.athlete.position?.abbreviation||a.athlete.position?.displayName||a.athlete.position?.name||'',starter:!!a.starter,didNotPlay:!!a.didNotPlay,participation,min:round(min,1),ppg:pts,game_score,trueShotAttempts:trueShotAttempts(fga,fta),ts_pct:trueShooting(pts,fga,fta),usage:ud&&teamMin!==null?round(100*sum(fga,mul(.44,fta),to)*(teamMin/5)/ud,1):null,fg:fgm===null?'—':`${fgm}-${fga}`,tp:tpm===null?'—':`${tpm}-${tpa}`,ft:ftm===null?'—':`${ftm}-${fta}`,...counts});
  }
  const participants = boxScorePlayers.filter(player => player.team_id === tid && player.participation !== 'dnp');
  const starters = participants.filter(player => player.starter);
  const boxPoints = num(stat.totals?.[keys.indexOf('points')]) ?? t?.ppg;
  const pointsComplete = starters.length === 5 && participants.every(player => player.ppg !== null && Number.isInteger(player.ppg) && player.ppg >= 0);
  if (pointsComplete && participants.reduce((total, player) => total + player.ppg, 0) === boxPoints) {
   benchPointsByTeam.set(tid, participants.reduce((total, player) => total + (player.starter ? 0 : player.ppg), 0));
  }
 }
 const players=boxScorePlayers.filter(player=>!player.didNotPlay);
 const status=gameStatus(comp);
 return {eventId:String(j.header?.id??''),date:comp.date,status,winProbability:latestWinProbability(j.winprobability),teams:teams.map(team=>({...team,bench_points:benchPointsByTeam.get(team.team_id)??null})),players,boxScorePlayers,plays,insights:playInsights(plays,[],{teams,status})};
}
