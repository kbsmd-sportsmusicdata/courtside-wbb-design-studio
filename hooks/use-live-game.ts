"use client";
import { useEffect, useRef, useState } from 'react';
import { LivePoller } from '../lib/poller.mjs';
export function useLiveGame(eventId:string,date:string,auto:boolean,onAudit?:(event:any)=>void) {
 const [state,setState]=useState<any>(null),poller=useRef<any>(null),audit=useRef(onAudit);audit.current=onAudit;
 useEffect(()=>{const p=new LivePoller({eventId,date:date.replaceAll('-',''),onChange:(s:any)=>setState({...s,selectionKey:`${eventId}:${date}`}),onAudit:(event:any)=>audit.current?.(event)});poller.current=p;p.paused=!auto;p.audit('game_selected',{paused:!auto});p.refresh();return()=>p.stop();},[eventId,date]);
 useEffect(()=>poller.current?.pause(!auto),[auto]);
 return {state:state?.selectionKey===`${eventId}:${date}`?state:null,refresh:()=>poller.current?.refresh(true)};
}
