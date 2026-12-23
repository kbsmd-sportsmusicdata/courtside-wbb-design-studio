import { endpoint, fetchJson, validatePayload } from '../../../lib/feed.mjs';
export async function GET(request:Request) {
 const q=new URL(request.url).searchParams,kind=q.get('kind')??'',value=q.get('value')??'';
 let url:string;
 try {url=endpoint(kind,value);}catch{return Response.json({error:'Use scoreboard + YYYYMMDD or summary + 9-digit event ID.'},{status:400});}
 try {const r=await fetchJson(url);validatePayload(r.data,kind,value);return Response.json(r,{headers:{'Cache-Control':'no-store'}});}
 catch(error) {const e=error as Error&{status?:number,retryAfter?:number};return Response.json({error:`ESPN fetch failed: ${e.message}`},{status:e.status===429?429:502,headers:{'Cache-Control':'no-store',...(e.retryAfter?{'Retry-After':String(Math.ceil(e.retryAfter/1000))}:{})}});}
}
