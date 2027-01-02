'use client';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { spotlightPlayers } from '../lib/player-spotlight.mjs';
import { PlayerExplorer, SORTING } from './design-studio';
import { PlayerBoxScore } from './player-box-score';
import { Spotlight, pickerNames } from './statpack';
import type { TeamBranding } from './team-branding';
import { PlayersVisuals, type PlayersChoice } from './visuals/players';
import { SeasonCards } from './visuals/season-cards';
import type { Season } from '../hooks/use-season';
import { SpotlightHeader, SpotlightImpact } from './visuals/spotlight-parts';
import { visualColors } from './visuals/theme';

export { pickerNames };
const VIEWS = ['Player', 'Box score', 'Compare two', 'Usage map'] as const;
const BOXES = ['By team', 'Combined, sortable'] as const;

/** In place of the tab while there is no box score to build it from, in the words Head to head uses. */
export function PlayersWaiting({state}: {state: string}) {
  return <section className="panel"><h2>Players</h2><p className="note" role="status">{state === 'pre' ? 'Box stats start at tip-off.' : 'Waiting for box stats that match the score.'}</p></section>;
}

/** The Players tab, one view at a time. It opens on the player each time the tab is chosen. */
export function PlayersPage({model, summary, branding, playerId, onSelect, booth = false, boxUpdating = false, late = false,
  teamFilter, setTeamFilter, choice, onChoice, initialView = 'Player', initialBox = 'By team', season}: {
  model: ComponentProps<typeof PlayerExplorer>['model']; summary: unknown; branding: TeamBranding; playerId: string; onSelect: (id: string) => void;
  booth?: boolean; boxUpdating?: boolean; late?: boolean;
  teamFilter: string; setTeamFilter: (team: string) => void;
  choice?: PlayersChoice; onChoice: (choice: PlayersChoice) => void;
  initialView?: (typeof VIEWS)[number]; initialBox?: (typeof BOXES)[number]; season?: Season;
}) {
  const [view, setView] = useState<string>(initialView), [box, setBox] = useState<string>(initialBox);
  const [sorting, setSorting] = useState(SORTING);
  const nav = useRef<HTMLElement>(null), opened = useRef(false);
  // A name picked in the box score opens that player. The view it was in is gone, so focus moves to the view buttons.
  const open = (id: string) => { onSelect(id); opened.current = true; setView('Player'); };
  useEffect(() => {
    if (!opened.current) return;
    opened.current = false;
    nav.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }, [view]);
  const updating = boxUpdating || late;
  const {selectedId} = spotlightPlayers(model.teams, model.players, playerId);
  const cards = {model, summary, branding, playerId: selectedId, surface: booth ? 'dark' as const : 'light' as const,
    updating, choice, onChoice};
  const explorer = {model, branding, summary, updating, selectedId, sorting, onSorting: setSorting};
  return <div className="players-page" style={visualColors}>
    {boxUpdating && <div role="status">Box stats · Updating</div>}
    <nav ref={nav} className="subviews" aria-label="Player views">{VIEWS.map(name =>
      <button key={name} aria-pressed={name === view} onClick={() => setView(name)}>{name}</button>)}</nav>
    {view === 'Player' && <>
      <Spotlight full model={model} playerId={playerId} onSelect={onSelect} boxUpdating={updating}
        header={<SpotlightHeader model={model} summary={summary} branding={branding} playerId={selectedId}/>}
        impact={<SpotlightImpact model={model} summary={summary} playerId={selectedId}/>}/>
      <PlayersVisuals part="player" {...cards}/>
      {/* Season parts are not planned for Booth. */}
      {!booth && <SeasonCards model={model} season={season} playerId={selectedId}/>}
    </>}
    {view === 'Box score' && <>
      <div className="subviews" role="group" aria-label="Box score layout">{BOXES.map(name =>
        <button key={name} aria-pressed={name === box} onClick={() => setBox(name)}>{name}</button>)}</div>
      {box === 'By team'
        ? <PlayerBoxScore teams={model.teams} players={model.boxScorePlayers} isFinal={model.status.state === 'post'}
          branding={branding} teamFilter={teamFilter} setTeamFilter={setTeamFilter} onSelect={open}/>
        : <PlayerExplorer {...explorer} view={box} select={open}/>}
    </>}
    {view === 'Compare two' && <PlayersVisuals part="compare" {...cards}/>}
    {view === 'Usage map' && <PlayerExplorer {...explorer} view={view} select={onSelect}/>}
  </div>;
}
