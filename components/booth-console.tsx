"use client";
import { useState, type CSSProperties, type ReactNode } from 'react';
import { boothResponsiveCss } from './booth-theme';
import { GameOptionView, type GameOptionViewData } from './game-option';
import { TeamMark, type TeamBranding } from './team-branding';
import { boothDroughts, boothEdge, boothFoulWatch, boothFreshness, boothPeriodLabel } from '../lib/booth.mjs';
import { number, percent, winProbabilityPercent } from '../lib/display.mjs';

type TeamIdentity = {team_id: string; team: string; shortName: string};
type StatKey = 'fgm' | 'fga' | 'tpm' | 'tpa' | 'ftm' | 'fta' | 'efg_pct' | 'ts_pct' | 'tov_rate'
  | 'oreb_pct' | 'reb' | 'oreb' | 'dreb' | 'ast' | 'tov' | 'bench_points' | 'poss';
type Team = TeamIdentity & Partial<Record<StatKey, number | null>>;
type Player = {id: string; team_id: string; name: string; fouls: number | null};
type Play = {id: string; period: number | null; clock: string | null; text: string | null; team_id: string | null; isFoul: boolean};
type Momentum = {largestLead: number; longestRun: number; longestDrought: number};
type Box = {teams: Team[]; players: Player[]};
type Model = {
  teams: TeamIdentity[]; plays: Play[];
  period: number; winProbability: {home:number; away:number} | null;
  insights: {teamMetrics: Record<string,Momentum>; droughts: Record<string,number>};
};
type Score = {
  teams: (TeamIdentity & {pts: number | null; lines: number[]; home_away: string})[];
  status: {period: number; label: string; state: string}; source: string; fetchedAt: number;
} | null;
type Source = {fetchedAt?: number; error?: string};
type Feed = {scoreboard?: Source; summary?: Source; scoreUpdating?: boolean; boxUpdating?: boolean; scoresDiffer?: boolean; busy?: boolean; final?: boolean};
type SlateGame = GameOptionViewData & {ranked: boolean};
type PanelStatus = ReturnType<typeof boothFreshness>;
type SlotKind = 'comparison' | 'spotlight' | 'full';
type Filters = 'All' | 'Live' | 'Final' | 'Ranked';

function Updating() {
  return <span className="booth-updating" role="status">Updating</span>;
}

function late(status: PanelStatus) {
  return status === 'late' || status === 'delayed';
}

function feedAge(source: Source | undefined, now: number) {
  return source?.fetchedAt ? `Fetched ${Math.max(0, Math.floor((now - source.fetchedAt) / 1000))}s ago` : 'Unavailable';
}

function Panel({title, updating, children, className = ''}: {
  title: string; updating?: boolean; children: ReactNode; className?: string;
}) {
  return <section className={`panel booth-panel ${className}`} aria-label={title}>
    <div className="booth-panel-title"><h2>{title}</h2>{updating && <Updating/>}</div>
    {children}
  </section>;
}

export function BoothSlot({kind, children}: {kind: SlotKind; children?: ReactNode}) {
  return children ? <div className={`booth-slot booth-slot-${kind}`}>{children}</div> : null;
}

export function BoothScoreStrip({score, state, now, branding, model, refresh, exit, colorNotice}: {
  score: Score; state: Feed | null; now: number; branding: TeamBranding; model: Model | null;
  refresh: () => void; exit: () => void; colorNotice?: string | null;
}) {
  const final = !!state?.final;
  const scoreboard = boothFreshness(state?.scoreboard?.fetchedAt, now, final);
  const summary = boothFreshness(state?.summary?.fetchedAt, now, final);
  const displayFreshness = boothFreshness(score?.fetchedAt, now, final);
  const finalPending = !final && score?.status.state === 'post';
  const probability = model?.winProbability;
  return <div className="booth-score-area"><section className="booth-score-strip" aria-label="Game score">
    <div className="booth-score-teams">
      {score?.teams.map(team => <div className="booth-score-team" key={team.team_id}
        style={{'--team-mark': branding.get(team.team_id)?.accent} as CSSProperties}>
        <TeamMark team={team} brand={branding.get(team.team_id)} compact />
        <span>{team.team}</span><strong className="score-value">{number(team.pts)}</strong>
      </div>)}
      {!score && <span className="booth-muted">Score unavailable.</span>}
      {final ? <strong className="booth-final-confirmed">Final confirmed</strong> :
        score && <strong className="booth-game-clock">{score.status.label}</strong>}
      {probability && score && <div className="booth-probability">
        <span>Win probability</span>
        <b>{score.teams.map(team=>`${team.team} ${winProbabilityPercent(team.home_away === 'home' ? probability.home : probability.away, final)}`).join(' · ')}</b>
      </div>}
    </div>
    <div className="booth-strip-actions">
      <button onClick={refresh} disabled={state?.busy}>{state?.busy ? 'Refreshing…' : 'Refresh'}</button>
      <button onClick={exit}>Exit booth</button>
    </div>
    <div className="booth-score-sources">
      <span>Scoreboard · {feedAge(state?.scoreboard, now)}</span>
      <span>Summary · {feedAge(state?.summary, now)}</span>
      {score?.source === 'summary' && <span>Score source · Summary fallback</span>}
      {(late(scoreboard) || late(summary) || late(displayFreshness) || state?.scoreUpdating || state?.scoresDiffer || finalPending) && <Updating/>}
      {state?.scoresDiffer && <span role="status">Scores differ between feeds. Box stats are catching up.</span>}
      {(scoreboard === 'delayed' || summary === 'delayed' || displayFreshness === 'delayed') && <strong role="status">Feed delayed</strong>}
    </div>
  </section>{colorNotice && <p className="palette-note booth-color-note">{colorNotice}</p>}</div>;
}

type Metric = {label: string; key: string; read: (team: Team | undefined) => [number | null, string]};
const shooting = (label: string, made: 'fgm' | 'tpm' | 'ftm', attempts: 'fga' | 'tpa' | 'fta'): Metric => ({
  label, key: made,
  read: team => {
    const m = team?.[made], a = team?.[attempts];
    return [a && m != null ? m/a : null, m != null && a != null ? `${number(m)}-${number(a)}` : '—'];
  },
});
const metrics: Metric[] = [
  shooting('FG', 'fgm', 'fga'), shooting('3PT', 'tpm', 'tpa'), shooting('FT', 'ftm', 'fta'),
  ...([['eFG%','efg_pct'],['TS%','ts_pct'],['TOV%','tov_rate'],['OREB%','oreb_pct']] as const)
    .map(([label,key])=>({label,key,read:(team: Team | undefined): [number | null,string]=>[team?.[key] ?? null,percent(team?.[key])]})),
  {label:'REB (O/D)',key:'reb',read:team=>[team?.reb ?? null, team?.reb != null
    ? `${number(team.reb)} (${number(team.oreb)}/${number(team.dreb)})` : '—']},
  ...([['Assists','ast'],['Turnovers','tov'],['Bench points','bench_points'],['Possessions','poss']] as const)
    .map(([label,key])=>({label,key,read:(team: Team | undefined): [number | null,string]=>[team?.[key] ?? null,number(team?.[key])]})),
];

export function BoothTeamComparison({model, score, branding, updating}: {
  model: Box | null; score: Score; branding: TeamBranding; updating?: boolean;
}) {
  const teams = score?.teams ?? model?.teams ?? [];
  const box = teams.map(team=>model?.teams.find(other=>other.team_id === team.team_id));
  const showEdges = (score?.status.period ?? 0) >= 2;
  const total = (i: number) => score?.teams[i]?.pts ?? null;
  const rows = [{label:'Points',key:'pts',values:[0,1].map(i=>[total(i),number(total(i))] as const)},
    ...metrics.map(metric=>({...metric,values:[0,1].map(i=>metric.read(box[i]))}))];
  return <Panel title="Team comparison" updating={updating}>
    {!model && <p className="booth-muted">Box score unavailable.</p>}
    <table className="booth-compare" aria-label="Team comparison">
      <thead><tr><th scope="col">Stat</th>{[0,1].map(i=><th scope="col" key={i}>{teams[i]?.team || (i ? 'Home' : 'Away')}</th>)}{showEdges && <th scope="col">Edge</th>}</tr></thead>
      <tbody>{rows.map(({label, key, values})=>{
        const edge = boothEdge(score?.status.period ?? 0,key,values[0][0],values[1][0]);
        const winner = edge === 'away' ? teams[0] : edge === 'home' ? teams[1] : null;
        const brand = winner && branding.get(winner.team_id);
        return <tr key={key}><th scope="row">{label}</th><td>{values[0][1]}</td><td>{values[1][1]}</td>
          {showEdges && <td>{winner ? <span className="booth-edge" style={brand ? {backgroundColor:brand.color,color:brand.ink} : undefined}>{winner.team}</span> : edge === 'even' ? 'Even' : null}</td>}
        </tr>;
      })}</tbody>
    </table>
  </Panel>;
}

export function BoothQuarterSplits({score, branding, updating}: {score: Score; branding: TeamBranding; updating?: boolean}) {
  const teams = score?.teams ?? [];
  const count = Math.max(4,...teams.map(team=>team.lines.length));
  const max = Math.max(1,...teams.flatMap(team=>team.lines.filter(Number.isFinite)));
  return <Panel title="Quarter splits" updating={updating}>
    {!score && <p className="booth-muted">Quarter scores unavailable.</p>}
    <div className="booth-splits" role="group" aria-label="Quarter splits">
      {Array.from({length:count},(_,i)=><div className="booth-split" key={i} aria-label={boothPeriodLabel(i+1)}>
        <b>{boothPeriodLabel(i+1)}</b>
        {[0,1].map(side=>{
          const team = teams[side], value = team?.lines[i];
          return <div className="booth-split-value" key={side} aria-label={`${team?.team ?? (side ? 'Home' : 'Away')} ${number(value)}`}>
            <div className="booth-bar-track">{Number.isFinite(value) && <i style={{width:`${100*value/max}%`,backgroundColor:branding.get(team.team_id)?.accent}}/>}</div>
            <span>{number(value)}</span>
          </div>;
        })}
      </div>)}
      {teams.length === 2 && <div className="booth-split-total"><b>Total</b>{teams.map(team=><span key={team.team_id} aria-label={`${team.team} total ${number(team.pts)}`}>{number(team.pts)}</span>)}</div>}
    </div>
  </Panel>;
}

function duration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
}

function BoothMomentum({model, updating}: {model: Model | null; updating: boolean}) {
  const stats = model?.insights.teamMetrics;
  return <Panel title="Runs and droughts" updating={updating}>
    {model?.teams.some(team=>stats?.[team.team_id]) ? <table className="booth-momentum">
      <thead><tr><th scope="col">Stat</th>{model.teams.map(team=><th key={team.team_id} scope="col">{team.team}</th>)}</tr></thead>
      <tbody>{(['Largest lead','Longest run','Longest drought']).map((label,index)=><tr key={label}><th scope="row">{label}</th>
        {model.teams.map(team=>{
          const values = stats?.[team.team_id];
          return <td key={team.team_id}>{values ? [number(values.largestLead),`${number(values.longestRun)}–0`,duration(values.longestDrought)][index] : '—'}</td>;
        })}</tr>)}</tbody>
    </table> : <p className="booth-muted">Run and drought totals unavailable.</p>}
  </Panel>;
}

function BoothFoulPanel({model, box, score, updating}: {model: Model | null; box: Box | null; score: Score; updating: boolean}) {
  const teams = score?.teams ?? model?.teams ?? [];
  const rows: {teamId: string; players: Player[]; teamFouls: number | null; bonus: boolean | null}[] = boothFoulWatch(teams,box?.players ?? [],model?.plays ?? [],score?.status.period ?? model?.period ?? 0);
  return <Panel title="Foul watch" updating={updating}>
    <div className="booth-foul-teams">{rows.map(row=><div key={row.teamId}>
      <b>{teams.find(team=>team.team_id === row.teamId)?.team}</b>
      {row.teamFouls !== null && <span> · {row.teamFouls} team fouls</span>}
      {row.bonus && <strong className="booth-bonus">Bonus</strong>}
      {row.players.length > 0 && <ul>{row.players.map(player=><li key={player.id}>{player.name} · {player.fouls}</li>)}</ul>}
    </div>)}</div>
    {!box && <p className="booth-muted">Player fouls unavailable.</p>}
    {box && rows.every(row=>!row.players.length) && <p className="booth-muted">No players with 3+ fouls.</p>}
  </Panel>;
}

function BoothPlayFeed({model, branding, updating}: {model: Model | null; branding: TeamBranding; updating: boolean}) {
  const plays = model?.plays ?? [];
  return <Panel title="Play feed" updating={updating} className="booth-play-feed">
    {plays.length ? <ol tabIndex={0} aria-label="Newest plays">
      {plays.map(play=><li key={play.id} style={{'--team-mark':play.team_id ? branding.get(play.team_id)?.accent : undefined} as CSSProperties}>
        <span>{boothPeriodLabel(play.period)}</span><time>{play.clock ?? '—'}</time>
        <span>{play.text ?? 'Event detail unavailable'}</span>
      </li>)}
    </ol> : <p className="booth-muted">Play-by-play unavailable.</p>}
  </Panel>;
}

type ConsoleProps = {
  model: Model | null; box: Box | null; score: Score; state: Feed | null; now: number; branding: TeamBranding;
  events: SlateGame[]; eventId: string; date: string;
  choose: (id: string) => void; changeDate: (date: string) => void; renderSpotlight: (updating: boolean, extra: ReactNode) => ReactNode;
  refresh: () => void; exit: () => void; navigation: ReactNode; variables?: CSSProperties;
  excluded?: boolean; colorNotice?: string | null; comparisonExtra?: ReactNode; spotlightExtra?: ReactNode; fullWidthExtra?: ReactNode;
  renderFull?: (updating: boolean) => ReactNode;
};

export function BoothConsole({model, box, score, state, now, branding, events, eventId, date,
  choose, changeDate, renderSpotlight, refresh, exit, navigation, variables, excluded, colorNotice,
  comparisonExtra, spotlightExtra, fullWidthExtra, renderFull}: ConsoleProps) {
  const [filter,setFilter] = useState<Filters>('All');
  const filtered = events.filter(event=>{
    if (filter === 'All') return true;
    if (filter === 'Ranked') return event.ranked;
    return event.state === (filter === 'Live' ? 'in' : 'post');
  });
  const picked = events.find(event=>event.id === eventId);
  const final = !!state?.final;
  const summaryLate = late(boothFreshness(state?.summary?.fetchedAt, now, final));
  const scoreLate = late(boothFreshness(score?.fetchedAt, now, final)) || !!state?.scoreUpdating;
  const boxUpdating = summaryLate || !!state?.boxUpdating;
  const finished = final || score?.status.state === 'post';
  const droughts: {teamId: string; seconds: number}[] = finished ? [] : boothDroughts(model?.teams ?? [],model?.insights.droughts);
  const dateInput = (id: string) => <label htmlFor={id}>Date <input id={id} type="date" value={date} onChange={event=>{if(event.target.value)changeDate(event.target.value)}}/></label>;
  return <div className="studio booth booth-console-shell" style={variables}>
    <style>{boothResponsiveCss}</style>
    <aside className="booth-rail" aria-label="Games rail">
      <h1>Games</h1>
      {dateInput('booth-rail-date')}
      <div className="booth-filters" aria-label="Filter games">{(['All','Live','Final','Ranked'] as const)
        .map(item=><button key={item} aria-pressed={item === filter} onClick={()=>setFilter(item)}>{item}</button>)}</div>
      {late(boothFreshness(state?.scoreboard?.fetchedAt,now,final)) && <Updating/>}
      <div className="booth-rail-list" tabIndex={0}>
        {filtered.map(event=><GameOptionView key={event.id} game={event} selected={event.id === eventId} choose={choose}/>)}
      </div>
      {!filtered.length && <p className="booth-muted">{state?.scoreboard?.fetchedAt ? 'No eligible games in this view.' : 'Game slate unavailable.'}</p>}
    </aside>
    <main className="booth-main">
      <div className="booth-mobile-games">
        {dateInput('booth-mobile-date')}
        <div className="booth-game-select"><label htmlFor="booth-game">Game</label><select id="booth-game" value={picked ? eventId : ''} onChange={event=>choose(event.target.value)}>
          <option value="" disabled>{events.length ? 'Choose a game' : 'Game slate unavailable'}</option>
          {events.map(event=><option key={event.id} value={event.id}>{event.label}</option>)}
        </select></div>
      </div>
      <BoothScoreStrip score={score} state={state} now={now} branding={branding} model={model} refresh={refresh} exit={exit} colorNotice={colorNotice}/>
      {navigation}
      {excluded ? <p className="empty" role="status">Courtside covers D-I vs D-I games only.</p> : <div className="booth-columns">
        <div className="booth-column"><BoothTeamComparison model={box} score={score} branding={branding} updating={boxUpdating}/>
          <BoothSlot kind="comparison">{comparisonExtra}</BoothSlot>
          <BoothMomentum model={model} updating={summaryLate}/></div>
        <div className="booth-column">
          <BoothQuarterSplits score={score} branding={branding} updating={scoreLate}/>
          {box ? renderSpotlight(boxUpdating,<BoothSlot kind="spotlight">{spotlightExtra}</BoothSlot>) :
            <Panel title="Player spotlight" updating={boxUpdating}><p className="booth-muted">Player box score unavailable.</p>
              <BoothSlot kind="spotlight">{spotlightExtra}</BoothSlot></Panel>}
        </div>
        <div className="booth-column booth-play-column">
          <BoothFoulPanel model={model} box={box} score={score} updating={boxUpdating}/>
          {droughts.length > 0 && <Panel title="Scoring drought" updating={summaryLate}><ul className="booth-drought-list">
            {droughts.map(drought=><li key={drought.teamId}><b>{model?.teams.find(team=>team.team_id === drought.teamId)?.team}</b> · {duration(drought.seconds)} without scoring</li>)}
          </ul></Panel>}
          <BoothPlayFeed model={model} branding={branding} updating={summaryLate}/>
        </div>
        <BoothSlot kind="full">{renderFull ? renderFull(summaryLate || !!state?.boxUpdating) : fullWidthExtra}</BoothSlot>
      </div>}
    </main>
  </div>;
}
