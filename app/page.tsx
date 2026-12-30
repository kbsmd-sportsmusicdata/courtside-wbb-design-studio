"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLiveGame } from '../hooks/use-live-game';
import { finalNote } from '../lib/poller.mjs';
import { useSessionLog } from '../hooks/use-session-log';
import { SessionLogPanel } from '../components/session-log';
import { adaptSummary } from '../lib/statpack.mjs';
import { matchupBranding } from '../lib/team-branding.mjs';
import { teamContextById } from '../lib/team-context.mjs';
import { SpotlightHeader, SpotlightImpact } from '../components/visuals/spotlight-parts';
import { PlayersVisuals, PlayersBench, type PlayersChoice } from '../components/visuals/players';
import { spotlightPlayers } from '../lib/player-spotlight.mjs';
import { OverviewShotDiet } from '../components/visuals/overview';
import '../components/visuals/visuals.css';
import { PlayerBoxScore } from '../components/player-box-score';
import { GameOption } from '../components/game-option';
import { dateInZone, alignedGameDate } from '../lib/selection.mjs';
import { ScorePanel, Spotlight, PlayList, FeedStatus } from '../components/statpack';
import { BroadcastLines, HeadToHead, Leaders, PlayerExplorer } from '../components/design-studio';
import { PostGameRecap } from '../components/post-game-recap';
import './cards.css';
import { visualColors } from '../components/visuals/theme';
import { LeadTracker } from '../components/lead-tracker';
import { singleTeamColors } from '../lib/team-colors.mjs';
import { overviewFacts } from '../lib/overview-facts.mjs';
import { marginSeries, trackerTeams } from '../lib/margin.mjs';
import { exportState, exportTeams } from '../lib/export-image.mjs';
import { marginBreakdown } from '../lib/margin-parts.mjs';
import { MarginBreakdown } from '../components/margin-breakdown';
import { MarginExport, TrackerExport } from '../components/share-buttons';
import { onAirLines } from '../lib/on-air.mjs';
import { periodRecaps, breakQuarter } from '../lib/period-recap.mjs';
import { boothFreshness } from '../lib/booth.mjs';
import { adaptBoothBox, adaptBoothGame, adaptBoothSlate } from '../lib/booth-data.mjs';
import { BoothConsole } from '../components/booth-console';
import { periodName } from '../lib/game-flow.mjs';
import { boothVariables } from '../components/booth-theme';

const tabs=['Overview','Players','Play-by-play','Post-game recap','Feed status'];
// On a phone all five tabs share one row.
const shortTabs:Record<string,string>={'Play-by-play':'Plays','Post-game recap':'Recap','Feed status':'Feed'};
export default function Home() {
 const [selection,setSelection]=useState({id:'',date:''}),[auto,setAuto]=useState(true),[tab,setTab]=useState('Overview'),[input,setInput]=useState(''),[formError,setFormError]=useState(''),[playerId,setPlayerId]=useState(''),[teamFilter,setTeamFilter]=useState(''),[search,setSearch]=useState(''),[period,setPeriod]=useState(''),[now,setNow]=useState(0);
 const [menu,setMenu]=useState(false),[booth,setBooth]=useState(false),[gamesOpen,setGamesOpen]=useState(false),[playerView,setPlayerView]=useState('By team');
 const [radars,setRadars]=useState<PlayersChoice&{game:string}>();
 const sessionLog=useSessionLog();
 const {state,refresh}=useLiveGame(selection.id,selection.date||'2026-11-18',auto,sessionLog.record);
 useEffect(()=>{const q=new URLSearchParams(location.search),date=q.get('date'),id=q.get('event');setSelection({date:date&&/^\d{4}-\d{2}-\d{2}$/.test(date)?date:dateInZone(Date.now()),id:id&&/^\d{9}$/.test(id)?id:''});const tick=()=>setNow(Date.now());tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},[]);
 const events=useMemo(()=>(state?.scoreboard.data?.events??[]).filter((event:{id:string|number})=>!state?.excluded||String(event.id)!==selection.id),[state?.scoreboard.data?.events,state?.excluded,selection.id]);
 useEffect(()=>{if(!selection.id&&events.length){const e=events.find((e:any)=>e.status?.type?.state==='in')??events[0];setSelection(s=>({...s,id:String(e.id)}));}},[events,selection.id]);
 const model=useMemo(()=>state?.summary.data?adaptSummary(state.summary.data):null,[state?.summary.data]);
 const score=state?.score;
 const finalScore=state?.final ? score : null;
 const boxUpdating=!!state?.boxUpdating;
 // Late after 75 seconds without a good summary, the same rule Booth uses.
 const summaryLate=['late','delayed'].includes(boothFreshness(state?.summary.fetchedAt,now,!!state?.final));
 const boxModel=useMemo(()=>state?.boxSummary?adaptSummary(state.boxSummary):null,[state?.boxSummary]);
 const priorRecaps=useRef<{eventId:string; snapshots:Record<string,any>}|null>(null);
 const recaps=useMemo(()=>{
   if(!model?.eventId)return {};
   let saved=priorRecaps.current?.eventId===model.eventId ? priorRecaps.current.snapshots : null;
   if(!saved){
     try {
       const stored=JSON.parse(sessionStorage.getItem('courtside-period-recaps:'+model.eventId)||'null');
       if(stored && typeof stored==='object' && !Array.isArray(stored))saved=stored;
       else {
         const legacy=JSON.parse(sessionStorage.getItem('courtside-period-recap')||'null');
         if(legacy?.eventId===model.eventId && legacy.box && !legacy.final){
           saved={[model.eventId+'_'+periodName(legacy.through)]:{...legacy,stats_source:'live'}};
         }
       }
     } catch { saved=null; }
   }
   return periodRecaps(model,!!state?.final,saved??{},finalScore,state?.summary.data);
 },[model,state?.final,state?.summary.data,finalScore]);
 useEffect(()=>{
   if(!model?.eventId||!Object.keys(recaps).length)return;
   priorRecaps.current={eventId:model.eventId,snapshots:recaps};
   try {sessionStorage.setItem('courtside-period-recaps:'+model.eventId,JSON.stringify(recaps))} catch { /* The in-memory recaps remain available. */ }
 },[model?.eventId,recaps]);
 // Direct ID loading aligns the slate to the game's Eastern calendar date.
 useEffect(()=>{const date=alignedGameDate(model?.date,events,selection.id,selection.date);if(date!==selection.date)setSelection(s=>({...s,date}));},[model?.date,events,selection.id,selection.date]);
 useEffect(()=>{setPlayerId('');setTeamFilter('');setSearch('');setPeriod('');},[selection.id]);
 useEffect(()=>{if(selection.date){const q=new URLSearchParams({date:selection.date,...(selection.id?{event:selection.id}:{})});history.replaceState(null,'',`?${q}`);}},[selection]);
 const event=events.find((e:any)=>String(e.id)===selection.id),names=model?.teams.map((t:any)=>t.shortName).join(' vs ')??event?.shortName??'Choose a game';
 const {byTeam:branding,notice} = useMemo(() => matchupBranding(event?.competitions?.[0], state?.summary.data, booth ? 'dark' : 'light'), [event, state?.summary.data, booth]);
 const teamContext = useMemo(() => teamContextById(event?.competitions?.[0], state?.summary.data), [event, state?.summary.data]);
 const choose = useCallback((id: string) => { setSelection(s => ({ ...s, id })); setFormError(''); setGamesOpen(false); }, []);
 const spotlight=(id:string)=>{setPlayerId(id);setTab('Players');};
 const viewNavigation=<nav className="tabs" aria-label="Stat pack views">{tabs.map(t=><button key={t} className={tab===t?'active':''} aria-current={tab===t?'page':undefined} aria-label={t} onClick={()=>setTab(t)}><span className="tab-long">{t}</span><span className="tab-short">{shortTabs[t]??t}</span></button>)}</nav>;
 const boothGame=useMemo(()=>booth?adaptBoothGame(model):null,[booth,model]);
 const boothBox=useMemo(()=>booth?adaptBoothBox(boxModel):null,[booth,boxModel]);
 const boothSlate=useMemo(()=>booth?adaptBoothSlate(events):[],[booth,events]);
 const record=(entry:{size:string;gameState:string;clock:string})=>sessionLog.record({type:'share_exported',eventId:model?.eventId,...entry});
 const shareSeries=score?marginSeries(model?.plays??[],score.teams,score.status):null;
 const trackerShare=score&&score.status.state!=='pre'?<TrackerExport series={shareSeries} teams={exportTeams(score.teams,teamContext,branding)} status={score.status} date={model?.date??''} record={record}/>:null;
 // Booth shows the breakdown from Q2, from the last box score that matched the header.
 const liveParts=booth&&boxModel&&boxModel.status.state!=='pre'&&boxModel.status.period>=2?marginBreakdown(boxModel.teams):null;
 const marginPanel=liveParts&&boxModel?<div className="panel"><MarginBreakdown compact surface="dark" result={liveParts} updating={boxUpdating||summaryLate} asOf={exportState(boxModel.status)}
   colors={Object.fromEntries([...branding].map(([id,brand])=>[id,brand.color]))}
   action={<MarginExport result={liveParts} teams={exportTeams(boxModel.teams,teamContext,branding)} status={boxModel.status} date={boxModel.date??''} record={record}/>}/></div>:null;
 if(booth&&tab==='Overview') return <BoothConsole model={boothGame} box={boothBox} score={score??null}
   state={state} now={now} branding={branding} events={boothSlate} eventId={selection.id} date={selection.date}
   choose={choose} changeDate={date=>setSelection({date,id:''})}
   renderSpotlight={(updating,extra)=><Spotlight model={boxModel} playerId={playerId} onSelect={setPlayerId} boxUpdating={updating} extra={extra}/>}
   comparisonExtra={marginPanel}
   renderFull={updating=>score&&score.status.state!=='pre'?<div className="panel"><LeadTracker action={trackerShare} series={shareSeries}
     teams={trackerTeams(score.teams,boxModel?.teams)}
     colors={Object.fromEntries([...branding].map(([id,brand])=>[id,brand.color]))} surface="dark" tiles={['closest','changes']} updating={updating}/></div>:null}
   refresh={refresh} exit={()=>setBooth(false)} navigation={viewNavigation} variables={boothVariables} excluded={state?.excluded} colorNotice={notice}/>;
 return <div className={`app-shell studio ${booth?'booth':''} ${gamesOpen?'games-open':''}`} style={booth?{...boothVariables,...visualColors}:visualColors}><aside className="sidebar"><div className="brand">Game slate</div><button onClick={()=>setGamesOpen(false)} className="close-slate">Close games</button><p className="brand-sub">Broadcast stat pack</p><div className="sidebar-section"><label htmlFor="slate-date">Date</label><input id="slate-date" type="date" value={selection.date} onChange={e=>{if(e.target.value)setSelection({date:e.target.value,id:''});}}/><span className="sidebar-note">ESPN daily slate · D1</span></div><div className="sidebar-section games-section"><h2>Games <span>{events.length||''}</span></h2>{state?.scoreboard.error&&<p className="sidebar-error">Slate unavailable. Retrying automatically.</p>}<div className="game-list">{events.map((game: any) => <GameOption key={game.id} event={game} selected={selection.id === String(game.id)} choose={choose} />)}</div>{!events.length&&<p className="sidebar-note">{state?.scoreboard.fetchedAt?'No games on this date.':'Loading slate…'}</p>}</div><form className="sidebar-section" onSubmit={e=>{e.preventDefault();if(!/^\d{9}$/.test(input)){setFormError('Enter a 9-digit ESPN event ID.');return;}choose(input);}}><label htmlFor="event-id">Open event ID</label><div className="event-form"><input id="event-id" inputMode="numeric" value={input} placeholder="e.g. 401918851" onChange={e=>setInput(e.target.value.trim())}/><button type="submit">Load</button></div>{formError&&<p className="sidebar-error" role="alert">{formError}</p>}<button type="button" className="qa-link" onClick={()=>setSelection({id:'401918851',date:'2026-11-17'})}>Open SC–FGCU test game</button></form><p className="sidebar-foot">NCAA D1 women’s basketball<br/>ESPN · Sites-only prototype</p></aside><main><header className="toolbar"><div className="studio-wordmark">Courtside <em>/</em> WBB<small>Design Studio</small></div><button aria-expanded={gamesOpen} onClick={()=>setGamesOpen(!gamesOpen)}>Games</button><button className="toolbar-more" aria-label="More controls" aria-expanded={menu} onClick={()=>setMenu(!menu)}>⋯</button><div className={'toolbar-actions'+(menu?' open':'')}><button aria-pressed={booth} onClick={()=>{setBooth(!booth);setTab('Overview')}}>{booth?'Exit booth':'Booth mode'}</button><button className="primary" onClick={refresh} disabled={state?.busy}><RefreshCw size={17} className={state?.busy?'spin':''}/>{state?.busy?'Refreshing…':'Refresh now'}</button><label className="sr-only" htmlFor="auto">Auto refresh</label><select id="auto" value={auto?'on':'off'} onChange={e=>setAuto(e.target.value==='on')}><option value="on">Auto · 30s</option><option value="off">Paused</option></select></div></header><p className="sr-only" role="status">{sessionLog.downloadMessage}</p>{sessionLog.info?.persistence==='memory'&&<div className="warning" role="status">Session log is recording in memory only. Download before reloading or closing this tab.</div>}{!!sessionLog.info?.droppedEntries&&<div className="warning" role="status">Some older session log entries were dropped. Download the partial session now; details are in Feed status.</div>}{!state?.excluded&&tab!=='Post-game recap'&&<ScorePanel score={score} booth={booth} state={state} now={now} branding={branding} teamContext={teamContext}/>}{notice&&<p className="palette-note">{notice}</p>}{(state?.summary.error||state?.scoreboard.error)&&<div className="warning" role="status">{state?.summary.error?`Summary: ${state.summary.error}. `:''}{state?.scoreboard.error?`Scoreboard: ${state.scoreboard.error}. `:''}Last successful data is retained; failed sources retry with backoff.</div>}{viewNavigation}<div className="content">{state?.excluded&&tab!=='Feed status'?<div className="empty large" role="status">Courtside covers D-I vs D-I games only.</div>:tab==='Feed status'?<><SessionLogPanel info={sessionLog.info} download={sessionLog.download} downloadMessage={sessionLog.downloadMessage}/><FeedStatus note={state?.final?finalNote(state.finalCheckPending,auto):undefined} state={state} eventId={selection.id} date={selection.date||'2026-11-18'} model={model} now={now}/></>:(model||tab==='Overview'&&score)?<>{tab==='Overview'&&<><div className="overview-layout">
 <div className="mirror">{boxModel&&<Leaders model={boxModel} branding={branding} select={spotlight} side={0}/>}<HeadToHead model={boxModel} score={score} boxUpdating={boxUpdating} branding={branding}/>{boxModel&&<Leaders model={boxModel} branding={branding} select={spotlight} side={1}/>}</div>
 {score&&score.status.state!=='pre'&&<section className="overview-tracker hero-tracker" style={boothVariables}><LeadTracker compact tiles={[]} action={trackerShare} series={shareSeries} teams={trackerTeams(score.teams,boxModel?.teams)} surface="dark" colors={Object.fromEntries(score.teams.map((team:{team_id:string})=>[team.team_id,singleTeamColors(branding.get(team.team_id)?.color,null,'dark').color]))} updating={boxUpdating||summaryLate} facts={overviewFacts(model,shareSeries,trackerTeams(score.teams,boxModel?.teams),score.status)}/></section>}
 <div className="overview-pair"><OverviewShotDiet model={boxModel} summary={state?.boxSummary} branding={branding} updating={boxUpdating||summaryLate}/>{boxModel&&<BroadcastLines lines={score?onAirLines({series:marginSeries(model?.plays??[],score.teams,score.status),teams:score.teams.map((team:{team_id:string})=>({...team,school:teamContext.get(team.team_id)?.school})),players:boxModel.players,status:score.status}):[]}/>}</div>
 
 </div></>}{tab==='Post-game recap'&&<PostGameRecap surface={booth?'dark':'light'} updating={boxUpdating||summaryLate} openQuarter={model?breakQuarter(model.status):null} key={model?.eventId} date={model?.date??''} record={record} recaps={recaps} branding={branding} context={teamContext} overview={()=>setTab('Overview')} allPlays={()=>{setSearch('');setPeriod('');setTab('Play-by-play')}} select={spotlight}/>}{tab==='Players'&&boxModel&&<div className="players-page" style={visualColors}>{boxUpdating&&<div role="status">Box stats · Updating</div>}{boxModel&&<Spotlight model={boxModel} playerId={playerId} onSelect={setPlayerId} boxUpdating={boxUpdating||summaryLate} header={<SpotlightHeader model={boxModel} summary={state?.boxSummary} branding={branding} playerId={spotlightPlayers(boxModel.teams,boxModel.players,playerId).selectedId}/>} impact={<SpotlightImpact model={boxModel} summary={state?.boxSummary} playerId={spotlightPlayers(boxModel.teams,boxModel.players,playerId).selectedId}/>}/>}<PlayersVisuals key={'cards-'+selection.id} model={boxModel} summary={state?.boxSummary} branding={branding} playerId={spotlightPlayers(boxModel.teams,boxModel.players,playerId).selectedId} surface={booth?'dark':'light'} updating={boxUpdating||summaryLate} choice={radars?.game===selection.id?radars:undefined} onChoice={choice=>setRadars({...choice,game:selection.id})}/><nav className="subviews" aria-label="Player views">{['By team','Combined, sortable','Usage map'].map(v=><button key={v} aria-pressed={v===playerView} onClick={()=>setPlayerView(v)}>{v}</button>)}</nav>{playerView==='By team'?<PlayerBoxScore teams={boxModel.teams} players={boxModel.boxScorePlayers} isFinal={boxModel.status.state==='post'} branding={branding} teamFilter={teamFilter} setTeamFilter={setTeamFilter} onSelect={setPlayerId}/>:<PlayerExplorer key={selection.id} model={boxModel} branding={branding} select={setPlayerId} view={playerView} summary={state?.boxSummary} updating={boxUpdating||summaryLate} selectedId={spotlightPlayers(boxModel.teams,boxModel.players,playerId).selectedId}/>}<PlayersBench model={boxModel} summary={state?.boxSummary} branding={branding} updating={boxUpdating||summaryLate}/></div>} {tab==='Play-by-play'&&<PlayList model={model} delta={state?.delta} search={search} setSearch={setSearch} period={period} setPeriod={setPeriod}/>}</>:<div className="empty large">{state?.summary.error?'The game summary could not be fetched. Check Feed status for connection details.':selection.id?'Loading the current ESPN summary…':'Choose a game from the slate, or enter an ESPN event ID.'}</div>}</div><footer>Live game totals · Provisional ESPN data{selection.id?` · Event ${selection.id}`:''}</footer></main></div>;
}
