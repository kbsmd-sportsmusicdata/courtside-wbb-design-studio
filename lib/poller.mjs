import { isDivisionIMatchup } from './division-i.mjs';
import { fetchEspn, retryDelay } from './feed.mjs';
import { reconcilePlays } from './statpack.mjs';
import { compareScores, reconcileScore, scoreCandidates } from './score-snapshot.mjs';
const blank=()=>({data:null,fetchedAt:0,changedAt:0,route:'Not fetched',errors:0,error:'',nextAt:0,upstreamDate:null,age:null});
// AGENTS.md: refresh Final once, this long after it is first confirmed.
const FINAL_CHECK_MS=30*60*1000;
export const finalNote=(checkPending,auto)=>checkPending&&auto
 ? 'Final confirmed · One more automatic check runs 30 minutes after the Final, while this stays open. Refresh manually to check for later corrections.'
 : 'Final confirmed · Auto-refresh stopped. Refresh manually to check for later corrections.';
export class LivePoller {
 constructor({eventId,date,teamIds,slateAudit=new Map(),onChange,onAudit=(_event)=>{},fetcher=fetchEspn,now=Date.now,schedule=setTimeout,cancel=clearTimeout}) {
  Object.assign(this,{eventId,date,teamIds,slateAudit,onChange,onAudit,fetcher,now});this.schedule=(fn,ms)=>schedule(fn,ms);this.cancel=id=>cancel(id);this.controller=new AbortController();this.busy=false;this.stopped=false;this.paused=false;this.pending=new Map();this.lastAttempts={};this.scoreReceipts={};this.lastScorePoll=0;this.mismatchPolls=0;this.hiddenGameIds=new Set();
  this.state={scoreboard:blank(),summary:blank(),busy:false,final:false,excluded:false,delta:{added:[],changed:[],removed:[],duplicates:0},polls:0,score:null,scoreUpdating:false,scoresDiffer:false,boxSummary:null,boxUpdating:false};
 }
 emit(){this.onChange({...this.state,scoreboard:{...this.state.scoreboard},summary:{...this.state.summary}});}
 updateScore(pollId) {
  // Let the preferred source answer first, even if the summary arrived sooner.
  if (this.state.excluded || this.pending.has('scoreboard')) return;
  const {score, summaryScore, boxScore} = scoreCandidates(this.state, this.eventId);
  if (score && this.lastScorePoll !== pollId && this.scoreReceipts[score.source] === pollId) {
   const {mismatchPolls, ...update} = reconcileScore(this.state.score, score, this.mismatchPolls);
   Object.assign(this.state, update);
   this.mismatchPolls = mismatchPolls;
   this.lastScorePoll = pollId;
  }
  const displayed = this.state.score;
  const feedAgreement = compareScores(displayed, summaryScore);
  const boxAgreement = compareScores(displayed, boxScore);
  const started = displayed && displayed.status.state !== 'pre';
  this.state.scoresDiffer = !!started && feedAgreement === false;
  this.state.boxUpdating = !!started && (feedAgreement !== true || boxAgreement !== true);
  if ((feedAgreement === true && boxAgreement === true) || (displayed?.status.state === 'pre' && summaryScore?.status.state === 'pre')) {
   this.state.boxSummary = this.state.summary.data;
  }
 }
 excludeGame(source) {
  if (!this.state.excluded) this.audit('game_excluded',{source,reason:'Missing or non-D-I team ID'});
  Object.assign(this.state,{excluded:true,final:false,score:null,boxSummary:null,
   scoreUpdating:false,scoresDiffer:false,boxUpdating:false,summary:blank(),
   delta:{added:[],changed:[],removed:[],duplicates:0}});
  this.mismatchPolls=0;
 }
 filterScoreboard(data) {
  const hidden=new Set();
  const events=data.events.filter(event=>{
   if (isDivisionIMatchup(event?.competitions?.[0],this.teamIds)) return true;
   if (event?.id != null) hidden.add(String(event.id));
   return false;
  });
  const previous=this.slateAudit.get(this.date)??new Set();
  if (hidden.size!==previous.size || [...hidden].some(id=>!previous.has(id))) {
   this.audit('slate_filtered',{source:'scoreboard',hiddenGameIds:[...hidden].sort()});
  }
  this.slateAudit.set(this.date,hidden);
  this.hiddenGameIds=hidden;
  if (hidden.has(this.eventId)) this.excludeGame('scoreboard');
  else if (events.some(event=>String(event.id)===this.eventId)) this.state.excluded=false;
  return {...data,events};
 }
 audit(type,detail={}){try{this.onAudit({type,at:this.now(),eventId:this.eventId,date:this.date,...detail});}catch{/* Logging failures must not affect live polling. */}}
 stop(){if(this.stopped)return;this.stopped=true;for(const [source,pending] of this.pending)this.audit('request_cancelled',{source,...pending,durationMs:this.now()-pending.startedAt,reason:'Selection changed or page closed'});this.pending.clear();this.controller.abort();this.cancel(this.timer);}
 pause(v){if(this.paused!==v)this.audit(v?'auto_paused':'auto_resumed',{paused:v});this.paused=v;this.cancel(this.timer);if(!v)this.refresh();}
 async refresh(manual=false) {
  if(this.stopped||this.busy)return;this.cancel(this.timer);this.busy=true;this.state.busy=true;this.emit();
  // The Final check must really fetch, even just after a manual refresh.
  const finalCheck=!this.finalChecked&&this.finalCheckAt!=null&&this.now()>=this.finalCheckAt;
  const request = async kind=>{
   const s=this.state[kind];if(s.nextAt>this.now()&&(!(manual||finalCheck)||s.errors))return;
   const startedAt=this.now(),pollId=this.state.polls+1,pending={startedAt,pollId,manual};this.pending.set(kind,pending);
   this.audit('request_start',{source:kind,...pending,scheduledAt:s.nextAt||startedAt,lateByMs:manual?0:Math.max(0,startedAt-(s.nextAt||startedAt)),sincePreviousAttemptMs:this.lastAttempts[kind]==null?null:startedAt-this.lastAttempts[kind]});this.lastAttempts[kind]=startedAt;
   let responseMeta=null;
   try {
    let r=await this.fetcher(kind,kind==='scoreboard'?this.date:this.eventId,this.controller.signal);
    if(this.stopped)return;
    responseMeta=r;
    if(kind==='scoreboard') {
     r={...r,data:this.filterScoreboard(r.data)};
    } else {
     if (!isDivisionIMatchup(r.data.header?.competitions?.[0],this.teamIds)) {
      this.excludeGame('summary');
      this.state.summary.nextAt=this.now()+30000;
      this.pending.delete(kind);
      this.emit();
      return;
     }
     this.state.excluded=false;
     for(const path of [['boxscore','teams'],['boxscore','players'],['plays']]) {
      const at=(j)=>path.reduce((o,k)=>o?.[k],j),old=at(s.data),next=at(r.data);
      if(old?.length&&(!Array.isArray(next)||!next.length))throw new Error(`Incomplete ESPN summary: missing ${path.join('.')}`);
      if(path.length===2&&old?.length)for(const group of old) {
       const match=next.find(g=>String(g.team?.id)===String(group.team?.id));
       if(!match||(group.statistics?.length&&!match.statistics?.length))throw new Error('Incomplete ESPN summary: missing team statistics');
      }
     }
     this.state.delta=reconcilePlays(s.data?.plays??[],r.data.plays??[]);
    }
    const changed=JSON.stringify(s.data)!==JSON.stringify(r.data);
    Object.assign(s,r,{changedAt:changed?this.now():s.changedAt,errors:0,error:'',nextAt:this.now()+30000});this.pending.delete(kind);this.scoreReceipts[kind]=pollId;this.updateScore(pollId);this.audit('request_success',{source:kind,...pending,durationMs:this.now()-startedAt,retrievedAt:r.fetchedAt,route:r.route,httpStatus:r.httpStatus??200,upstreamDate:r.upstreamDate,age:r.age,payloadChanged:changed,nextAt:s.nextAt,data:r.data});this.emit();
   }catch(e){if(this.stopped)return;s.errors++;s.error=e.name==='AbortError'?'Request timed out':e.message;s.nextAt=this.now()+retryDelay(s.errors,e.retryAfter);this.pending.delete(kind);this.updateScore(pollId);this.audit('request_error',{source:kind,...pending,durationMs:this.now()-startedAt,message:s.error,status:e.status??null,httpStatus:e.status??responseMeta?.httpStatus??null,route:e.route??responseMeta?.route??null,retrievedAt:responseMeta?.fetchedAt,errorStage:responseMeta?'snapshot_validation':'transport',retryAfterMs:e.retryAfter??0,nextAt:s.nextAt,lastGoodAt:s.fetchedAt||null,lastGoodAgeMs:s.fetchedAt?this.now()-s.fetchedAt:null});this.emit();}
  };
  await request('scoreboard');
  if(this.eventId&&!this.stopped&&!this.hiddenGameIds.has(this.eventId)) await request('summary');
  if(this.stopped)return;
  const e=this.state.scoreboard.data?.events?.find(e=>String(e.id)===this.eventId),ss=this.state.summary.data?.header?.competitions?.[0]?.status?.type,bs=e?.status?.type;
  const sc=this.state.summary.data?.header?.competitions?.[0]?.competitors??[],bc=e?.competitions?.[0]?.competitors??[];
  const scoresAgree=sc.length>0&&sc.length===bc.length&&sc.every(c=>bc.some(b=>String(b.team?.id)===String(c.team?.id)&&b.score!=null&&c.score!=null&&Number(b.score)===Number(c.score)));
  const wasFinal=this.state.final;this.state.final=!!(scoresAgree&&ss?.completed&&bs?.completed&&ss.state==='post'&&bs.state==='post'&&!this.state.summary.errors&&!this.state.scoreboard.errors&&!this.state.scoreUpdating&&!this.state.boxUpdating);
  if(this.state.final&&!wasFinal)this.audit('final_confirmed',{final:true});
  if(this.state.final&&!this.finalCheckAt)this.finalCheckAt=this.now()+FINAL_CHECK_MS;
  if(finalCheck)this.finalChecked=true;
  this.state.finalCheckPending=this.finalCheckAt!=null&&!this.finalChecked;
  this.busy=false;this.state.busy=false;this.state.polls++;this.emit();
  if(!this.paused&&this.state.final&&!this.finalChecked) {
   this.timer=this.schedule(()=>this.refresh(),Math.max(100,this.finalCheckAt-this.now()));
  } else if(!this.paused&&!this.state.final) {
   const due=Math.min(this.state.scoreboard.nextAt,...(this.eventId&&!this.hiddenGameIds.has(this.eventId)?[this.state.summary.nextAt]:[]));this.timer=this.schedule(()=>this.refresh(),Math.max(100,due-this.now()));
  }
 }
}
