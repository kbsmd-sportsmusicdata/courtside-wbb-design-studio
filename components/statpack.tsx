"use client";
import { seasonNote } from '../lib/season.mjs';
import type { Season } from '../hooks/use-season';
import { boothFreshness, boothPeriodLabel } from '../lib/booth.mjs';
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
export function ScorePanel({ score, booth, state, now, branding, teamContext }: {
  score: any; booth: boolean; state: any; now: number; branding: TeamBranding; teamContext: ReadonlyMap<string, ScoreTeamContext>;
}) {
  const teams = score?.teams ?? [];
  const status = score?.status;
  // Quarter cells use the legacy adapter shape.
  const flowTeams = teams.map((team:any) => ({...team, ppg: team.pts}));
  const periods=Array.from({length:Math.max(4,...teams.map((team:any)=>team.lines.length))},(_,i)=>i);
  // Late after 75 seconds and delayed after 5 minutes, as Booth has it.
  const fresh=[score?.fetchedAt,state?.summary?.fetchedAt].map(at=>boothFreshness(at,now,!!state?.final));
  const delayed=teams.length===2&&fresh.includes('delayed'), late=delayed||fresh.includes('late');
  return <>
    <section className="score-panel" aria-label="Game score">
      {teams.length === 2 ? <>
        {teams.map((team:any,i:number)=><div key={team.team_id} className={'hero-side '+(i?'home':'away')} style={{'--side-color':branding.get(team.team_id)?.color} as React.CSSProperties}>
          <small>{i?'Home':'Away'}</small><ScoreTeam team={team} brand={branding.get(team.team_id)} context={teamContext.get(team.team_id)} home={!!i}/>
          <strong className="score-value">{number(team.pts)}</strong></div>)}
        <div className="hero-center"><strong className={status?.live ? 'game-status-pill live' : 'game-status-pill'}>{status?.label ?? 'Scheduled'}</strong>
          {(state?.scoreUpdating||late)&&<span className="warning" role="status">Updating</span>}
          {!booth&&<div className="hero-quarters"><table aria-label="Quarter scores"><thead><tr><th>Team</th>{periods.map(i=><th key={i}>{periodName(i+1)}</th>)}<th>T</th></tr></thead>
          <tbody>{flowTeams.map((t:any,side:number)=><tr key={t.team_id}><th>{t.team}</th>{periods.map(i=>{
            const v=t.lines[i],other=flowTeams[1-side]?.lines[i];
            return <td key={i}>{Number.isFinite(v)&&Number.isFinite(other)&&v>other?<b>{number(v)}</b>:number(v)}</td>})}<td><b>{number(t.ppg)}</b></td></tr>)}</tbody></table></div>}</div>
      </> : <div className="empty">Select a game to load its score and stat pack.</div>}
    </section>
    {delayed&&<div className="warning" role="status">Feed delayed</div>}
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

// The Players page shows the player's whole box line; Booth keeps the five headline numbers.
function metricLine(p:any,full:boolean):[string,string][] {
 const points:[string,string]=['PTS',number(p.ppg)],reb:[string,string]=['REB',number(p.rpg)],ast:[string,string]=['AST',number(p.apg)];
 const rates:[string,string][]=[['TS%',percent(p.ts_pct)],['Usage',percent(p.usage == null ? null : p.usage / 100)]];
 if(!full)return [points,reb,ast,...rates];
 const text=(value:string|null|undefined)=>value||number(null);
 return [['MIN',number(p.min)],points,reb,ast,['FG',text(p.fg)],['3PT',text(p.tp)],['FT',text(p.ft)],['TO',number(p.to)],['PF',number(p.pf)],['STL',number(p.stl)],['BLK',number(p.blk)],...rates];
}
/** A last name, or the whole name where two players share one. */
export function pickerNames(players:{id:string;name:string}[]):Map<string,string> {
 const last=(name:string)=>name.trim().split(/\s+/).at(-1)??name;
 const shared=(name:string)=>players.filter(other=>last(other.name)===last(name)).length>1;
 return new Map(players.map(player=>[player.id,shared(player.name)?player.name:last(player.name)]));
}
// One tap per player, team by team, on screens with room. Phones use the list.
function PlayerPicks({groups,selectedId,onSelect}:{groups:any[];selectedId:string;onSelect:(id:string)=>void}) {
 return <div className="player-picks" role="group" aria-label="Pick a player">{groups.map(({team,players})=>{
  const entered=players.filter((player:any)=>player.participation!=='dnp'), names=pickerNames(entered);
  return <div className="subviews" key={team.team_id}><b>{team.shortName||team.team}</b>{entered.map((player:any)=>
   <button type="button" key={player.id} aria-pressed={player.id===selectedId} aria-label={`${player.name}, ${number(player.ppg)} points`} onClick={()=>onSelect(player.id)}>{names.get(player.id)} · {number(player.ppg)}</button>)}</div>;
 })}</div>;
}
export function Spotlight({model,playerId,onSelect,boxUpdating=false,extra,header,impact,full=false}:{full?:boolean;header?:React.ReactNode;impact?:React.ReactNode;model:any,playerId:string,onSelect:(id:string)=>void;boxUpdating?:boolean;extra?:React.ReactNode}) {
 const {groups, player:p, selectedId}=spotlightPlayers(model.teams,model.players,playerId);
 const t=model.insights.tallies[p?.athlete_id]??{},rules=[['Q1 PTS','q1_points',8,1],['1H AST','half_assists',3,2],['Q1 REB','q1_rebounds',3,1]] as const;
 return <section className="panel"><h2>Player spotlight</h2>{boxUpdating&&<span className="warning" role="status">Updating</span>}{(model.players.length>0||selectedId)&&<>
   {full&&<PlayerPicks groups={groups} selectedId={selectedId} onSelect={onSelect}/>}
   <label className="sr-only" htmlFor="spotlight">Spotlight player</label>
   <select id="spotlight" className={full?'full after-picks':'full'} value={selectedId} onChange={e=>onSelect(e.target.value)}>
     {selectedId&&!p&&<option value={selectedId} disabled>Selected player unavailable</option>}
     {groups.map(({team,players}:SpotlightGroup)=><optgroup key={team.team_id} label={team.shortName || team.team}>
       {players.map(player=><option key={player.id} value={player.id}>{player.name}</option>)}
     </optgroup>)}
   </select>
 </>}{header}{p?<><div className="spotline"><span>#{p.jersey} {p.starter?'Starter':'Reserve'}</span>{!full&&<span>{number(p.min)} MIN</span>}</div><div className={full?'player-metrics player-line':'player-metrics'}>{metricLine(p,full).map(([l,v])=><div key={l}><strong>{v}</strong><span>{l}</span></div>)}</div>{impact}<details><summary>Watch tallies</summary><div className="watch-list">{rules.map(([label,key,goal,q])=>{const value=t[key]??0,closed=model.status.state==='post'||model.status.period>q;return <div key={key}><span>{label}</span><strong>{value} / {goal}</strong><span className={value>=goal?'hit':'muted'}>{value>=goal?'Hit':closed?'Closed':'Tracking'}</span></div>;})}</div><p className="note">Derived from play-by-play; Q1 rebounds proxy the existing first-shift rule. No season watch assignment loaded.</p></details></>:<p className="empty">{selectedId?'Selected player is unavailable in this feed snapshot.':'Player box score not available yet.'}</p>}{extra}</section>;
}

export function PlayList({model,delta,search,setSearch,period,setPeriod,recent=false}:{model:any,delta:any,search:string,setSearch:(s:string)=>void,period:string,setPeriod:(s:string)=>void,recent?:boolean}) {
 let plays=chronological(model.plays).reverse().filter((p:any)=>(!period||String(p.period?.number)===period)&&(!search||p.text?.toLowerCase().includes(search.toLowerCase())));if(recent)plays=plays.slice(0,8);
 const changed=new Set(delta?.changed?.map((p:any)=>String(p.id))??[]);
 return <section className="panel"><div className="section-heading"><h2>{recent?'Recent plays':'Play-by-play'}</h2>{!recent&&<div className="play-controls"><label className="sr-only" htmlFor="play-search">Search plays</label><input id="play-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search plays…"/><label className="sr-only" htmlFor="period">Period</label><select id="period" value={period} onChange={e=>setPeriod(e.target.value)}><option value="">All periods</option>{Array.from({length:Math.max(4,model.status.period)},(_,i)=><option key={i} value={i+1}>{boothPeriodLabel(i+1)}</option>)}</select></div>}</div><Table label="Play-by-play activity" headers={['Period','Clock','Play','Away–Home']}>{plays.map((p:any)=><tr key={p.id} className={changed.has(String(p.id))?'corrected':''}><td>{boothPeriodLabel(p.period?.number)}</td><td>{p.clock?.displayValue??'—'}</td><td className="play-text">{p.text??'Event detail unavailable'}{changed.has(String(p.id))&&<span className="correction"> · Corrected</span>}</td><td className="bold">{number(p.awayScore)}–{number(p.homeScore)}</td></tr>)}</Table>{!plays.length&&<p className="empty">No plays match this view.</p>}<p className="note">{model.plays.length} unique plays · Snapshot is authoritative; edited and removed plays are reconciled.</p></section>;
}
export function FeedStatus({state,eventId,date,model,now,note,season}:{note?:string,state:any,eventId:string,date:string,model:any,now:number,season?:Season}) {
 const latest=chronological(model?.plays??[]).at(-1);
 const seasonLine=season?seasonNote(season.status,season.data,season.teamIds):'';
 return <div className="feed-view"><section className="panel"><h2>Feed health</h2><p>{note??(state?.final?'Final confirmed by both feeds. Automatic polling stopped.':state?.busy?'Fetching ESPN…':'30-second target while open; browser background timers may run slower.')}</p><Table label="Feed status" headers={['Source','Route','Last success','Payload changed','Status']}>{['scoreboard','summary'].map(k=>{const s=state?.[k];return <tr key={k}><th scope="row">{k}</th><td>{s?.route}</td><td>{time(s?.fetchedAt)}</td><td>{age(s?.changedAt,now)}</td><td>{s?.error?`${s.error} · Retry in ${Math.max(0,Math.ceil((s.nextAt-now)/1000))}s`:s?.fetchedAt?'Connected':'Waiting'}</td></tr>;})}</Table><p className="note">Last success means retrieval time, not ESPN's last update. An unchanged payload can be normal. Freshness becomes stale after 75 seconds without successful retrieval.</p><p className="note">Last play wallclock: {latest?.wallclock?new Date(latest.wallclock).toLocaleString():'Not provided'} · {model?.plays.length??0} unique plays</p><p>Last comparison: +{state?.delta.added.length??0} new · {state?.delta.changed.length??0} corrected · {state?.delta.removed.length??0} removed · {state?.delta.duplicates??0} duplicate IDs</p></section><section className="panel"><h2>Sources & methodology</h2><p><a href={endpoint('scoreboard',date.replaceAll('-',''))} target="_blank" rel="noreferrer">ESPN scoreboard · groups=50 · limit=500</a></p>{eventId&&<p><a href={endpoint('summary',eventId)} target="_blank" rel="noreferrer">ESPN summary · {eventId}</a></p>}<p>Team IDs and player IDs (<code>team_id:athlete_id</code>) follow the existing stat pack. Live values are running game totals.</p><p>Possessions = FGA + 0.475 × FTA + TO − OREB. TOV% = TO / (FGA + 0.475 × FTA + TO). TS% uses 0.44. Box-estimated usage uses 0.44 and summed player minutes. Rounding matches the supplied Python poller.</p><p>eFG% = (FGM + 0.5 × 3PM) / FGA. OREB% = OREB / (OREB + opponent DREB). FT rate = FTA / FGA. 3PA rate = 3PA / FGA. Points from three = 3 × 3PM / PTS. Missing inputs display —.</p><p>Each complete summary replaces prior box totals and plays. No cumulative appending of totals. Requests time out after 15 seconds; errors back off to 60 then 120 seconds, respecting longer Retry-After values.</p>{season&&season.status!=='off'?<>{seasonLine&&<p>{seasonLine}</p>}<p className="note">Season and last 5 are Courtside’s calculations from SportsDataverse’s ESPN data (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>).</p></>:<p className="note">No full-game start-to-final live session has been certified. Season ratings, adjusted efficiency, recent logs and second-chance metrics require a separate season snapshot.</p>}{['scoreboard','summary'].map(k=><p className="note" key={k}>{k} upstream HTTP date: {state?.[k]?.upstreamDate??'Not exposed'} · CDN age: {state?.[k]?.age??'Not exposed'}</p>)}</section></div>;
}
