import { cleanURL, itemKey } from './news.js';
import { beijing, clock, dayOf, isDate } from './time.js';
import eventNotes from '../data/event-notes.json' with { type:'json' };
import { records, posts } from '../records.js';

export const products = [
  {id:'codex',name:'Codex',people:'Tibo 和 Andrew',credits:true},
  {id:'antigravity',name:'Antigravity',people:'Varun',credits:false},
  {id:'claude',name:'Claude',people:'Claude 和 Claude Developers',credits:true},
  {id:'grok',name:'Grok Bot',people:'@bot',credits:true},
  {id:'minimax',name:'MiniMax',people:'Ronny 和 MiniMax',credits:true}
].map(p=>({...p,route:(p.id==='grok'?'grok-bot':p.id)+'-reset'}));
export const productById = Object.fromEntries(products.map(p=>[p.id,p]));

const kinds = { reset:'reset', banked:'credit', announcement:'forecast', boost:'boost', limit_change:'change' };
const scopeLabels = {'All users':'所有用户','All plans':'所有套餐','All paid users':'所有付费用户',
  'All Antigravity users':'全部 Antigravity 用户','All Codex users':'全部 Codex 用户',
  'Not specified by the source':'','Not specified':'','Not stated':''};

export function normalizeEvents(product, payload, now=Date.now()) {
  if (!Object.hasOwn(productById, product) || payload?.product!==product || !Array.isArray(payload.events)) throw Error('Invalid product response');
  const result = [];
  for(const event of payload.events) {
    let kind = Object.hasOwn(kinds,event.kind) ? kinds[event.kind] : '';
    const at = event.effective_at || event.announced_at;
    if (!kind || !Number.isFinite(Date.parse(at))) continue;
    if (Date.parse(at)>now && ['reset','credit'].includes(kind)) kind='forecast';
    const url = cleanURL(event.sources?.[0]?.url);
    const status = url.match(/^https:\/\/(?:www\.)?(?:twitter|x)\.com\/[\w]+\/status\/(\d+)/);
    const id = status?.[1] || itemKey(product+at+kind+url);
    const date = isDate(at) ? at : dayOf(at);
    const time = isDate(at) ? '' : clock(at);
    const sources = (event.sources || []).slice(0,5).flatMap(s=>{
      const link=cleanURL(s.url);
      if (!link) return [];
      const author=String(s.author || new URL(link).hostname).replace(/^@/,'').slice(0,72);
      const posted=Number.isFinite(Date.parse(s.posted_at)) ? beijing(s.posted_at) : '';
      const excerpt=String(s.excerpt || '').replace(/\s+/g,' ').trim().slice(0,360);
      return [{url:link,author,posted,excerpt}];
    });
    const raw = String(event.applies_to??'').trim().slice(0,140);
    const scope=Object.hasOwn(scopeLabels,raw) ? scopeLabels[raw] : raw;
    result.push({id,kind,date,time,sources,scope,precision:event.time_precision || 'unknown'});
  }
  return result;
}

// A status can be cited by several services, and can progress from forecast to confirmed.
export function combineEvents(product, ...lists) {
  const combined = new Map();
  function insert(entry) {
    const base=entry.id || entry.date+'-'+entry.kind;
    const other=combined.get(base);
    // A single announcement can grant both an immediate reset and a banked credit.
    const pair=(other?.kind==='reset'&&entry.kind==='credit')||(other?.kind==='credit'&&entry.kind==='reset');
    const key=pair?base+'|'+entry.kind:base;
    const previous=combined.get(key);
    if (previous && previous.kind!=='forecast' && entry.kind==='forecast')return;
    const note=eventNotes[entry.id];
    combined.set(key,{...previous,...entry,...(typeof note==='string'?{note}:{})});
  }
  for(const entry of lists.flat()) {
    if (!entry || !isDate(entry.date)) continue;
    // Claude's 11 November grant can be redeemed at any time before its expiry.
    insert(product==='claude'&&entry.id==='2120275296637321476'?{...entry,kind:'credit'}:entry);
  }
  if (product==='codex') {
    for(const item of records) {
      const key=item.id || item.date+'-'+item.kind;
      const prev=combined.get(key);
      const source=item.id ? {url:'https://x.com/thsottiaux/status/'+item.id,author:'thsottiaux'} : null;
      insert({...prev,...item,scope:item.scope || prev?.scope || '',
        sources:prev?.sources?.length ? prev.sources : source?[source]:[],
        precision:'minute',post:posts[item.id]});
    }
  }
  return [...combined.values()].sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time));
}

async function callTooloy(product,name,args,{signal,fetcher=fetch}={}) {
  if (!Object.hasOwn(productById,product)) throw Error('Unknown product');
  const res=await fetcher('https://tooloy.com/mcp',{
    method:'POST',signal:signal || AbortSignal.timeout(11000),
    headers:{accept:'application/json, text/event-stream','content-type':'application/json','MCP-Protocol-Version':'2025-06-18'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{product,...args}}})
  });
  if (!res.ok) throw Error('Source HTTP '+res.status);
  const raw=await res.text();
  if(raw.length>900000) throw Error('Invalid calendar response');
  const message=JSON.parse(raw.split(/\r?\n/).find(s=>s.startsWith('data:'))?.slice(5) || raw);
  if (!message.result || message.result.isError) throw Error('Source unavailable');
  return JSON.parse(message.result.content[0].text);
}

export async function queryTooloy(product, {offset=0,limit=50,...options}={}) {
  const data=await callTooloy(product,'list_reset_events',{offset,limit},options);
  if (data.product!==product || !Array.isArray(data.events) || !data.events.length) throw Error('Missing events');
  return data;
}

// Check announced dates separately. An announcement is never promoted merely because the clock advanced.
export async function currentEvents(product,options={}) {
  const [history,status]=await Promise.allSettled([
    queryTooloy(product,options),callTooloy(product,'get_reset_status',{},options)
  ]);
  if(history.status==='rejected')throw history.reason;
  const records=normalizeEvents(product,history.value);
  const overview=status.value?.products?.find(p=>p.product===product);
  const next=overview?.announced_upcoming_reset;
  if(next&&typeof next==='object'){
    const marker={...next,kind:'announcement',effective_at:next.effective_at||next.scheduled_at||next.announced_at};
    records.push(...normalizeEvents(product,{product,events:[marker]}));
  }
  return {records,statusAvailable:!!overview,checkedBySource:overview?.record_last_checked_at||null};
}
