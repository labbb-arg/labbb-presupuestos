const DAY=86400000;
function utcDay(at){return new Date(at).toISOString().slice(0,10);}
function utcWeek(at){
  const d=new Date(at);
  d.setUTCHours(0,0,0,0);
  d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
  return utcDay(d.getTime());
}
// Only verified objects from the trusted catalog are eligible for planning.
// This function never deletes or contacts storage.
export function planBackupRetention(records,{now=Date.now(),daily=7,weekly=4,monthly=3,recentHours=48,minCopies=3}={}){
  for(const n of [daily,weekly,monthly,recentHours,minCopies]) if(!Number.isSafeInteger(n)||n<1) throw Error('Invalid retention policy');
  if(!Number.isSafeInteger(now)||now<0||!Array.isArray(records)) throw Error('Invalid retention input');
  const seen=new Set();
  for(const item of records){
    if(!item||typeof item.object!=='string'||!item.object.startsWith('licenses/')||seen.has(item.object)||!Number.isSafeInteger(item.confirmedAt)||item.confirmedAt<0||item.confirmedAt>now||!Number.isSafeInteger(item.seq)||item.seq<0||item.verified!==true) throw Error('Unverified or invalid backup catalog');
    seen.add(item.object);
  }
  const ordered=[...records].sort((a,b)=>b.confirmedAt-a.confirmedAt||b.seq-a.seq||a.object.localeCompare(b.object));
  const keep=new Set(ordered.slice(0,minCopies).map(x=>x.object));
  // Keep highest confirmed sequence even after a wall-clock adjustment.
  if(ordered.length) keep.add(ordered.reduce((a,b)=>b.seq>a.seq?b:a).object);
  for(const item of ordered) if(now-item.confirmedAt<=recentHours*3600000) keep.add(item.object);
  for(const [limit,group] of [[daily,utcDay],[weekly,utcWeek],[monthly,at=>utcDay(at).slice(0,7)]]){
    const periods=new Set();
    for(const item of ordered){
      const period=group(item.confirmedAt);
      if(periods.has(period)) continue;
      if(periods.size>=limit) break;
      periods.add(period);keep.add(item.object);
    }
  }
  return {keep:ordered.filter(x=>keep.has(x.object)).map(x=>x.object),candidates:ordered.filter(x=>!keep.has(x.object)).map(x=>x.object)};
}
