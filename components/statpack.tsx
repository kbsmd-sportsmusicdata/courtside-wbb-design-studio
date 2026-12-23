"use client";
import { GameFlow } from './game-flow';
import { periodName } from '../lib/game-flow.mjs';
import { chronological, competitionTeams, gameStatus } from '../lib/statpack.mjs';
import { endpoint } from '../lib/feed.mjs';
import { accentStyle, TeamMark } from './team-branding';
import type { BrandableTeam, TeamBrand, TeamBranding } from './team-branding';
export const number=(v:any,d=0)=>v===null||v===undefined?'—':Number(v).toFixed(d);
export const percent=(v:any)=>v===null||v===undefined?'—':`${(v*100).toFixed(1)}%`;
export const time=(v:any)=>v?new Date(v).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'}):'Not fetched';
export const age=(v:any,now:number)=>v?`${Math.max(0,Math.floor((now-v)/1000))}s ago`:'Never';
export function Table({ headers, children, label, scrollable = false }: { headers: React.ReactNode[]; children: React.ReactNode; label: string; scrollable?: boolean }) {
  return <div className="table-scroll" tabIndex={scrollable ? 0 : undefined} role={scrollable ? 'region' : undefined} aria-label={scrollable ? `${label} scroll area` : undefined}>
    <table aria-label={label}><thead><tr>{headers.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
  </div>;
}
export function SourceStamp({label,source,now}:{label:string,source:any,now:number,final?:boolean}) {const stale=!source?.fetchedAt||now-source.fetchedAt>75000;return <div className={`source-stamp ${source?.error||stale?'warn':''}`}><strong>{label}</strong><span>{source?.fetchedAt?`Fetched ${age(source.fetchedAt,now)}`:'Waiting for feed'}{source?.error?' · Retry pending':stale&&source?.fetchedAt?' · Stale':''}</span></div>;}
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
export function ScorePanel({ model, event, state, now, branding, teamContext }: {
  model: any; event: any; state: any; now: number; branding: TeamBranding; teamContext: ReadonlyMap<string, ScoreTeamContext>;
}) {
  const comp = event?.competitions?.[0];
  const teams: (BrandableTeam & { ppg: number | null })[] = comp ? competitionTeams(comp) : model?.teams ?? [];
  const boardLines=comp && teams.length===2 && teams.every((t:any)=>t.lines.some(Number.isFinite));
  const flowTeams:any[]=boardLines?teams:model?.teams??teams;
  const periods=Array.from({length:Math.max(4,...flowTeams.map(t=>t.lines.length))},(_,i)=>i);
  const status = comp ? gameStatus({ ...comp, status: event.status ?? comp.status }) : model?.status;
  const flowStatus=boardLines?status:model?.status??status;
  const disagree = comp && model?.teams.some((team: any) => teams.find(scoreTeam => scoreTeam.team_id === team.team_id)?.ppg !== team.ppg);
  return <>
    <section className="score-panel" aria-label="Game score">
      {teams.length === 2 ? <>
        {teams.map((team,i)=><div key={team.team_id} className={'hero-side '+(i?'home':'away')} style={{'--side-color':branding.get(team.team_id)?.color} as React.CSSProperties}>
          <small>{i?'Home':'Away'}</small><ScoreTeam team={team} brand={branding.get(team.team_id)} context={teamContext.get(team.team_id)} home={!!i}/>
          <strong className="score-value">{number(team.ppg)}</strong></div>)}
        <div className="hero-center"><strong>{status?.detail || 'Scheduled'}</strong>
          <GameFlow teams={flowTeams} status={flowStatus} branding={branding}/>
          <div className="hero-quarters"><table aria-label="Quarter scores"><thead><tr><th>Team</th>{periods.map(i=><th key={i}>{periodName(i+1)}</th>)}<th>T</th></tr></thead>
          <tbody>{flowTeams.map((t:any,side:number)=><tr key={t.team_id}><th>{t.team}</th>{periods.map(i=>{
            const v=t.lines[i],other=flowTeams[1-side]?.lines[i];
            return <td key={i}>{Number.isFinite(v)&&Number.isFinite(other)&&v>other?<b>{number(v)}</b>:number(v)}</td>})}<td><b>{number(t.ppg)}</b></td></tr>)}</tbody></table></div></div>
      </> : <div className="empty">Select a game to load its score and stat pack.</div>}
    </section>
    <div className="sources">
      <SourceStamp label={event ? 'Score & clock · Scoreboard' : 'Score & clock · Summary fallback'} source={event ? state?.scoreboard : state?.summary} now={now} />
      <SourceStamp label="Box score & plays · Summary" source={state?.summary} now={now} />
    </div>
    {disagree && <div className="warning">Scores differ between feeds. Box metrics and quarter totals use the summary snapshot.</div>}
  </>;
}
const shooting=(t:any,m:string,a:string)=>t[m]===null||t[a]===null?'—':`${t[m]}-${t[a]} (${percent(t[a]?t[m]/t[a]:null)})`;
export function TeamComparison({teams,branding}:{teams:any[],branding:TeamBranding}) {
 const rows:any[]=[['FG',(t:any)=>shooting(t,'fgm','fga')],['3PT',(t:any)=>shooting(t,'tpm','tpa')],['FT',(t:any)=>shooting(t,'ftm','fta')],
  ['Bench Points',(t:any)=>number(t.bench_points)],['REB (O / D)',(t:any)=>`${number(t.reb)} (${number(t.oreb)} / ${number(t.dreb)})`],['AST',(t:any)=>number(t.ast)],['TO',(t:any)=>number(t.to)],['eFG%',(t:any)=>percent(t.efg_pct)],['TS%',(t:any)=>percent(t.ts_pct)],['TOV%',(t:any)=>percent(t.tov_pct)],['OREB%',(t:any)=>percent(t.orb_pct)],['Estimated possessions',(t:any)=>number(t.poss_est,1)]];
 const more:any[]=[['Paint points','pitp_pg'],['Fast-break points','fast_break_pg'],['Points off turnovers','points_off_turnovers_pg'],['Steals','stl'],['Blocks','blk'],['Fouls','pf'],['Largest lead','largest_lead'],['Lead changes','lead_changes'],['FT attempt rate','ft_rate',true],['3PT attempt rate','three_pa_rate',true],['Points from 3PT','pct_points_3p',true]];
 const teamHeaders = teams.map(team => <span key={team.team_id} className="team-accent-label">
   <TeamMark team={team} brand={branding.get(team.team_id)} compact />
   {team.team || team.shortName}
 </span>);
 return <section className="panel team-comparison"><h2>Team comparison</h2><Table label="Team comparison" headers={['Metric',...teamHeaders]}>{rows.map(([label,f])=><tr key={label}><th scope="row">{label}</th>{teams.map(t=><td key={t.team_id}>{f(t)}</td>)}</tr>)}</Table><details><summary>More team metrics</summary><Table label="Additional team metrics" headers={['Metric',...teamHeaders]}>{more.map(([label,key,pct])=><tr key={label}><th scope="row">{label}</th>{teams.map(t=><td key={t.team_id}>{pct?percent(t[key]):number(t[key])}</td>)}</tr>)}</Table></details></section>;
}
export function QuarterSplits({teams,branding}:{teams:any[],branding:TeamBranding}) {const n=Math.max(4,...teams.map(t=>t.lines.length));return <section className="panel"><h2>Quarter splits</h2><Table label="Quarter splits from summary" headers={['Team',...Array.from({length:n},(_,i)=>i<4?`Q${i+1}`:`OT${i-3}`),'Total']}>{teams.map(t=><tr key={t.team_id}><th scope="row"><TeamAccent name={t.team} brand={branding.get(t.team_id)}/></th>{Array.from({length:n},(_,i)=><td key={i}>{number(t.lines[i])}</td>)}<td className="bold">{number(t.ppg)}</td></tr>)}</Table></section>;}
export function Spotlight({model,playerId,onSelect}:{model:any,playerId:string,onSelect:(id:string)=>void}) {
 const players=[...model.players].sort((a,b)=>(b.ppg??0)-(a.ppg??0)),p=players.find(p=>p.id===playerId)??players[0],t=model.insights.tallies[p?.athlete_id]??{},rules=[['Q1 PTS','q1_points',8,1],['1H AST','half_assists',3,2],['Q1 REB','q1_rebounds',3,1]] as const;
 return <section className="panel"><h2>Player spotlight</h2>{p?<><label className="sr-only" htmlFor="spotlight">Spotlight player</label><select id="spotlight" className="full" value={p.id} onChange={e=>onSelect(e.target.value)}>{players.map(p=><option key={p.id} value={p.id}>{p.team} · {p.name}</option>)}</select><div className="spotline"><span>#{p.jersey} {p.starter?'Starter':'Reserve'}</span><span>{number(p.min,1)} MIN</span></div><div className="player-metrics">{[['PTS',number(p.ppg)],['REB',number(p.rpg)],['AST',number(p.apg)],['TS%',percent(p.ts_pct)],['Usage',p.usage===null?'—':`${p.usage.toFixed(1)}%`]].map(([l,v])=><div key={l}><strong>{v}</strong><span>{l}</span></div>)}</div><details><summary>Watch tallies</summary><div className="watch-list">{rules.map(([label,key,goal,q])=>{const value=t[key]??0,closed=model.status.state==='post'||model.status.period>q;return <div key={key}><span>{label}</span><strong>{value} / {goal}</strong><span className={value>=goal?'hit':'muted'}>{value>=goal?'Hit':closed?'Closed':'Tracking'}</span></div>;})}</div><p className="note">Derived from play-by-play; Q1 rebounds proxy the existing first-shift rule. No season watch assignment loaded.</p></details></>:<p className="empty">Player box score not available yet.</p>}</section>;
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
 return <section className="panel"><div className="section-heading"><h2>{recent?'Recent plays':'Play-by-play'}</h2>{!recent&&<div className="play-controls"><label className="sr-only" htmlFor="play-search">Search plays</label><input id="play-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search plays…"/><label className="sr-only" htmlFor="period">Period</label><select id="period" value={period} onChange={e=>setPeriod(e.target.value)}><option value="">All periods</option>{Array.from({length:Math.max(4,model.status.period)},(_,i)=><option key={i} value={i+1}>{i<4?`Q${i+1}`:`OT${i-3}`}</option>)}</select></div>}</div><Table label="Play-by-play activity" headers={['Period','Clock','Play','Away–Home']}>{plays.map((p:any)=><tr key={p.id} className={changed.has(String(p.id))?'corrected':''}><td>{p.period?.number?`Q${p.period.number}`:'—'}</td><td>{p.clock?.displayValue??'—'}</td><td className="play-text">{p.text??'Event detail unavailable'}{changed.has(String(p.id))&&<span className="correction"> · Corrected</span>}</td><td className="bold">{number(p.awayScore)}–{number(p.homeScore)}</td></tr>)}</Table>{!plays.length&&<p className="empty">No plays match this view.</p>}<p className="note">{model.plays.length} unique plays · Snapshot is authoritative; edited and removed plays are reconciled.</p></section>;
}
export function FeedStatus({state,eventId,date,model,event,now}:{state:any,eventId:string,date:string,model:any,event:any,now:number}) {
 const latest=chronological(model?.plays??[]).at(-1),disagree=event&&model?.teams.some((t:any)=>competitionTeams(event.competitions[0]).find((s:any)=>s.team_id===t.team_id)?.ppg!==t.ppg);
 return <div className="feed-view"><section className="panel"><h2>Feed health</h2><p>{state?.final?'Final confirmed by both feeds. Automatic polling stopped.':state?.busy?'Fetching ESPN…':'30-second target while open; browser background timers may run slower.'}</p>{disagree&&<p className="warning">Scoreboard and summary scores differ. Score panel uses scoreboard; all box metrics use summary.</p>}<Table label="Feed status" headers={['Source','Route','Last success','Payload changed','Status']}>{['scoreboard','summary'].map(k=>{const s=state?.[k];return <tr key={k}><th scope="row">{k}</th><td>{s?.route}</td><td>{time(s?.fetchedAt)}</td><td>{age(s?.changedAt,now)}</td><td>{s?.error?`${s.error} · Retry in ${Math.max(0,Math.ceil((s.nextAt-now)/1000))}s`:s?.fetchedAt?'Connected':'Waiting'}</td></tr>;})}</Table><p className="note">Last success means retrieval time, not ESPN's last update. An unchanged payload can be normal. Freshness becomes stale after 75 seconds without successful retrieval.</p><p className="note">Last play wallclock: {latest?.wallclock?new Date(latest.wallclock).toLocaleString():'Not provided'} · {model?.plays.length??0} unique plays</p><p>Last comparison: +{state?.delta.added.length??0} new · {state?.delta.changed.length??0} corrected · {state?.delta.removed.length??0} removed · {state?.delta.duplicates??0} duplicate IDs</p></section><section className="panel"><h2>Sources & methodology</h2><p><a href={endpoint('scoreboard',date.replaceAll('-',''))} target="_blank" rel="noreferrer">ESPN scoreboard · groups=50 · limit=500</a></p>{eventId&&<p><a href={endpoint('summary',eventId)} target="_blank" rel="noreferrer">ESPN summary · {eventId}</a></p>}<p>Team IDs and player IDs (<code>team_id:athlete_id</code>) follow the existing stat pack. Live values are running game totals.</p><p>Possessions = FGA + 0.475 × FTA + TO − OREB. TOV% = TO / (FGA + 0.475 × FTA + TO). TS% uses 0.44. Box-estimated usage uses 0.44 and summed player minutes. Rounding matches the supplied Python poller.</p><p>eFG% = (FGM + 0.5 × 3PM) / FGA. OREB% = OREB / (OREB + opponent DREB). FT rate = FTA / FGA. 3PA rate = 3PA / FGA. Points from three = 3 × 3PM / PTS. Missing inputs display —.</p><p>Each complete summary replaces prior box totals and plays. No cumulative appending of totals. Requests time out after 15 seconds; errors back off to 60 then 120 seconds, respecting longer Retry-After values.</p><p className="note">No full-game start-to-final live session has been certified. Season ratings, adjusted efficiency, recent logs and second-chance metrics require a separate season snapshot.</p>{['scoreboard','summary'].map(k=><p className="note" key={k}>{k} upstream HTTP date: {state?.[k]?.upstreamDate??'Not exposed'} · CDN age: {state?.[k]?.age??'Not exposed'}</p>)}</section></div>;
}
