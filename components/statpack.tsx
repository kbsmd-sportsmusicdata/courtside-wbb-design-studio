"use client";
import type { ReactNode } from 'react';
import { boothPeriodLabel } from '../lib/booth.mjs';
import { boothVariables } from './booth-theme';
import { LeadTracker } from './lead-tracker';
import { singleTeamColors } from '../lib/team-colors.mjs';
import { marginSeries, trackerTeams } from '../lib/margin.mjs';
import { periodName } from '../lib/game-flow.mjs';
import { chronological } from '../lib/statpack.mjs';
import { spotlightPlayers } from '../lib/player-spotlight.mjs';
import { endpoint } from '../lib/feed.mjs';
import { accentStyle, TeamMark } from './team-branding';
import type { BrandableTeam, TeamBrand, TeamBranding } from './team-branding';
import { number, percent, rateNumber } from '../lib/display.mjs';
export { number, percent };
export const time=(v:any)=>v?new Date(v).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}):'Not fetched';
export const age=(v:any,now:number)=>v?`${Math.max(0,Math.floor((now-v)/1000))}s ago`:'Never';
export function Table({ headers, children, label, scrollable = false }: { headers: React.ReactNode[]; children: React.ReactNode; label: string; scrollable?: boolean }) {
  return <div className="table-scroll" tabIndex={scrollable ? 0 : undefined} role={scrollable ? 'region' : undefined} aria-label={scrollable ? `${label} scroll area` : undefined}>
    <table aria-label={label}><thead><tr>{headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
  </div>;
}
export function SourceStamp({label,source,now,final}:{label:string,source:any,now:number,final?:boolean}) {const stale=!source?.fetchedAt||(!final&&now-source.fetchedAt>75000);return <div className={`source-stamp ${source?.error||stale?'warn':''}`}><strong>{label}</strong><span>{source?.fetchedAt?`Fetched ${age(source.fetchedAt,now)}`:'Waiting for feed'}{source?.error?' · Retry pending':stale&&source?.fetchedAt?' · Stale':''}</span></div>;}
type ScoreTeamContext = { school: string | null; rank: number | null; conference: string | null; overall: string | null };

function ScoreTeam({ team, brand, context, home = false }: { team: BrandableTeam; brand?: TeamBrand; context?: ScoreTeamContext; home?: boolean }) {
  return <div className={`score-team${home ? ' right' : ''}`}>
    <TeamMark team={team} brand={brand} />
    <div className="score-team-name">
      <strong>{context?.rank ? `#${context.rank} ` : ''}{context?.school || team.shortName || team.team}</strong>
      {(context?.conference || context?.overall) && <div className="score-team-details">
        {context.conference && <span>{context.conference}</span>}
        {context.overall && <span>{context.overall.replaceAll('-', '–')} overall</span>}
      </div>}
    </div>
  </div>;
}
function TeamAccent({ name, brand }: { name: string; brand?: TeamBrand }) {
  return <span className="team-accent-label"><span className="team-accent-line" style={accentStyle(brand)} aria-hidden="true" />{name}</span>;
}
export function ScorePanel({ score, booth, state, now, branding, teamContext, tracker }: {
  tracker?: {plays: object[]; boxTeams: object[]; updating: boolean; action?: ReactNode}; score: any; booth: boolean; state: any; now: number; branding: TeamBranding; teamContext: ReadonlyMap<string, ScoreTeamContext>;
}) {
  const teams = score?.teams ?? [];
  const status = score?.status;
  // The hero is dark in both looks, so the tracker takes the brightened team colors.
  const trackerColors = Object.fromEntries(teams.map((team: {team_id: string}) => [team.team_id, singleTeamColors(branding.get(team.team_id)?.color,null,'dark').color]));
  // Quarter cells use the legacy adapter shape.
  const flowTeams = teams.map((team:any) => ({...team, ppg: team.pts}));
  const periods=Array.from({length:Math.max(4,...teams.map((team:any)=>team.lines.length))},(_,i)=>i);
  const scoreSource=score ? {...state?.[score.source],fetchedAt:score.fetchedAt} : null;
  return <>
    <section className="score-panel" aria-label="Game score">
      {teams.length === 2 ? <>
        {teams.map((team:any,i:number)=><div key={team.team_id} className={'hero-side '+(i?'home':'away')} style={{'--side-color':branding.get(team.team_id)?.color} as React.CSSProperties}>
          <small>{i?'Home':'Away'}</small><ScoreTeam team={team} brand={branding.get(team.team_id)} context={teamContext.get(team.team_id)} home={!!i}/>
          <strong className="score-value">{number(team.pts)}</strong></div>)}
        <div className="hero-center"><strong className={status?.live ? 'game-status-pill live' : 'game-status-pill'}>{status?.label ?? 'Scheduled'}</strong>
          {state?.scoreUpdating&&<span className="warning" role="status">Updating</span>}
          {!booth&&<div className="hero-quarters"><table aria-label="Quarter scores"><thead><tr><th>Team</th>{periods.map(i=><th key={i}>{periodName(i+1)}</th>)}<th>T</th></tr></thead>
          <tbody>{flowTeams.map((t:any,side:number)=><tr key={t.team_id}><th>{t.team}</th>{periods.map(i=>{
            const v=t.lines[i],other=flowTeams[1-side]?.lines[i];
            return <td key={i}>{Number.isFinite(v)&&Number.isFinite(other)&&v>other?<b>{number(v)}</b>:number(v)}</td>})}<td><b>{number(t.ppg)}</b></td></tr>)}</tbody></table></div>}</div>
        {tracker && status?.state !== 'pre' && <div className="hero-tracker" style={boothVariables}><LeadTracker action={tracker.action} series={marginSeries(tracker.plays, teams, status)}
          teams={trackerTeams(teams, tracker.boxTeams)} surface="dark" colors={trackerColors} updating={tracker.updating}/></div>}
      </> : <div className="empty">Select a game to load its score and stat pack.</div>}
    </section>
    <div className="sources">
      <SourceStamp label={score?.source === 'summary' ? 'Score & clock · Summary fallback' : 'Score & clock · Scoreboard'} source={scoreSource} now={now} final={booth&&state?.final} />
      <SourceStamp label="Box score & plays · Summary" source={state?.summary} now={now} final={booth&&state?.final} />
    </div>
    {state?.scoresDiffer && <div className="warning" role="status">Scores differ between feeds. Box stats are catching up.</div>}
  </>;
}
const shooting=(t:any,m:string,a:string)=>t[m]===null||t[a]===null?'—':`${t[m]}-${t[a]} (${percent(t[a]?t[m]/t[a]:null)})`;
export function TeamComparison({teams,branding,boxUpdating=false}:{teams:any[],branding:TeamBranding;boxUpdating?:boolean}) {
 const rows:any[]=[['FG',(t:any)=>shooting(t,'fgm','fga')],['3PT',(t:any)=>shooting(t,'tpm','tpa')],['FT',(t:any)=>shooting(t,'ftm','fta')],
  ['Bench Points',(t:any)=>number(t.bench_points)],['REB (O / D)',(t:any)=>`${number(t.reb)} (${number(t.oreb)} / ${number(t.dreb)})`],['AST',(t:any)=>number(t.ast)],['TO',(t:any)=>number(t.to)],['eFG%',(t:any)=>percent(t.efg_pct)],['TS%',(t:any)=>percent(t.ts_pct)],['TOV%',(t:any)=>percent(t.tov_pct)],['OREB%',(t:any)=>percent(t.orb_pct)],['Estimated possessions',(t:any)=>number(t.poss_est)]];
 const more:any[]=[['Paint points','pitp_pg'],['Fast-break points','fast_break_pg'],['Points off turnovers','points_off_turnovers_pg'],['Steals','stl'],['Blocks','blk'],['Fouls','pf'],['Largest lead','largest_lead'],['Lead changes','lead_changes'],['FT attempt rate','ft_rate',rateNumber],['3PT attempt rate','three_pa_rate',percent],['Points from 3PT','pct_points_3p',percent]];
 const teamHeaders = teams.map(team => <span key={team.team_id} className="team-accent-label">
   <TeamMark team={team} brand={branding.get(team.team_id)} compact />
   {team.team || team.shortName}
 </span>);
 return <section className="panel team-comparison"><h2>Team comparison</h2>{boxUpdating&&<span className="warning" role="status">Updating</span>}<Table label="Team comparison" headers={['Metric',...teamHeaders]}>{rows.map(([label,f])=><tr key={label}><th scope="row">{label}</th>{teams.map(t=><td key={t.team_id}>{f(t)}</td>)}</tr>)}</Table><details><summary>More team metrics</summary><Table label="Additional team metrics" headers={['Metric',...teamHeaders]}>{more.map(([label,key,format=number])=><tr key={label}><th scope="row">{label}</th>{teams.map(t=><td key={t.team_id}>{format(t[key])}</td>)}</tr>)}</Table></details></section>;
}
export function QuarterSplits({teams,branding}:{teams:any[],branding:TeamBranding}) {const n=Math.max(4,...teams.map(t=>t.lines.length));return <section className="panel"><h2>Quarter splits</h2><Table label="Quarter splits" headers={['Team',...Array.from({length:n},(_,i)=>i<4?`Q${i+1}`:`OT${i-3}`),'Total']}>{teams.map(t=><tr key={t.team_id}><th scope="row"><TeamAccent name={t.team} brand={branding.get(t.team_id)}/></th>{Array.from({length:n},(_,i)=><td key={i}>{number(t.lines[i])}</td>)}<td className="bold">{number(t.pts)}</td></tr>)}</Table></section>;}
type SpotlightGroup = {team: BrandableTeam; players: {id: string; name: string}[]};

export function Spotlight({model,playerId,onSelect,boxUpdating=false,extra,header,impact}:{header?:React.ReactNode;impact?:React.ReactNode;model:any,playerId:string,onSelect:(id:string)=>void;boxUpdating?:boolean;extra?:React.ReactNode}) {
 const {groups, player:p, selectedId}=spotlightPlayers(model.teams,model.players,playerId);
 const t=model.insights.tallies[p?.athlete_id]??{},rules=[['Q1 PTS','q1_points',8,1],['1H AST','half_assists',3,2],['Q1 REB','q1_rebounds',3,1]] as const;
 return <section className="panel"><h2>Player spotlight</h2>{boxUpdating&&<span className="warning" role="status">Updating</span>}{(model.players.length>0||selectedId)&&<>
   <label className="sr-only" htmlFor="spotlight">Spotlight player</label>
   <select id="spotlight" className="full" value={selectedId} onChange={e=>onSelect(e.target.value)}>
     {selectedId&&!p&&<option value={selectedId} disabled>Selected player unavailable</option>}
     {groups.map(({team,players}:SpotlightGroup)=><optgroup key={team.team_id} label={team.shortName || team.team}>
       {players.map(player=><option key={player.id} value={player.id}>{player.name}</option>)}
     </optgroup>)}
   </select>
 </>}{header}{p?<><div className="spotline"><span>#{p.jersey} {p.starter?'Starter':'Reserve'}</span><span>{number(p.min)} MIN</span></div><div className="player-metrics">{[['PTS',number(p.ppg)],['REB',number(p.rpg)],['AST',number(p.apg)],['TS%',percent(p.ts_pct)],['Usage',percent(p.usage == null ? null : p.usage / 100)]].map(([l,v])=><div key={l}><strong>{v}</strong><span>{l}</span></div>)}</div>{impact}<details><summary>Watch tallies</summary><div className="watch-list">{rules.map(([label,key,goal,q])=>{const value=t[key]??0,closed=model.status.state==='post'||model.status.period>q;return <div key={key}><span>{label}</span><strong>{value} / {goal}</strong><span className={value>=goal?'hit':'muted'}>{value>=goal?'Hit':closed?'Closed':'Tracking'}</span></div>;})}</div><p className="note">Derived from play-by-play; Q1 rebounds proxy the existing first-shift rule. No season watch assignment loaded.</p></details></>:<p className="empty">{selectedId?'Selected player is unavailable in this feed snapshot.':'Player box score not available yet.'}</p>}{extra}</section>;
}
function gameDuration(seconds: number) {
  const wholeSeconds = Math.floor(Math.max(0, seconds));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}

export function ScoringRuns({ model, branding }: { model: any; branding: TeamBranding }) {
  const { current, teamMetrics, droughts, clockSource } = model.insights;
  const team = model.teams.find((entry: any) => entry.team_id === current?.teamId);
  const opponent = model.teams.find((entry: any) => entry.team_id !== current?.teamId);
  const final = model.status.state === 'post';
  return <section className="panel scoring-momentum">
    <h2>Scoring runs</h2>
    {team ? <div className="current-run" style={accentStyle(branding.get(team.team_id))}>
      <div className="current-run-label">{final ? 'Last unanswered run' : 'Current unanswered run'}</div>
      <strong className="run-value">{team.team} {current.points}–0</strong>
      <span className="run-duration"> over {gameDuration(current.duration)}</span>
      {!final && opponent && droughts[opponent.team_id] > 0 && <p className="note">{opponent.team} has gone {gameDuration(droughts[opponent.team_id])} without scoring.</p>}
    </div> : <p className="note">{clockSource === 'unavailable' && model.plays.length ? 'Run and drought timing is waiting for a complete scoring sequence.' : 'No scoring run yet.'}</p>}
    <Table label="Team scoring momentum" headers={['Metric', ...model.teams.map((entry: any) => <TeamAccent key={entry.team_id} name={entry.team} brand={branding.get(entry.team_id)} />)]}>
      <tr><th scope="row">Largest lead</th>{model.teams.map((entry: any) => <td key={entry.team_id}>{number(teamMetrics[entry.team_id]?.largestLead ?? entry.largest_lead)}</td>)}</tr>
      <tr><th scope="row">Longest run</th>{model.teams.map((entry: any) => {
        const run = teamMetrics[entry.team_id]?.longestRun;
        return <td key={entry.team_id}>{run == null ? '—' : `${run}–0`}</td>;
      })}</tr>
      <tr><th scope="row">Longest drought</th>{model.teams.map((entry: any) => {
        const drought = teamMetrics[entry.team_id]?.longestDrought;
        return <td key={entry.team_id}>{drought == null ? '—' : gameDuration(drought)}</td>;
      })}</tr>
    </Table>
    <p className="note">Durations use game time. {clockSource === 'plays' ? 'Through the latest play with a clock.' : 'Source: ESPN game summary.'}</p>
  </section>;
}
export function PlayList({model,delta,search,setSearch,period,setPeriod,recent=false}:{model:any,delta:any,search:string,setSearch:(s:string)=>void,period:string,setPeriod:(s:string)=>void,recent?:boolean}) {
 let plays=chronological(model.plays).reverse().filter((p:any)=>(!period||String(p.period?.number)===period)&&(!search||p.text?.toLowerCase().includes(search.toLowerCase())));if(recent)plays=plays.slice(0,8);
 const changed=new Set(delta?.changed?.map((p:any)=>String(p.id))??[]);
 return <section className="panel"><div className="section-heading"><h2>{recent?'Recent plays':'Play-by-play'}</h2>{!recent&&<div className="play-controls"><label className="sr-only" htmlFor="play-search">Search plays</label><input id="play-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search plays…"/><label className="sr-only" htmlFor="period">Period</label><select id="period" value={period} onChange={e=>setPeriod(e.target.value)}><option value="">All periods</option>{Array.from({length:Math.max(4,model.status.period)},(_,i)=><option key={i} value={i+1}>{boothPeriodLabel(i+1)}</option>)}</select></div>}</div><Table label="Play-by-play activity" headers={['Period','Clock','Play','Away–Home']}>{plays.map((p:any)=><tr key={p.id} className={changed.has(String(p.id))?'corrected':''}><td>{boothPeriodLabel(p.period?.number)}</td><td>{p.clock?.displayValue??'—'}</td><td className="play-text">{p.text??'Event detail unavailable'}{changed.has(String(p.id))&&<span className="correction"> · Corrected</span>}</td><td className="bold">{number(p.awayScore)}–{number(p.homeScore)}</td></tr>)}</Table>{!plays.length&&<p className="empty">No plays match this view.</p>}<p className="note">{model.plays.length} unique plays · Snapshot is authoritative; edited and removed plays are reconciled.</p></section>;
}
export function FeedStatus({state,eventId,date,model,now}:{state:any,eventId:string,date:string,model:any,now:number}) {
 const latest=chronological(model?.plays??[]).at(-1);
 return <div className="feed-view"><section className="panel"><h2>Feed health</h2><p>{state?.final?'Final confirmed by both feeds. Automatic polling stopped.':state?.busy?'Fetching ESPN…':'30-second target while open; browser background timers may run slower.'}</p><Table label="Feed status" headers={['Source','Route','Last success','Payload changed','Status']}>{['scoreboard','summary'].map(k=>{const s=state?.[k];return <tr key={k}><th scope="row">{k}</th><td>{s?.route}</td><td>{time(s?.fetchedAt)}</td><td>{age(s?.changedAt,now)}</td><td>{s?.error?`${s.error} · Retry in ${Math.max(0,Math.ceil((s.nextAt-now)/1000))}s`:s?.fetchedAt?'Connected':'Waiting'}</td></tr>;})}</Table><p className="note">Last success means retrieval time, not ESPN's last update. An unchanged payload can be normal. Freshness becomes stale after 75 seconds without successful retrieval.</p><p className="note">Last play wallclock: {latest?.wallclock?new Date(latest.wallclock).toLocaleString():'Not provided'} · {model?.plays.length??0} unique plays</p><p>Last comparison: +{state?.delta.added.length??0} new · {state?.delta.changed.length??0} corrected · {state?.delta.removed.length??0} removed · {state?.delta.duplicates??0} duplicate IDs</p></section><section className="panel"><h2>Sources & methodology</h2><p><a href={endpoint('scoreboard',date.replaceAll('-',''))} target="_blank" rel="noreferrer">ESPN scoreboard · groups=50 · limit=500</a></p>{eventId&&<p><a href={endpoint('summary',eventId)} target="_blank" rel="noreferrer">ESPN summary · {eventId}</a></p>}<p>Team IDs and player IDs (<code>team_id:athlete_id</code>) follow the existing stat pack. Live values are running game totals.</p><p>Possessions = FGA + 0.475 × FTA + TO − OREB. TOV% = TO / (FGA + 0.475 × FTA + TO). TS% uses 0.44. Box-estimated usage uses 0.44 and summed player minutes. Rounding matches the supplied Python poller.</p><p>eFG% = (FGM + 0.5 × 3PM) / FGA. OREB% = OREB / (OREB + opponent DREB). FT rate = FTA / FGA. 3PA rate = 3PA / FGA. Points from three = 3 × 3PM / PTS. Missing inputs display —.</p><p>Each complete summary replaces prior box totals and plays. No cumulative appending of totals. Requests time out after 15 seconds; errors back off to 60 then 120 seconds, respecting longer Retry-After values.</p><p className="note">No full-game start-to-final live session has been certified. Season ratings, adjusted efficiency, recent logs and second-chance metrics require a separate season snapshot.</p>{['scoreboard','summary'].map(k=><p className="note" key={k}>{k} upstream HTTP date: {state?.[k]?.upstreamDate??'Not exposed'} · CDN age: {state?.[k]?.age??'Not exposed'}</p>)}</section></div>;
}
