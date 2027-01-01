import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../service/index.js';
import { localDB } from './db.mjs';
import { pagesOrigin } from '../service/reader.js';
import { normalizeEvents } from '../lib/resets.js';
import { storeArchive, readIssue, periodBounds } from '../service/archive.js';
import { parseFeed } from '../service/sources.js';

function environment(t) {
  const DB=localDB();
  t.after(()=>DB.close());
  const tasks=[];
  const ctx={waitUntil:task=>tasks.push(task)};
  const call=(path,init)=>worker.fetch(new Request('https://example.test'+path,init),{DB},ctx);
  const get=async path=>{
    const response=await call(path);
    assert.equal(response.status,200,path);
    return response.json();
  };
  const post=(path,payload,headers={})=>call(path,{method:'POST',body:JSON.stringify(payload),
    headers:{origin:pagesOrigin,'content-type':'application/json',...headers}});
  return {DB,get,post,call,drain:()=>Promise.all(tasks)};
}

test('agent APIs and feeds remain useful on an upstream outage',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('not available',{status:503}));
  const {get,post,call,drain}=environment(t);
  const list=await get('/api/v1/featured?limit=2');
  assert.equal(list.items.length,2);
  const item=await get('/api/v1/items/'+list.items[0].id);
  assert.equal(item.url,list.items[0].url);
  for(const key of ['codex','antigravity','claude','grok-bot','minimax']) {
    const calendar=await get('/api/v1/'+key+'-resets');
    assert.ok(calendar.events.length>3);
    assert.ok(calendar.stale);
    const status=await get('/api/v1/'+key+'-resets/status');
    assert.ok(status.latest.date);
  }
  assert.equal((await get('/api/v1/leaderboard')).axes.length,8);
  const credits=await get('/api/v1/free-tokens');
  assert.ok(credits.offers.length>=55&&credits.exchange.rate>0);
  const topics=await get('/api/v1/topics');
  assert(topics.topics.length>=68&&topics.topics.every(t=>t.count>0));
  const history=await get('/api/v1/topics/openai?limit=100');
  assert(history.entries.some(row=>row.kind==='milestone'));
  assert.equal((await call('/api/v1/topics/unknown')).status,404);
  assert.ok((await get('/api/v1/weekly/latest')).total);
  assert.match(await (await call('/feed.xml')).text(),/<rss version="2.0">/);
  const mcp=async(method,params)=>(await post('/mcp',{id:1,jsonrpc:'2.0',method,params})).json();
  assert.equal((await mcp('tools/list')).result.tools.length,12);
  const tool=await mcp('tools/call',{name:'reset_status',arguments:{product:'grok'}});
  assert.equal(JSON.parse(tool.result.content[0].text).product,'grok');
  assert.equal((await call('/api/v1/unknown')).status,404);
  await drain();
});

test('older links, saved items and previous editions survive feed rotation',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}));
  const {DB,get,call,drain}=environment(t);
  const old={id:'old-story',source:'openai',title:'Original title',time:Date.parse('2020-02-29T12:00:00Z'),
    day:'2020-02-29',url:'https://example.org/old',category:'模型',tags:['openai'],score:72};
  await storeArchive(DB,[old]);
  await storeArchive(DB,[{...old,title:'Correction'}, {...old,id:'other-item',source:'googleai'}]);
  assert.equal((await get('/api/v1/items/old-story')).title,'Correction');
  const lookup=await get('/api/v1/items?ids=old-story,other-item,old-story');
  assert.equal(lookup.items.length,2);
  assert.equal((await call('/api/v1/items?ids=bad%20id')).status,404);
  assert.deepEqual(periodBounds('monthly','2020-02'),['2020-02-01','2020-03-01']);
  assert.equal(periodBounds('weekly','2020-02-27'),null);
  for(const [period,date] of [['daily','2020-02-29'],['weekly','2020-02-24'],['monthly','2020-02']]){
    const report=await get('/api/v1/'+period+'/'+date);
    assert.equal(report.total,2);
    assert.equal(report.sources,2);
    assert.equal(report.picks.length,2);
    assert(report.archive.find(r=>r.key===date));
  }
  const combined=await readIssue(DB,'daily',old.day,[old]);
  assert.equal(combined.total,2);
  await drain();
});

test('public discovery, ETags, categorized RSS, time windows and Markdown are consistent',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('unavailable',{status:503}));
  const {get,call,drain}=environment(t);
  const spec=await get('/openapi-v1.json');
  assert.equal(spec.openapi,'3.1.0');
  assert(Object.hasOwn(spec.paths,'/codex-resets/status'));
  const response=await call('/llms.txt');
  assert.match(await response.text(),/agent\/weekly/);
  const tag=response.headers.get('etag');
  assert(tag);
  const unmodified=await call('/llms.txt',{headers:{'if-none-match':tag}});
  assert.equal(unmodified.status,304);
  assert.equal(await unmodified.text(),'');
  assert.equal((await call('/api/sync')).headers.get('etag'),null);
  const md=await call('/api/v1/agent/topic?id=openai');
  assert.match(md.headers.get('content-type'),/text\/markdown/);
  assert.match(await md.text(),/OpenAI/);
  for(const path of ['latest','daily','weekly','monthly','free-tokens','leaderboard','codex-resets']){
    const r=await call('/api/v1/agent/'+path);
    assert.equal(r.status,200,path);
    assert.match(await r.text(),/^# AINEWS/);
  }
  for(const path of ['all','category/paper','full','daily','weekly','monthly']){
    const xml=await call('/feed/'+path+'.xml');
    assert.match(await xml.text(),/<channel>/);
  }
  assert.equal((await call('/feed/category/unknown.xml')).status,404);
  assert.equal((await call('/api/v1/items?window=2years')).status,400);
  assert.equal((await call('/api/v1/items?cursor=bad-cursor')).status,400);
  const month=await get('/api/v1/monthlies/latest');
  const list=await get('/api/v1/monthlies');
  assert.equal(list.items[0].key,month.key);
  const week=(await get('/api/v1/weeklies')).items[0].key;
  assert.match(week,/^\d{4}-W\d\d$/);
  assert.equal((await get('/api/v1/weeklies/'+week)).week,week);
  const snap=await get('/api/v1/selected/snapshot?limit=2');
  assert.equal(snap.items.length,2);
  assert(snap.page.nextCursor);
  await drain();
});

test('user-specific records only merge newer edits and honor deletion',async t=>{
  const {call,post}=environment(t);
  const alice={'oai-authenticated-user-id':'A','oai-authenticated-user-email':'alice@example.test'};
  const bob={...alice,'oai-authenticated-user-id':'B'};
  const entry={category:'saved',item:'sample',changed:123,value:1};
  const send=(row,user)=>post('/api/sync',{updates:[row]},user);
  assert.equal((await send(entry)).status,401);
  assert.equal((await send(entry,{...alice,origin:'https://unrelated.example'})).status,403);
  assert.equal((await send({...entry,item:'<p>'},alice)).status,400);
  assert.deepEqual((await (await send(entry,alice)).json()).updates,[entry]);
  assert.deepEqual((await (await call('/api/sync',{headers:bob})).json()).updates,[]);
  await send({...entry,changed:124,value:null},alice);
  assert.equal((await (await send(entry,alice)).json()).updates[0].value,null);
  assert.equal((await call('/api/sync',{headers:alice})).headers.get('cache-control'),'no-store');
});

test('feedback is private, validated, rate limited, and recorded in D1',async t=>{
  const {post,call}=environment(t);
  assert.equal((await post('/api/feedback',{kind:'bug',message:'x'})).status,400);
  const form={kind:'correction',message:'A correction with an original source'};
  for(let i=0;i<8;i++) assert.equal((await post('/api/feedback',form)).status,201);
  assert.equal((await post('/api/feedback',form)).status,429);
  assert.equal((await call('/api/feedback')).status,401);
});

test('RSS parser returns plain text, strips tracking parameters and rejects unsafe links',()=>{
  const source={id:'openai',name:'OpenAI',type:'official'};
  const body='<rss><channel><item><title><![CDATA[<b>AI title</b>]]></title><link>https://example.org/title?utm_source=reader</link><pubDate>2025-01-01</pubDate></item><item><title>unsafe</title><link>javascript:bad</link><pubDate>2025-01-02</pubDate></item></channel></rss>';
  const rows=parseFeed(source,body);
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,'https://example.org/title');
  assert.equal(rows[0].title,'AI title');
});

test('UTC signals convert to Beijing dates and upcoming grants are not counted yet',()=>{
  const rows=normalizeEvents('grok',{product:'grok',events:[
    {kind:'reset',effective_at:'2026-01-01T17:30:00Z'},
    {kind:'banked',effective_at:'2027-01-01T17:30:00Z'}
  ]},Date.parse('2026-05-01'));
  assert.equal(rows[0].date,'2026-01-02');
  assert.equal(rows[0].time,'01:30');
  assert.equal(rows[1].kind,'forecast');
});

test('Reset RSS has dated Pages links, scoped event IDs and a bounded product list',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('offline',{status:503}));
  const {call,drain}=environment(t);
  for(const id of ['codex','claude','antigravity','minimax','grok']){
    const res=await call('/feed/resets/'+id+'.xml');
    assert.equal(res.status,200);
    assert.match(res.headers.get('content-type'),/rss\+xml/);
    const xml=await res.text();
    assert.match(xml,/<rss version="2.0">/);
    assert(xml.includes('github.io/ainews/'+(id==='grok'?'grok-bot':id)+'-reset/?date='));
    const keys=[...xml.matchAll(/<guid[^>]*>([^<]+)<\/guid>/g)].map(x=>x[1]);
    assert(keys.length>0&&keys.every(key=>key.startsWith(id+'-')));
    assert.equal(new Set(keys).size,keys.length);
  }
  assert.equal((await call('/feed/resets/other.xml')).status,404);
  await drain();
});

test('price history combines dated catalog evidence with cached live observations',async t=>{
  const {get,call,drain}=environment(t);
  let requests=0;
  const id='deepseek-v4-pro';
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,'https://models.dev/api.json');requests++;
    return Response.json({deepseek:{models:{[id]:{id,cost:{input:.5,output:1.5}}}}});
  });
  const path='/api/v1/price-history?model=deepseek%2F'+id;
  const first=await get(path);
  assert(first.stale);
  assert(first.history.some(p=>p.sha&&p.day==='2026-06-30'));
  await drain();
  const latest=await get('/api/v1/price-history');
  assert.deepEqual(latest.rates['deepseek/'+id],[.5,1.5]);
  assert.equal(latest.stale,false);
  const record=await get(path);
  assert.equal(record.history.at(-1).input,.5);
  assert.equal(new Set(record.history.map(p=>p.day)).size,record.history.length);
  assert.equal((await call('/api/v1/price-history?model=missing')).status,404);
  assert.equal(requests,1);
});

test('platform status caches independent official data and never reports a failed request as healthy',async t=>{
  let down=false,requests=0;
  t.mock.method(globalThis,'fetch',async url=>{
    requests++;
    const host=new URL(url).hostname;
    if(down||host==='status.deepseek.com')return new Response('unavailable',{status:503});
    if(host==='status.cloud.google.com')return Response.json([]);
    return Response.json({status:{indicator:'none'},incidents:[],components:[{name:'Copilot',status:'operational'}]});
  });
  const {get,DB}=environment(t);
  const read=async()=>(await get('/api/v1/platform-status')).services;
  const all=await read();
  assert(all.length>=6);
  assert.equal(all.find(x=>x.id==='openai').state,'normal');
  assert.equal(all.find(x=>x.id==='deepseek').state,'unknown');
  const count=requests;await read();assert.equal(requests,count);
  await DB.prepare("UPDATE feed_cache SET next_try=0 WHERE source='health:openai'").run();
  down=true;
  const previous=await read();
  assert.equal(previous.find(x=>x.id==='openai').state,'unknown');
  assert.equal(previous.find(x=>x.id==='openai').stale,true);
  assert.equal(previous.find(x=>x.id==='github').state,'normal');
});
