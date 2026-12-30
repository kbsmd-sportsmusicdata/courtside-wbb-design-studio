import { number } from '../../lib/display.mjs';
import { Card, ShowNumbers } from './card';
import { picked, type PlayerProps } from './player';

const STATS = [['TS%', 'ts_pct'], ['AST%', 'ast_pct'], ['Low TOV%', 'tov_pct'], ['RIM%', 'rim_pct'], ['DREB%', 'dreb_pct']] as const;

export function ScoreBars({data, playerId, updating}: PlayerProps) {
  const player = data && picked(data, playerId);
  if (!data || !player || player.scores === 'hidden') return null;
  const scores = data.scoresStarted ? player.scores : null;
  if (!scores) return <Card title="Standing in this game" updating={updating}>
    <p className="cv-empty">{data.scoresStarted ? 'Not enough minutes yet' : 'Scores start in Q2'}</p>
  </Card>;
  return <Card title="Standing in this game" updating={updating}>
    <ul className="cv-scores">{STATS.map(([label, key]) => {
      const score = scores[key] ?? null;
      return <li key={key}>
        <span>{label}</span><b>{number(score)}</b>
        <div className="cv-score-track" aria-hidden="true">
          {score !== null && <i className="cv-score-fill" style={{width: `${score}%`}}/>}</div>
      </li>;
    })}</ul>
    <p className="cv-note">Compared with players in this game. Out of 100, not percentages. 50 is the middle player.</p>
    <ShowNumbers head={['Stat', 'Out of 100']} rows={STATS.map(([label, key]) => [label, number(scores[key] ?? null)])}/>
  </Card>;
}
