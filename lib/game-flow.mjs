import { elapsedGameSeconds } from './scoring-momentum.mjs';

export const periodName = n => n <= 4 ? 'Q'+n : 'OT'+(n-4);
export const periodEnd = n => Math.min(4,n)*600+Math.max(0,n-4)*300;

export function runningScores(teams, status) {
  if (teams.length !== 2 || !status || status.state === 'pre') return [];
  const [away, home] = teams;
  const points = [{time:0, away:0, home:0}];
  const period = status.period || Math.min(away.lines.length,home.lines.length);
  for (let i=0; i<period; i++) {
    const left=away.lines[i], right=home.lines[i];
    if (![left,right].every(n=>Number.isFinite(n)&&n>=0)) break;
    const active=i+1===period && status.state!=='post';
    const at=active ? elapsedGameSeconds(period,status.clock) : periodEnd(i+1);
    if (at===null) break;
    const previous=points[points.length-1];
    points.push({time:at,away:previous.away+left,home:previous.home+right});
  }
  return points;
}
