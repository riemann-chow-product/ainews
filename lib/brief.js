import { dayOf, DAY } from './time.js';
import { stories, isOfficial } from './news.js';

// Choose from one Beijing news day. Include earlier coverage within 24 hours
// only if the day has just started and fewer than five events are available.
export function dailyBrief(rows,now=Date.now()){
  const eligible=rows.filter(r=>r.time<=now);
  const latest=eligible.reduce((at,r)=>Math.max(at,r.time),0);
  const day=dayOf(latest||now);
  const recent=now-latest<DAY;
  let pool=eligible.filter(r=>dayOf(r.time)===day);
  const cluster=items=>stories(items,now,Infinity,items.length).map(g=>g.main);
  let candidates=cluster(pool);
  const rolling=recent&&candidates.length<5;
  if(rolling){
    pool=eligible.filter(r=>r.time>now-DAY);
    candidates=cluster(pool);
  }
  const picks=[],sources=new Map(),topics=new Map();
  const utility=row=>row.score+(isOfficial(row)?4:0)-16*(sources.get(row.source)||0)-6*(topics.get(row.category)||0);
  while(picks.length<8&&candidates.length){
    candidates.sort((a,b)=>utility(b)-utility(a)||b.time-a.time||a.id.localeCompare(b.id));
    const row=candidates.shift();
    picks.push(row);
    sources.set(row.source,(sources.get(row.source)||0)+1);
    topics.set(row.category,(topics.get(row.category)||0)+1);
  }
  return {picks,day,rolling,stale:!recent,total:pool.length,publishers:sources.size};
}
