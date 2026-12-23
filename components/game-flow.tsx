import { periodName, periodEnd, runningScores } from '../lib/game-flow.mjs';
import { singleTeamColors } from '../lib/team-colors.mjs';
import type {TeamBranding} from './team-branding';

export function GameFlow({teams,status,branding}:{teams:any[];status:any;branding:TeamBranding}) {
  const points=runningScores(teams,status);
  if(points.length<2) return <small>Game flow awaits quarter scoring.</small>;
  const periods=Math.max(4,status.period || 0,points.length-1);
  const x=(time:number)=>10+350*time/periodEnd(periods);
  const max=Math.max(1,...points.flatMap(p=>[p.away,p.home]));
  const y=(score:number)=>100-84*score/max;
  const half=points.find(p=>p.time===1200);
  const last=points[points.length-1];
  return <figure className="running-score"><figcaption>Game flow · running score</figcaption>
    <svg fontFamily="Inter, system-ui, sans-serif" viewBox="0 0 384 125" role="img" aria-label={teams[0].team+' '+last.away+', '+teams[1].team+' '+last.home+' through the latest quarter scores'}>
      <path d="M10 100H360" stroke="#698295"/>
      {Array.from({length:periods},(_,i)=><g key={i}><line x1={x(periodEnd(i+1))} x2={x(periodEnd(i+1))} y1="10" y2="100" stroke="#526c80" strokeDasharray="2 4"/><text x={x(periodEnd(i+1))} y="119" textAnchor="middle">{periodName(i+1)}</text></g>)}
      {(['away','home'] as const).map((side,i)=><polyline key={side} points={points.map(p=>x(p.time)+','+y(p[side])).join(' ')} fill="none" stroke={singleTeamColors(branding.get(teams[i].team_id)?.color,null,'dark').color} strokeWidth="3" strokeDasharray={i?'6 4':undefined}/>)}
    </svg><small>{teams[0].team} solid · {teams[1].team} dashed{half?' · Half '+half.away+'–'+half.home:''}</small>
  </figure>
}
