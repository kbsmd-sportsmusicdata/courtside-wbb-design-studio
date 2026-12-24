/// <reference types="vite/client" />
"use client";
import { useEffect, useRef, useState } from 'react';
import teamCsv from '../data/d1_teams_2026_27.csv?raw';
import { divisionITeamIds } from '../lib/division-i.mjs';
import { LivePoller } from '../lib/poller.mjs';
const teamIds = divisionITeamIds(teamCsv);
export function useLiveGame(eventId:string,date:string,auto:boolean,onAudit?:(event:any)=>void) {
 const [state,setState]=useState<any>(null),poller=useRef<any>(null),audit=useRef(onAudit),slateAudit=useRef(new Map<string,Set<string>>());audit.current=onAudit;
 useEffect(()=>{const p=new LivePoller({eventId,teamIds,slateAudit:slateAudit.current,date:date.replaceAll('-',''),onChange:(s:any)=>setState({...s,selectionKey:`${eventId}:${date}`}),onAudit:(event:any)=>audit.current?.(event)});poller.current=p;p.paused=!auto;p.audit('game_selected',{paused:!auto});p.refresh();return()=>p.stop();},[eventId,date]);
 useEffect(()=>poller.current?.pause(!auto),[auto]);
 return {state:state?.selectionKey===`${eventId}:${date}`?state:null,refresh:()=>poller.current?.refresh(true)};
}
