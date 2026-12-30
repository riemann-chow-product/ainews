import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../service/index.js';
import { localDB } from './db.mjs';
import { pagesOrigin } from '../service/reader.js';
import { normalizeEvents } from '../lib/resets.js';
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
  return {get,post,call,drain:()=>Promise.all(tasks)};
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
  assert.ok((await get('/api/v1/free-tokens')).offers.length>=15);
  assert.ok((await get('/api/v1/weekly/latest')).total);
  assert.match(await (await call('/feed.xml')).text(),/<rss version="2.0">/);
  const mcp=async(method,params)=>(await post('/mcp',{id:1,jsonrpc:'2.0',method,params})).json();
  assert.equal((await mcp('tools/list')).result.tools.length,12);
  const tool=await mcp('tools/call',{name:'reset_status',arguments:{product:'grok'}});
  assert.equal(JSON.parse(tool.result.content[0].text).product,'grok');
  assert.equal((await call('/api/v1/unknown')).status,404);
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
