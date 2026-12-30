import initial from '../data/exchange.json' with {type:'json'};
import {isDate} from '../lib/time.js';

export function parseExchange(xml) {
  const date=xml.match(/<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/i)?.[1];
  const rates=new Map([...xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/g)].map(m=>[m[1],Number(m[2])]));
  const usd=rates.get('USD'),cny=rates.get('CNY');
  if(!isDate(date)||![usd,cny].every(n=>Number.isFinite(n)&&n>0))throw Error('Invalid reference rate');
  return {source:initial.source,date,usd,cny,rate:Number((cny/usd).toFixed(5))};
}

export async function fetchExchange(fetcher=fetch) {
  const r=await fetcher(initial.source,{signal:AbortSignal.timeout(8500)});
  if(!r.ok)throw Error('ECB HTTP '+r.status);
  const data=parseExchange(await r.text());
  if(data.date<initial.date)throw Error('Stale quote');
  return {data};
}
