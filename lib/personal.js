import { groupCoverage } from './news.js';
import { DAY } from './time.js';

export function personalFeed(items,followed,read,now=Date.now()){
  const interests=new Set(followed);
  const matches=row=>row.tags.filter(k=>interests.has(k));
  return groupCoverage(items.filter(row=>row.time<=now&&matches(row).length))
    .map(group=>{
      const item=group.find(row=>!read.has(row.id))||group[0];
      const reason=matches(item);
      const score=item.score+Math.min(2,reason.length-1)*8-12*Math.log2(1+(now-item.time)/DAY);
      return {item,reason,others:group.filter(row=>row.id!==item.id),score};
    })
    .sort((a,b)=>Number(read.has(a.item.id))-Number(read.has(b.item.id))||b.score-a.score||b.item.time-a.item.time);
}
