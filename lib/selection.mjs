export const dateInZone=(v,zone='America/Los_Angeles')=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v));return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-');};
export function alignedGameDate(summaryDate,events,eventId,selectedDate) {
 if(!summaryDate||events.some(e=>String(e.id)===eventId))return selectedDate;
 return dateInZone(summaryDate,'America/New_York');
}
