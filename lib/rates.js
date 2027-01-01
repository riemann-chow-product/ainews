const rate=x=>Number.isFinite(x)&&x>=0;
export const validPair=pair=>Array.isArray(pair)&&pair.length===2&&pair.every(rate);
export const rateKey=row=>row.provider&&row.modelId?row.provider+'/'+row.modelId:'';
export const utcDay=ts=>new Date(ts).toISOString().slice(0,10);

export function ratesFor(rows,providers){
  const rates={};
  for(const row of rows){
    const id=rateKey(row);
    if(!id)continue;
    const model=providers?.[row.provider]?.models?.[row.modelId];
    if(providers&&(!model||model.status==='deprecated'||model.id!==row.modelId))continue;
    const cost=providers?model.cost:row;
    const pair=[cost?.input,cost?.output];
    if(validPair(pair))rates[id]=pair;
  }
  return rates;
}

export function priceSeries(snapshots,id){
  const unique=new Map();
  for(const {day,rates,sha} of snapshots){
    const pair=rates?.[id];
    if(!validPair(pair)||!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day)))continue;
    unique.set(day,{day,input:pair[0],output:pair[1],sha});
  }
  return [...unique.values()].sort((a,b)=>a.day.localeCompare(b.day));
}
export function priceChange(first,last){
  if(!rate(first)||!rate(last)||!first)return null;
  return Math.round((last-first)/first*1000)/10;
}

export function changedRates(watches,update){
  if(!update?.checkedAt||update.stale)return [];
  const changes=[];
  for(const [id,prior] of Object.entries(watches)){
    const pair=update.rates?.[id];
    if(!validPair(pair)||!validPair(prior.pair)||prior.time>=update.checkedAt)continue;
    if(pair.some((v,i)=>v!==prior.pair[i]))changes.push({id,prior,pair});
  }
  return changes;
}
