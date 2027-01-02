import type { Season, SeasonData } from '../../hooks/use-season';
import { number, ordinal, percent } from '../../lib/display.mjs';
import { monthDay } from '../../lib/season.mjs';
import { Card, ShowNumbers } from './card';
import { visualColors } from './theme';

const COLUMNS = ['MIN', 'PTS', 'REB', 'AST', 'TS%', 'Usage'];
const AVERAGES = ['min_pg', 'pts_pg', 'reb_pg', 'ast_pg', 'ts_pct', 'usg_pct'];
const STATS = [['TS%', 'ts_pct'], ['AST%', 'ast_pct'], ['Low TOV%', 'tov_pct'], ['RIM%', 'rim_pct'], ['DREB%', 'dreb_pct']] as const;
const POSITIONS = {G: 'guards', F: 'forwards', C: 'centers'} as const;

type Box = {id: string; athlete_id: string; team_id: string; min?: number | null; ppg?: number | null; rpg?: number | null; apg?: number | null; ts_pct?: number | null; usage?: number | null};

const shown = (values: (number | null | undefined)[]) => values.map((value, i) => (i < 4 ? number : percent)(value as number));

function Form({player, own, through}: {player: Box; own?: SeasonData['players'][string]; through?: string}) {
  // This game reads the same values as the player line above.
  const game = shown([player.min, player.ppg, player.rpg, player.apg, player.ts_pct, player.usage == null ? null : player.usage / 100]);
  const rows: {label: string; note?: string; values: string[]}[] = [{label: 'This game', values: game}];
  if (own) rows.push(
    {label: 'Last 5', note: 'per game', values: shown(AVERAGES.map(key => own.last5?.[key]))},
    {label: 'Season', note: `${own.games} ${own.games === 1 ? 'game' : 'games'}, per game`, values: shown(AVERAGES.map(key => own.season?.[key]))});
  return <Card title="Season and recent form">
    <div className="cv-scroll"><table className="cv-form">
      <thead><tr><td/>{COLUMNS.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}{row.note && <small> {row.note}</small>}</th>
        {row.values.map((value, i) => <td key={COLUMNS[i]}>{value}</td>)}</tr>)}</tbody>
    </table></div>
    <p className="cv-note">{own
      ? `Last 5 are the last 5 games played. D-I games only${through ? `, through ${monthDay(through)}` : ''}.`
      : 'First D-I game this season'}</p>
    <ShowNumbers head={['Games', ...COLUMNS]} rows={rows.map(row => [row.label, ...row.values])}/>
  </Card>;
}

function Percentiles({own, data}: {own: SeasonData['players'][string]; data: SeasonData}) {
  const position = own.pos && POSITIONS[own.pos];
  if (!position) return null;
  const title = `Season percentiles, D-I ${position}`;
  if (!own.percentile) return <Card title={title}><p className="cv-empty">Percentiles need 5 games and 100 minutes</p></Card>;
  const rows = STATS.map(([label, key]) => {
    const place = own.percentile?.[key] ?? null;
    // 100 fills the bar but reads 99th: no one is ahead of everybody, themselves included.
    return {label, value: place === null ? '—' : percent(own.season?.[key] as number), place,
      reads: place === null ? '—' : ordinal(Math.min(place, 99))};
  });
  const peers = Math.max(...STATS.map(([, key]) => data.peers?.[own.pos as string]?.[key] ?? 0));
  return <Card title={title}>
    <ul className="cv-scores cv-places">{rows.map(row => <li key={row.label}>
      <span>{row.label}</span><small>{row.value}</small><b>{row.reads}</b>
      {row.place !== null && <div className="cv-score-track" aria-hidden="true"><i className="cv-score-fill" style={{width: `${row.place}%`}}/></div>}
    </li>)}</ul>
    <p className="cv-note">Compared with up to {peers} {position} with 5+ games and 100+ minutes. Higher is always better. Not the same as Standing in this game.</p>
    <ShowNumbers head={['Stat', 'Season', 'Percentile']} rows={rows.map(row => [row.label, row.value, row.reads])}/>
  </Card>;
}

/** What the player had done before this game. Nothing at all without a season file. */
export function SeasonCards({model, season, playerId}: {model: {boxScorePlayers: Box[]}; season?: Season; playerId: string}) {
  const data = season?.status === 'loaded' ? season.data : null;
  const player = model.boxScorePlayers.find(entry => entry.id === playerId);
  if (!data || !player) return null;
  // Matched by athlete, never by name.
  const own = data.players[player.athlete_id];
  return <div className="cv-screen cv-rows" style={visualColors}>
    <div className="cv-pair cv-level">
      <Form player={player} own={own} through={data.teams[player.team_id]?.through}/>
      {own && <Percentiles own={own} data={data}/>}
    </div>
  </div>;
}
