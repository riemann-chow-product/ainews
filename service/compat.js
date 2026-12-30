import { DAY, weekOf, isDate } from '../lib/time.js';
import { filterNews } from '../lib/news.js';
import { fail } from './reader.js';

export const categories={'ai-models':'模型','ai-products':'产品',industry:'行业',paper:'论文',tip:'教程',opinion:'观点'};
export const periods={dailies:'daily',weeklies:'weekly',monthlies:'monthly'};
const slugs=Object.fromEntries(Object.entries(categories).map(([slug,name])=>[name,slug]));
export const slugFor=value=>slugs[value]||value;

export function isoWeek(monday) {
  const year=new Date(Date.parse(monday)+3*DAY).getUTCFullYear();
  const first=weekOf(year+'-01-04');
  return year+'-W'+String(1+(Date.parse(monday)-Date.parse(first))/(DAY*7)).padStart(2,'0');
}
export function mondayFromWeek(key) {
  const parts=/^(\d{4})-W(\d{2})$/.exec(key);
  if(!parts)return key;
  const start=weekOf(parts[1]+'-01-04');
  const monday=new Date(Date.parse(start)+(Number(parts[2])-1)*7*DAY).toISOString().slice(0,10);
  if(!isDate(monday)||isoWeek(monday)!==key)throw fail(400,'Invalid ISO week');
  return monday;
}

export function listItems(rows, params, limit, named, now=Date.now()) {
  const mode=params.get('mode')||'selected';
  const scope=params.get('window')||'7d';
  const category=params.get('category')||'';
  const timeField=params.get('by')||'timeline';
  const windowMs={'24h':DAY,'48h':2*DAY,'7d':7*DAY};
  if(!['selected','all'].includes(mode)||!Object.hasOwn(windowMs,scope)||
    !['timeline','published'].includes(timeField)||category&&!Object.hasOwn(categories,category)&&!slugs[category])
    throw fail(400,'Invalid mode, window, by or category');
  const start=now-windowMs[scope];
  const pool=filterNews(rows.filter(r=>r.time>=start&&r.time<=now),{
    pick:mode==='selected',first:params.get('channel')==='firstParty',
    q:params.get('q'),source:params.get('source'),tags:params.getAll('tag'),
    category:categories[category]||category,min:Number(params.get('min'))
  });
  const cursor=params.get('cursor');
  const index=cursor?pool.findIndex(i=>i.id===cursor)+1:0;
  if(cursor&&!index)throw fail(400,'Invalid cursor');
  const active=pool.slice(index,index+limit);
  const hasMore=index+active.length<pool.length;
  const items=active.map(row=>({...named(row),publicId:row.id,
    publishedAt:new Date(row.time).toISOString(),category:slugFor(row.category)}));
  return {mode,window:scope,by:timeField,total:pool.length,items,
    page:{hasMore,nextCursor:hasMore?active.at(-1).id:null}};
}
