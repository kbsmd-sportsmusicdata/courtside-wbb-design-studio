const BASE='https://site.api.espn.com/apis/site/v2/sports/basketball/womens-college-basketball/';
export function endpoint(kind,value) {
 if(kind==='scoreboard'&&/^\d{8}$/.test(value))return `${BASE}scoreboard?dates=${value}&groups=50&limit=500`;
 if(kind==='summary'&&/^\d{9}$/.test(value))return `${BASE}summary?event=${value}`;
 throw new Error('Invalid ESPN request');
}
export function validatePayload(data,kind,value) {
 if(kind==='scoreboard'&&!Array.isArray(data?.events))throw new Error('ESPN returned no valid scoreboard');
 if(kind==='summary'&&(String(data?.header?.id)!==String(value)||!data?.header?.competitions?.[0]?.competitors?.length))throw new Error('ESPN summary does not match the selected event');
 return data;
}
export const retryDelay=(errors,retryAfter=0)=>Math.max(Math.min(120000,30000*2**Math.min(errors,3)),retryAfter||0);
export async function fetchJson(url,fetcher=fetch,signal) {
 const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,15000);
 signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 try {
  const r=await fetcher(url,{signal:controller.signal,credentials:'omit',cache:'no-store'});
  if(!r.ok) {const e=new Error(`HTTP ${r.status}`);e.status=r.status;const ra=r.headers.get('retry-after');e.retryAfter=ra?(Number.isFinite(Number(ra))?Number(ra)*1000:Math.max(0,Date.parse(ra)-Date.now())):0;throw e;}
  return {data:await r.json(),fetchedAt:Date.now(),httpStatus:r.status,upstreamDate:r.headers.get('date'),age:r.headers.get('age')};
 } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
const preferred=new Map();
export async function fetchEspn(kind,value,signal) {
 const url=endpoint(kind,value);
 if(preferred.get(kind)!=='server') {
  try {const r=await fetchJson(url,fetch,signal);validatePayload(r.data,kind,value);return {...r,route:'Browser → ESPN'};}
  catch(e) {e.route='Browser → ESPN';if(signal?.aborted||e.status===429)throw e;preferred.set(kind,'server');}
 }
 try {const r=await fetchJson(`/api/espn?kind=${kind}&value=${value}`,fetch,signal);validatePayload(r.data.data,kind,value);return {...r.data,route:'Sites server → ESPN'};}
 catch(e) {e.route='Sites server → ESPN';throw e;}
}
