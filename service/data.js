import { sources, sourcesById } from '../lib/catalog.js';
import { deduplicate, tidySummary, tagsFor } from '../lib/news.js';
import { currentEvents, combineEvents, productById } from '../lib/resets.js';
import { storeArchive } from './archive.js';
import { parseFeed } from './sources.js';
import { fetchExchange } from './exchange.js';
import quote from '../data/exchange.json' with {type:'json'};
import { priceSeries, ratesFor, utcDay } from '../lib/rates.js';
import sampleRates from '../data/price-history.json' with {type:'json'};
import { platforms, loadPlatform } from '../lib/platforms.js';
import incidents from '../data/incidents.json' with {type:'json'};
import { refreshRanking } from './rank.js';
import seed from '../data/news.json' with {type:'json'};
import archive from '../data/resets.json' with {type:'json'};
import ranking from '../data/leaderboard.json' with {type:'json'};

const minute = 60_000;

// A request may acquire a short lease to refresh a fixed source. Readers can still use the previous edition.
async function claim(db, name, now) {
  const row = await db.prepare(`INSERT INTO feed_cache (source, checked, next_try, payload)
    VALUES (?,0,?,'null') ON CONFLICT(source) DO UPDATE SET next_try=excluded.next_try
    WHERE feed_cache.next_try <= ? RETURNING source`).bind(name,now+minute,now).first();
  return Boolean(row);
}

async function refresh(db, name, old, ttl, load) {
  if (!await claim(db,name,Date.now())) return null;
  try {
    const result=await load(old?.etag,old);
    const checked=Date.now();
    const payload=result.same ? old.payload : JSON.stringify(result.data);
    if (!payload || payload==='null' || payload.length>800000) throw Error('Invalid edition');
    const etag=(result.same ? old.etag : result.etag) || null;
    await db.prepare('UPDATE feed_cache SET checked=?, next_try=?, payload=?, etag=?, problem=NULL WHERE source=?')
      .bind(checked,checked+ttl,payload,etag,name).run();
    return {source:name,checked,payload,next_try:checked+ttl};
  } catch (err) {
    const next=Date.now()+Math.max(5*minute,Math.min(ttl,15*minute),err.retry || 0);
    const problem=String(err.message).slice(0,100);
    console.warn('Refresh failed',name,problem);
    await db.prepare('UPDATE feed_cache SET next_try=?, problem=? WHERE source=?').bind(next,problem,name).run();
    return null;
  }
}

async function single(env,ctx,name,ttl,loader,wait=false) {
  const row=await env.DB.prepare('SELECT * FROM feed_cache WHERE source=?').bind(name).first();
  if (row?.next_try>Date.now()) return row;
  const work=refresh(env.DB,name,row,ttl,loader);
  if(wait) return await work || (row&&{...row,problem:row.problem||'Refresh pending'});
  ctx.waitUntil(work);
  return row;
}

async function sourceUpdate(source,previous,etag) {
  const headers={ accept:'application/rss+xml, application/xml, application/json, text/xml, */*;q=0.5',
    'user-agent':'AINEWS/1.0 (+https://github.com/riemann-chow-product/ainews)' };
  if (source.url.includes('api.github.com')) headers.accept='application/vnd.github+json';
  if (etag) headers['if-none-match']=etag;
  const res=await fetch(source.url,{headers,signal:AbortSignal.timeout(source.id==='geekpark'?18000:10500)});
  if(res.status===304 && previous?.checked) return {same:true};
  if(!res.ok) {
    const error=Error('HTTP '+res.status);
    const after=res.headers.get('retry-after');
    if(after) error.retry=(Number(after)*1000 || Date.parse(after)-Date.now() || 0);
    throw error;
  }
  const raw=await res.text();
  if(raw.length>5_000_000) throw Error('Size limit');
  const items=parseFeed(source,raw);
  const old=previous?.checked ? JSON.parse(previous.payload) : [];
  const merged=deduplicate([...items,...old]).slice(0,160);
  return {etag:res.headers.get('etag'),data:merged};
}

export async function news(env,ctx) {
  const all=await env.DB.prepare("SELECT * FROM feed_cache WHERE source LIKE 'news:%'").all();
  const cache=new Map(all.results.map(row=>[row.source,row]));
  const due=sources.filter(s=>(cache.get('news:'+s.id)?.next_try || 0)<=Date.now())
    .sort((a,b)=>(cache.get('news:'+a.id)?.next_try || 0)-(cache.get('news:'+b.id)?.next_try || 0));
  // Bound parallel requests, CPU and database writes. No background schedule is necessary.
  if(due.length) ctx.waitUntil(Promise.allSettled(due.slice(0,4).map(source=>{
    const key='news:'+source.id, previous=cache.get(key);
    return refresh(env.DB,key,previous,source.type==='official'?60*minute:20*minute,async etag=>{
      const next=await sourceUpdate(source,previous,etag);
      if(!next.same)await storeArchive(env.DB,next.data);
      return next;
    });
  })));
  const rows=[],status=[];
  for(const source of sources) {
    const entry=cache.get('news:'+source.id);
    if(entry?.checked)rows.push(...JSON.parse(entry.payload).map(item=>({
      ...item,tags:tagsFor(sourcesById[item.source],item.title)
    })));
    status.push({id:source.id,checked:entry?.checked||null,stale:!!entry?.problem});
  }
  // Backfill earlier editions once, then index only newly polled sources.
  if(rows.length) await single(env,ctx,'archive:initial',365*24*60*minute,async()=>{
    await storeArchive(env.DB,deduplicate(rows));
    return {data:{complete:true}};
  });
  const items=deduplicate([...rows,...seed.items]).slice(0,2300).map(row=>
    row.summary?{...row,summary:tidySummary(row.summary)}:row);
  return {checkedAt:Math.max(seed.checkedAt,...status.map(s=>s.checked || 0)),sources:status,items};
}

export async function monitor(id,env,ctx) {
  if(!Object.hasOwn(productById,id)) return null;
  const row=await single(env,ctx,'reset:'+id,15*minute,async(_,old)=>{
    const {records,statusAvailable,checkedBySource}=await currentEvents(id);
    if(!records.length)throw Error('No valid events');
    const previous=old?.checked?JSON.parse(old.payload):[];
    const before=Array.isArray(previous)?previous:previous.records;
    const retained=before.filter(item=>item.kind!=='forecast'||!statusAvailable);
    const merged=combineEvents(id,retained,records).slice(0,540).map(({post,...entry})=>entry);
    return {data:{records:merged,statusAvailable,checkedBySource}};
  },true);
  const current=row?.checked ? JSON.parse(row.payload) : [];
  const events=combineEvents(id,archive.entries[id],Array.isArray(current)?current:current.records);
  return {product:id,source:'Tooloy MCP',checkedAt:row?.checked || archive.checkedAt,
    statusAvailable:!!current.statusAvailable,checkedBySource:current.checkedBySource||null,
    stale:!!row?.problem || !row?.checked,events};
}

export async function exchange(env,ctx) {
  const row=await single(env,ctx,'rates',6*60*minute,async(_,previous)=>{
    const result=await fetchExchange();
    if(previous?.checked&&result.data.date<JSON.parse(previous.payload).date)throw Error('Older reference rate');
    return result;
  });
  return row?.checked?JSON.parse(row.payload):quote;
}

export async function leaderboard(env,ctx) {
  const row=await single(env,ctx,'ranks',12*60*minute,async()=>{
    const data=await refreshRanking();
    await recentRates(env,ctx,data.models);
    return {data};
  });
  const data=row?.checked ? JSON.parse(row.payload) : ranking;
  return {...data,checkedAt:row?.checked||null,stale:!!row?.problem};
}

// Keep one real observation per UTC day in the existing cache. The lease
// prevents visitors and background refreshes from racing to replace history.
async function recentRates(env,ctx,liveModels){
  return single(env,ctx,'model-prices',6*60*minute,async(_,old)=>{
    let rates;
    if(liveModels)rates=ratesFor(liveModels);
    else {
      const rank=await env.DB.prepare("SELECT payload FROM feed_cache WHERE source='ranks' AND checked>0").first();
      const models=rank?JSON.parse(rank.payload).models:[];
      const response=await fetch(ranking.pricingSource,{signal:AbortSignal.timeout(13000)});
      if(!response.ok)throw Error('Prices HTTP '+response.status);
      rates=ratesFor([...ranking.models,...models],await response.json());
    }
    if(!Object.keys(rates).length)throw Error('No verified model prices');
    const day=utcDay(Date.now());
    const previous=old?.checked?JSON.parse(old.payload):[];
    const data=previous.filter(row=>row.day!==day).slice(-179);
    data.push({day,rates});
    while(data.length>1&&JSON.stringify(data).length>600000)data.splice(0,10);
    return {data};
  },!!liveModels);
}

export async function priceHistory(env,ctx,id){
  const row=await recentRates(env,ctx);
  const samples=row?.checked?JSON.parse(row.payload):[];
  const initial={day:ranking.asOf,rates:ratesFor(ranking.models)};
  const latest=samples.at(-1)||initial;
  const response={source:ranking.pricingSource,unit:'USD/1M',day:latest.day,checkedAt:row?.checked||null,stale:!row?.checked||!!row.problem};
  if(!id)return {...response,rates:latest.rates};
  const history=priceSeries([...sampleRates,initial,...samples],id);
  return history.length?{...response,model:id,history}:null;
}

// Cache each fixed, public status feed separately. A slow or unavailable
// platform must not change the health label of another provider.
export async function platformStatus(env,ctx){
  const services=await Promise.all(platforms.map(async site=>{
    const saved=incidents.find(r=>r.id===site.id)||{id:site.id,records:[],checkedAt:null};
    try{
      const row=await single(env,ctx,'health:'+site.id,3*minute,async(_,old)=>{
        const data=await loadPlatform(site);
        if(!data.hasHistory){
          const prior=old?.checked?JSON.parse(old.payload):saved;
          const ids=new Set(data.records.map(r=>r.id));
          data.records.push(...prior.records.filter(r=>!ids.has(r.id)&&r.state==='resolved'));
        }
        return {data};
      },true);
      if(row?.checked){
        const data=JSON.parse(row.payload);
        const stale=!!row.problem||Date.now()-row.checked>15*minute;
        return {...data,checkedAt:row.checked,stale,state:stale?'unknown':data.state};
      }
    }catch{/* History remains available when the cache cannot be read. */}
    return {...saved,stale:true,state:'unknown'};
  }));
  return {services:services.map((row,i)=>({...platforms[i],...row}))};
}
