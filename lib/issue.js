import { isOfficial } from './news.js';
export function issueMetrics(picks){
  const text=picks.map(r=>[r.title,r.summary].filter(Boolean).join(' ')).join(' ');
  const chinese=text.match(/[\u4e00-\u9fff]/g)?.length||0;
  const latin=text.match(/[\p{L}\p{N}]+/gu)?.filter(s=>/[a-z\d]/i.test(s)).length||0;
  return {
    minutes:Math.max(1,Math.ceil(chinese/350+latin/220)),
    primary:picks.filter(isOfficial).length,
    publishers:new Set(picks.map(r=>r.source)).size,
    categories:Object.entries(Object.groupBy(picks,r=>r.category))
      .map(([name,rows])=>({name,n:rows.length})).sort((a,b)=>b.n-a.n)
  };
}
