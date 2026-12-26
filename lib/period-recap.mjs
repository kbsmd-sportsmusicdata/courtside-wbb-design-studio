import { chronological, playInsights } from './statpack.mjs';
import { periodName } from './game-flow.mjs';
import { remainingGameSeconds } from './scoring-momentum.mjs';
import { rebuildRecapBox } from './recap-rebuild.mjs';
import { marginSeries } from './margin.mjs';
import { visualInput } from './visuals/input.mjs';
import { visualData } from './visuals/view.mjs';

const keyFor = (eventId, through, final = false) => `${eventId}_${final ? 'FINAL' : periodName(through)}`;

function lineScore(teams, through) {
  return teams.map(({team, team_id, shortName, home_away, lines}) => {
    const cells = lines.slice(0, through);
    const ppg = cells.length === through && cells.every(Number.isFinite)
      ? cells.reduce((total, points) => total + points, 0) : null;
    return {team, team_id, shortName, home_away, lines: cells, ppg};
  });
}

function statsAtCapture(model, teams) {
  return {teams: teams.map((t,i) => ({...model.teams[i], ...t})), players: model.players};
}

const atBreak = ({detail, clock}) => /half.?time|end (?:of |q|ot|\d)/i.test(detail) || remainingGameSeconds(clock)===0;

/** The quarter whose break the game is in: the only one a live snapshot can still be taken or retaken for. */
export const breakQuarter = status => status.state === 'in' && atBreak(status) ? status.period : null;

// The box can trail the score by a basket. Every point is a player's and a shot's, so the players' points and the
// team shooting must each add up to it, and anyone who played must have a point total: missing is not zero.
function boxAgrees(model, line) {
  const players = model.boxScorePlayers ?? model.players;
  return line.every((team, i) => {
    const {fgm, tpm, ftm} = model.teams[i];
    const own = players.filter(p => p.team_id === team.team_id && p.participation !== 'dnp');
    return [fgm, tpm, ftm].every(Number.isFinite) && 2*fgm + tpm + ftm === team.ppg &&
      own.every(p => Number.isFinite(p.ppg)) && own.reduce((total, p) => total + p.ppg, 0) === team.ppg;
  });
}

// A break whose box hasn't caught up shows the score and waits. It is missed only once the game moves on.
function waitingSnapshot(model, line, through) {
  return {eventId:model.eventId, through, final:false, pending:true, box:false, margin:null, minutesAsOf:null,
    teams:line, players:[], stars:line.map(()=>null), metrics:{}, count:0, last:[], visuals:null};
}

function hasBox(model) {
  return model.teams.every(t => Number.isFinite(t.fga) && Number.isFinite(t.to));
}

// The lead tracker's series for a snapshot, ending on that snapshot's own score.
function snapshotMargin(plays, line, through, final) {
  return marginSeries(plays, line.map(team => ({...team, pts: team.ppg})),
    {state: final ? 'post' : 'in', period: through, clock: '0:00'});
}

// The visuals' numbers for this quarter, saved with it so it is never counted again. A recount uses court time.
function snapshotVisuals(model, box, plays, through, final, stats_source, summary, playersShort) {
  if (!box || !summary) return null;
  const status = {state: final ? 'post' : 'in', period: through, clock: '0:00'};
  const rebuilt = stats_source === 'rebuilt';
  const source = rebuilt ? {...model, teams: box.teams, boxScorePlayers: box.players} : model;
  const data = visualData(visualInput({...source, status, stats_source}, summary), plays, rebuilt ? through : undefined);
  if (!data || !playersShort) return data;
  // Nothing counted per player can be trusted; bench points are missing, not zero.
  const types = Object.fromEntries(Object.entries(data.types).map(([team, values]) => [team, {...values, bench: null}]));
  return {...data, players: [], groups: null, usage: null, types};
}

function makeSnapshot(model, plays, line, through, final, capture, summary) {
  const box = capture ? statsAtCapture(model, line) : rebuildRecapBox(line, model.boxScorePlayers ?? model.players, plays, through);
  const teams = box ? box.teams.map(t => ({...t, ppp: Number.isFinite(t.ppg) && t.poss_est > 0 ? t.ppg/t.poss_est : null})) : line;
  const players = box?.players ?? [];
  // A basket whose play names no shooter counts for the team and for nobody.
  const playersShort = !capture && !!box && !box.playersComplete;
  const stars = playersShort ? teams.map(() => null) : teams.map(t => players.filter(p => p.team_id === t.team_id && p.name && Number.isFinite(p.ppg))
    .sort((a,b) => b.ppg-a.ppg || (b.apg??0)-(a.apg??0))[0] ?? null);
  const stats_source = capture ? 'live' : box ? 'rebuilt' : 'score_only';
  const minutesAsOf = stats_source === 'rebuilt'
    ? (model.status.state === 'post' ? 'Final' : [periodName(model.status.period),model.status.clock].filter(Boolean).join(' '))
    : null;
  const metrics = capture && final ? model.insights.teamMetrics :
    box ? playInsights(plays,[],{teams,status:{period:through,clock:'0:00',state:'in'}}).teamMetrics : {};
  return {eventId:model.eventId,through,final,box:!!box,margin:box?snapshotMargin(plays,line,through,final):null,stats_source,minutesAsOf,teams,players,stars,metrics,
    count:box?plays.length:0,last:box?plays.slice(-5).reverse():[],
    ...(playersShort && {playersShort}),
    visuals:snapshotVisuals(model,box,plays,through,final,stats_source,summary,playersShort)};
}

// A saved live quarter that is provably wrong while the game is on. Its players or shooting don't add up to its own
// score (it was saved before that was checked), or the quarter's line score has moved since.
function savedWrong(saved, line, state) {
  if (state !== 'in') return false;
  return !boxAgrees(saved, saved.teams) || line.some((team, i) => team.ppg != null && team.ppg !== saved.teams[i].ppg);
}

// A saved quarter is replaced only by one with at least as much in it: team stats, stats for every player, visuals.
function atLeast(next, saved) {
  const level = snapshot => !snapshot.box ? 0 : snapshot.playersShort ? 1 : 2;
  return level(next) >= level(saved) && (!!next.visuals || !saved.visuals);
}

function correctScore(saved, line) {
  if (line.some(t => t.ppg == null) || line.every((t,i) => t.ppg === saved.teams[i].ppg &&
    t.lines.every((value,q) => value === saved.teams[i].lines[q]))) return saved;
  const teams = saved.teams.map((t,i)=>({...t,...line[i]}));
  const score = Object.fromEntries(line.map(t => [t.home_away, t.ppg]));
  const margin = saved.margin && {...saved.margin, points: [...saved.margin.points.slice(0,-1), {...saved.margin.points.at(-1), ...score}]};
  return {...saved, scoreCorrected: true, teams, margin};
}

function finalLineScore(teams, period, headerScore) {
  const summary = lineScore(teams, period);
  const header = headerScore ? lineScore(headerScore.teams, period) : [];
  return summary.map((team, i) => {
    const total = teams[i].ppg;
    const headerTeam = header.find(candidate => candidate.team_id === team.team_id);
    const lines = team.ppg !== total && headerTeam?.ppg === total && total != null
      ? headerTeam.lines : team.lines;
    return {...team, ppg:total, lines};
  });
}

export function periodRecaps(model, confirmed, saved = {}, headerScore, summary) {
  if (!model || model.teams.length !== 2 || model.status.state === 'pre') return {};
  const {period,state}=model.status;
  const final=confirmed && state==='post';
  const breakTime=atBreak(model.status);
  const through=breakTime || state==='post' ? period : period-1;
  const ordered=chronological(model.plays);
  const result={};

  for (let q=1; q<=through; q++) {
    const key=keyFor(model.eventId,q);
    const line=lineScore(model.teams,q);
    const previous=saved?.[key];
    const atItsBreak=q===period && state==='in' && breakTime && ordered.every(p=>!(p.period?.number>q));
    const capture=atItsBreak && hasBox(model) &&
      line.every((t,i)=>t.ppg!=null && t.ppg===model.teams[i].ppg) && boxAgrees(model,line);
    const played = ordered.filter(p=>p.period?.number>0 && p.period.number<=q);
    const snapshot = () => makeSnapshot(model,played,line,q,false,capture,summary);
    if (capture) {
      result[key]=snapshot();
    } else if (!previous?.box) {
      result[key]=atItsBreak ? waitingSnapshot(model,line,q) : snapshot();
    } else {
      const sound = previous.stats_source === 'live' && !savedWrong(previous,line,state);
      // At its own break a quarter waits for the box. Otherwise it can be recounted from plays.
      const recount = sound || atItsBreak ? null : snapshot();
      if (recount && atLeast(recount, previous)) {
        result[key]=recount;
      } else {
        // Snapshots saved before the lead tracker have no series yet.
        const kept = previous.margin ? previous :
          {...previous, margin: snapshotMargin(played, previous.teams.map((t,i)=>({...line[i], ppg:t.ppg})), q, false)};
        // Keep the stats and correct only the score. A sound live one already matches it until Final.
        result[key]=final || !sound ? correctScore(kept,line) : kept;
      }
    }
  }
  if (period>0) {
    const finalKey=keyFor(model.eventId,period,true);
    if (final) {
      const line=finalLineScore(model.teams,period,headerScore);
      result[finalKey] = makeSnapshot(model,ordered,line,period,true,true,summary);
    } else if (state==='post' && saved?.[finalKey]) {
      // A reload or a failed refresh leaves a finished game unconfirmed for a while.
      result[finalKey] = saved[finalKey];
    }
  }
  return result;
}

export function periodRecap(model, confirmed, saved, headerScore) {
  const key=saved && keyFor(saved.eventId,saved.through,saved.final);
  return Object.values(periodRecaps(model,confirmed,key?{[key]:saved}:{},headerScore)).at(-1) ?? null;
}
