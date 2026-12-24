"use client";
import { useState, type ComponentProps } from 'react';
import { CompareRadar, PlayerHeader, PlayerRadar, PointsByType, ScoreBars, ShotDiet, StartersBench, StatTiles, UsageEfficiency } from '../../components/visuals';
import type { TeamBrand } from '../../components/team-branding';
import { boothVariables } from '../../components/booth-theme';
import '../../components/visuals/visuals.css';

// One state's data feeds all four visuals.
type VisualData = NonNullable<ComponentProps<typeof StartersBench>['data'] & ComponentProps<typeof PointsByType>['data']
  & ComponentProps<typeof UsageEfficiency>['data'] & ComponentProps<typeof ShotDiet>['data']
  & ComponentProps<typeof PlayerHeader>['data']>;

type Game = {
  id: string; label: string;
  // Each state is the plain result of visualData(), so it can cross from the server.
  states: {label: string; data: VisualData | null; updating: boolean}[];
  branding: Record<'light' | 'dark', [string, TeamBrand][]>;
};

export function PreviewClient({games}: {games: Game[]}) {
  const [gameIndex, setGame] = useState(0), [stateIndex, setState] = useState(0), [booth, setBooth] = useState(false), [playerId, setPlayer] = useState('');
  const game = games[gameIndex], state = game.states[stateIndex];
  const branding = new Map(game.branding[booth ? 'dark' : 'light']);
  const props = {data: state.data, branding, updating: state.updating};
  // A state change keeps the chosen player whenever that player is in it.
  const picked = state.data?.players.find(player => player.id === playerId)?.id ?? state.data?.players[0]?.id ?? '';
  const choices = (name: string, labels: string[], active: number, choose: (i: number) => void) =>
    <div className="cvp-choices" role="group" aria-label={name}>{labels.map((label, i) =>
      <button type="button" key={label} aria-pressed={i === active} onClick={() => choose(i)}>{label}</button>)}</div>;
  return <div className={`studio ${booth ? 'booth' : ''}`} style={booth ? boothVariables : undefined}>
    <style>{`.cvp{max-width:960px;margin:0 auto;padding:16px 12px;display:grid;gap:16px;min-width:0}
      .cvp>*{min-width:0}.cvp-choices{display:flex;flex-wrap:wrap;gap:6px}
      .cvp-choices button[aria-pressed=true]{outline:3px solid #C88F5A}`}</style>
    <div className="cvp">
      <h1>Visuals preview</h1>
      {choices('Game', games.map(item => item.label), gameIndex, setGame)}
      {choices('Look', ['Light', 'Booth'], booth ? 1 : 0, i => setBooth(i === 1))}
      {choices('State', game.states.map(item => item.label), stateIndex, setState)}
      {state.data && <label>Player <select value={picked} onChange={event => setPlayer(event.target.value)}>
        {state.data.players.map(player => <option key={player.id} value={player.id}>{`${player.teamName}: ${player.name}`}</option>)}</select></label>}
      <PlayerHeader {...props} playerId={picked}/>
      <StatTiles {...props} playerId={picked}/>
      <ScoreBars {...props} playerId={picked}/>
      {/* Keyed by game, so picks made in one game don't carry to the other. */}
      <PlayerRadar key={`one-${game.id}`} {...props} playerId={picked} surface={booth ? 'dark' : 'light'}/>
      <CompareRadar key={`two-${game.id}`} {...props} surface={booth ? 'dark' : 'light'}/>
      <StartersBench {...props}/>
      <PointsByType {...props}/>
      <UsageEfficiency {...props}/>
      <ShotDiet {...props}/>
      {!state.data && <p>No visuals: this snapshot has only a score.</p>}
    </div>
  </div>;
}
