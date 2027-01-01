import { sources, sourcesById, topics } from '../lib/catalog.js';
import { filterNews, digest, stories, storyArchive } from '../lib/news.js';
import { dayOf, periodOf, DAY } from '../lib/time.js';
import { alertEvents, alertID, alertLabel } from '../lib/alerts.js';
import { productById, upcomingEvent } from '../lib/resets.js';
import { timeline } from '../lib/milestones.js';
import { summarize } from '../calendar.js';
import { articleId, lookupArchive, readIssue } from './archive.js';
import { news, monitor, leaderboard, priceHistory, platformStatus, exchange } from './data.js';
import { selectionPage } from './selection.js';
import { categories, isoWeek, mondayFromWeek, periods, listItems } from './compat.js';
import { pagesURL } from './reader.js';
import offers from '../data/offers.json' with {type:'json'};

const description={featured:'精选',all:'全部 AI 动态',hot:'热点榜',daily:'日报',weekly:'周报',monthly:'月报'};
const safe = s=>String(s).replace(/[<>&"']/g, c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const apiList=['featured','all','hot','items','stories','daily','weekly','monthly','topics','leaderboard','price-history','platform-status','free-tokens','sources','codex-resets','claude-resets','antigravity-resets','grok-bot-resets','minimax-resets','hot-topics','selected',...Object.keys(periods)];
const named = row=>({...row,publisher:sourcesById[row.source]?.name,page:pagesURL+'items/?id='+row.id});
export function feedXML(channel,rows,name=description[channel]) {
  const title='AINEWS · '+safe(name);
  const list=rows.map(row=>`<item><title>${safe(row.title)}</title><link>${safe(row.link)}</link><guid isPermaLink="false">${safe(row.id)}</guid><pubDate>${new Date(row.time).toUTCString()}</pubDate><description>${safe(row.text)}</description></item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${title}</title><link>${pagesURL}${channel}/</link><description>AI 新闻、模型和工具进展</description><language>zh-CN</language><ttl>20</ttl>${list}</channel></rss>`;
}

export async function api(path,params,env,ctx) {
  const [resource,sub] = path.split('/');
  const kind=Object.hasOwn(periods,resource)?periods[resource]:resource==='hot-topics'?'hot':resource;
  if (!path) return {name:'AINEWS',version:1,resources:apiList,home:pagesURL};
  if (!apiList.includes(kind)) return null;
  const n=Number(params.get('limit')||30);
  const limit=Number.isInteger(n) ? Math.max(1, Math.min(100,n)) : 30;
  const offset=Math.max(0,Math.trunc(Number(params.get('offset'))||0));
  if(kind.endsWith('-resets')) {
    const id=kind.slice(0,-7).replace('grok-bot','grok');
    if(!Object.hasOwn(productById,id))return null;
    const {events,...info}=await monitor(id,env,ctx);
    const today=dayOf();
    const stats=summarize(events.filter(e=>e.date>=dayOf(Date.now()-89*DAY) && e.date<=today));
    if(sub==='status') return {...info,today,stats,latest:events.find(e=>['reset','credit'].includes(e.kind)),upcoming:upcomingEvent(events,today)};
    const selected=sub==='recent'?events.filter(e=>e.date>=dayOf(Date.now()-6*DAY)):events;
    return {...info,today,stats,events:params.has('date')?selected.filter(e=>e.date===params.get('date')):selected};
  }
  if(kind==='platform-status')return platformStatus(env,ctx);
  if(kind==='price-history')return priceHistory(env,ctx,params.get('model'));
  if(kind==='leaderboard') return leaderboard(env,ctx);
  if(kind==='free-tokens') return {offers,exchange:await exchange(env,ctx)};
  if(kind==='items'&&params.has('ids')){
    const ids=params.get('ids').split(',');
    if(!ids.length||ids.length>80||!ids.every(articleId))return null;
    return {items:(await lookupArchive(env.DB,ids)).map(named)};
  }
  const data=await news(env,ctx);
  const {checkedAt,items}=data;
  if(kind==='selected'){
    if(!['snapshot','changes'].includes(sub))return null;
    return selectionPage(env.DB,sub,items,params,limit);
  }
  if(kind==='items'&&!sub&&!params.has('id'))return {checkedAt,...listItems(items,params,limit,named)};
  if(kind==='sources') return {checkedAt,sources:sources.map((s,i)=>({...s,...data.sources[i]}))};
  if(kind==='topics') {
    if(sub) {
      const topic=topics.find(t=>t.id===sub);
      if(!topic)return null;
      const rows=timeline(items,sub);
      return {id:sub,name:topic.name,type:topic.type,checkedAt,total:rows.length,offset,
        entries:rows.slice(offset,offset+limit).map(r=>r.id?named(r):{...r,kind:'milestone'})};
    }
    return {checkedAt,topics:topics.map(({id,name,type})=>({id,name,type,count:timeline(items,id).length}))};
  }
  if(kind==='hot' || kind==='stories') {
    const groups=kind==='hot'?stories(items):storyArchive(items);
    if(kind==='stories'&&!sub&&!params.has('id'))return {checkedAt,total:groups.length,offset,stories:groups.slice(offset,offset+limit)};
    if(resource==='hot-topics') return {checkedAt,items:groups.slice(0,10).map((s,i)=>({
      rank:i+1,storyPublicId:s.id,title:s.main.title,sources:s.providers,reports:s.items.length,
      links:{story:pagesURL+'story/?id='+s.id}}))};
    if(sub || params.has('id')){
      const search=sub||params.get('id');
      const group=groups.find(g=>g.items.some(item=>item.id===search))||stories(items).find(g=>g.items.some(item=>item.id===search));
      if(!group)return null;
      const related=groups.filter(g=>g.id!==group.id&&g.main.tags.some(tag=>group.main.tags.includes(tag))).slice(0,4);
      return {...group,summary:group.main.summary||group.main.title,
        related:related.map(g=>({id:g.id,title:g.main.title,page:pagesURL+'story/?id='+g.id}))};
    }
    return {checkedAt,stories:groups.slice(offset,offset+(kind==='hot'?Math.min(10,limit):limit))};
  }
  if(['daily','monthly','weekly'].includes(kind)) {
    const date=sub==='latest'?null:sub||params.get('date');
    const issue=await readIssue(env.DB,kind,kind==='weekly'&&date?mondayFromWeek(date):date,items);
    if(!issue)return null;
    if(resource!==kind&&!sub&&!date){
      const index=issue.archive.map(r=>({...r,key:kind==='weekly'?isoWeek(r.key):r.key}));
      return {checkedAt,total:index.length,items:index.slice(offset,offset+limit)};
    }
    return {checkedAt,...issue,...(kind==='weekly'?{week:isoWeek(issue.key)}:{})};
  }
  if(kind==='items') {
    const id=sub || params.get('id');
    const item=items.find(i=>i.id===id)||(await lookupArchive(env.DB,[id]))[0];
    return item ? named(item) : null;
  }
  const results=filterNews(items,{q:params.get('q'),pick:kind==='featured',first:params.get('channel')==='firstParty',
    category:params.get('category'),tags:params.getAll('tag'),source:params.get('source'),date:params.get('date'),
    min:Number(params.get('min')),since:params.get('since'),until:params.get('until')});
  return {checkedAt,total:results.length,offset,items:results.slice(offset,offset+limit).map(named)};
}

export async function rss(channel,env,ctx,category='') {
  if(category&&!Object.hasOwn(categories,category))return null;
  const full=channel==='full';
  if(full)channel='featured';
  const {items}=await news(env,ctx);
  if(!Object.hasOwn(description,channel)) return null;
  let entries;
  if (['daily','weekly','monthly'].includes(channel)) {
    const keys=[...new Set(items.map(item=>periodOf(item.day,channel)))];
    entries=keys.slice(0,30).map(key=>{
      const d=digest(items,channel,key);
      return {id:channel+'-'+key,time:d.top.time,title:key+' '+description[channel]+' · '+d.top.title,
        link:pagesURL+channel+'/?date='+key,text:d.picks.map(i=>i.title).join('\n')};
    });
  } else {
    const rows=channel==='hot'?stories(items).slice(0,10).map(s=>s.main):filterNews(items,{pick:channel==='featured',category:categories[category]});
    entries=rows.slice(0,50).map(row=>({id:row.id,time:row.time,title:row.title,link:pagesURL+'items/?id='+row.id,
      text:sourcesById[row.source].name+' · '+(row.summary || row.title)+(full?'\n'+row.category+' · '+row.tags.join(', ')+'\n'+pagesURL+'items/?id='+row.id:'')+'\n'+row.url}));
  }
  return feedXML(channel,entries);
}

const string={type:'string'};
const tool=(name,description,properties,required=[])=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true}});
const limit={type:'integer',minimum:1,maximum:20};
const tools=[
  tool('search_news','Search recent AI news, returning the publisher and original article URL.',{q:string,tag:string,category:string,limit}),
  tool('top_picks','Read the latest curated AI news.',{limit}),
  tool('trending','Read the highest-activity story clusters of the last 48 hours.',{limit}),
  tool('get_digest','Read a daily, weekly or monthly digest in Beijing time.',{period:{enum:['daily','weekly','monthly'],type:'string'},date:string}),
  tool('reset_history','Get a quota reset calendar and current 90-day statistics.',{product:{enum:Object.keys(productById),type:'string'},date:string},['product']),
  tool('reset_status','Check the latest confirmed reset or credit and next forecast.',{product:{enum:Object.keys(productById),type:'string'}},['product']),
  tool('rank_models','Compare Arena rankings and published token prices.',{axis:string,limit}),
  tool('free_offers','List verified free AI product offers with official terms and claim links.',{}),
  tool('list_topics','Find AI topics, or read a timeline with an optional topic ID.',{id:string,limit}),
  tool('read_item','Look up an item by its AINEWS identifier.',{id:string},['id']),
  tool('get_story','Read the coverage and timeline of a story.',{id:string},['id']),
  tool('list_sources','Read current source health and sync times.',{})
];

async function call(name,args,env,ctx) {
  const table={search_news:'all',top_picks:'featured',trending:'hot',rank_models:'leaderboard',free_offers:'free-tokens',
    list_topics:'topics',read_item:'items',get_story:'stories',list_sources:'sources'};
  let path=table[name];
  if(name==='list_topics'&&args.id&&topics.some(t=>t.id===args.id))path='topics/'+args.id;
  if(name==='get_digest') path=['daily','monthly','weekly'].includes(args.period)?args.period:'daily';
  if(name==='reset_status'||name==='reset_history') {
    if(!Object.hasOwn(productById,args.product)) throw Error('Unknown product');
    path=productById[args.product].route+'s'+(name==='reset_status'?'/status':'');
  }
  const p=new URLSearchParams(args);
  const n=Math.min(20,Math.max(1,Math.floor(Number(args.limit)||8)));
  p.set('limit',String(n));
  const value=await api(path,p,env,ctx);
  if(!value) throw Error('No matching record');
  if(name==='rank_models') {
    const axis=value.axes.find(a=>a.id===args.axis)||value.axes[0];
    const models=value.models.filter(m=>m.scores[axis.id]).sort((a,b)=>a.scores[axis.id].rank-b.scores[axis.id].rank)
      .slice(0,n).map(m=>({name:m.name,company:m.company,input:m.input,output:m.output,...m.scores[axis.id]}));
    return {axis,source:value.source,credit:value.credit,priceUnit:'USD per million tokens',models};
  }
  if(name==='get_digest') {
    const {archive,available,sections,...edition}=value;
    return edition;
  }
  if(name==='reset_history') value.events=value.events.slice(0,30);
  return value;
}

export async function mcp(req,env,ctx) {
  if(req.method!=='POST') return new Response(null,{status:405,headers:{allow:'POST'}});
  if(Number(req.headers.get('content-length'))>32000) return new Response(null,{status:413});
  const raw=await req.text();
  let msg;
  try {msg=JSON.parse(raw);}catch{}
  const id=msg?.id??null;
  const reply=body=>Response.json({jsonrpc:'2.0',id,...body});
  const error=(code,message)=>reply({error:{code,message}});
  if(!msg || raw.length>32000 || msg.jsonrpc!=='2.0') return error(-32600,'Invalid request');
  if(msg.method?.startsWith('notifications/')) return new Response(null,{status:202});
  const capabilities={tools:{}},serverInfo={name:'ainews',version:'2.0.0'};
  if(msg.method==='server/discover') return reply({result:{supportedVersions:['2026-07-28'],capabilities,serverInfo}});
  if(msg.method==='initialize') return reply({result:{protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25','2026-07-28'].includes(msg.params?.protocolVersion)?msg.params.protocolVersion:'2025-06-18',capabilities,serverInfo}});
  if(msg.method==='ping') return reply({result:{}});
  if(msg.method==='tools/list') return reply({result:{tools}});
  if(msg.method!=='tools/call') return error(-32601,'Method not found');
  const {name,arguments:args={}}=msg.params||{};
  if(!tools.some(t=>t.name===name)) return error(-32602,'Unknown tool');
  try{
    const data=await call(name,args,env,ctx);
    return reply({result:{content:[{type:'text',text:JSON.stringify(data)}]}});
  }catch{return reply({result:{isError:true,content:[{type:'text',text:'Record not available. Check the query and retry later.'}]}});}
}

export async function resetFeed(id,env,ctx){
  if(!Object.hasOwn(productById,id))return null;
  const product=productById[id];
  const {events}=await monitor(id,env,ctx);
  const rows=alertEvents(events).map(row=>{
    const posted=row.sources?.find(s=>/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(s.posted))?.posted;
    const when=(row.kind==='forecast'&&posted?posted:row.date+' '+(row.time||'00:00')).replace(' ','T');
    return {
      id:id+'-'+alertID(row),
      title:product.name+' · '+alertLabel(row)+' · '+row.date,
      link:pagesURL+product.route+'/?date='+row.date,
      time:Math.min(Date.parse(when+':00+08:00'),Date.parse(row.date+'T'+(row.time||'00:00')+':00+08:00')),
      text:[row.undated?'尚未公布到账时间':row.date+' '+(row.time||'')+' GMT+8',row.scope,row.note].filter(Boolean).join(' · ')
    };
  }).sort((a,b)=>b.time-a.time);
  return feedXML(product.route,rows,product.name+' 额度更新');
}
