import {test} from 'node:test';
import assert from 'node:assert/strict';
import { claimKey, offerDue, offerCalendar } from '../lib/credit-alerts.js';
import { priceChange, priceSeries, changedRates, ratesFor } from '../lib/rates.js';
import { modelCost, cycleDay, nextCycle, claimed, price, frontier, csv } from '../lib/cost.js';
import { validUpdate, snapshot, mergeUpdates } from '../lib/sync.js';
import { filterNews, stories, digest, cleanURL, tidySummary } from '../lib/news.js';
import { promptFields, fillPrompt, promptCatalog } from '../lib/prompts.js';
import { currentEvents, combineEvents, upcomingEvent } from '../lib/resets.js';
import { summarize } from '../calendar.js';
import archive from '../data/resets.json' with {type:'json'};
import { weekOf } from '../lib/time.js';
import {parseFeed} from '../service/sources.js';
import { normalizeStatus, publicSummary, platforms } from '../lib/platforms.js';
import { recommend } from '../lib/advisor.js';
import {price as matchPrice} from '../service/rank.js';

test('reset calculations survive dates without times and keep unconfirmed events separate',()=>{
  const rows=[{kind:'reset',date:'2026-02-01',time:''},{kind:'reset',date:'2026-02-03',time:'12:00'},{kind:'forecast',date:'2026-02-04'}];
  assert.equal(summarize(rows).median,'2.5');
  const merged=combineEvents('claude',[{...rows[0],id:'one'}],[{...rows[2],id:'one'}]);
  assert.equal(merged[0].kind,'reset');
});
test('one post may include both an automatic reset and a separate banked credit',()=>{
  const date='2026-06-18', id='2067399435009622521', time='09:00';
  const row={date,id,time,kind:'reset'};
  const merged=combineEvents('codex',[row,{...row,kind:'credit'}],[row,{...row,kind:'forecast'}]);
  const pair=merged.filter(e=>e.id===id);
  assert.equal(pair.length,2);
  assert(pair.every(r=>r.note));
  assert.equal(summarize(pair).credits,1);assert.equal(summarize(pair).resets,1);
  assert.equal(combineEvents('claude',[{...row,id:'2120275296637321476'}])[0].kind,'credit');
});
test('a pending card is not a confirmed reset and two separate grants on a day both count',()=>{
  const rows=combineEvents('minimax',archive.entries.minimax);
  const window=rows.filter(e=>e.date>='2026-10-02'&&e.date<='2026-12-30');
  const forecast=upcomingEvent(window,'2026-12-30');
  assert.equal(forecast.grant,'credit');assert(forecast.undated);
  assert.equal(window.find(e=>e.date==='2026-12-29').phase,'in_progress');
  assert.deepEqual(summarize(window),{resets:3,credits:4,latest:'2026-12-24',median:'6.3'});
  assert.equal(summarize([...window,...window]).credits,4);
  assert.equal(upcomingEvent([...window,{kind:'credit',date:'2027-01-01'}],'2027-01-02'),null);
});
test('query history and separately reported forecast through public MCP',async()=>{
  const fetcher=async(_,init)=>{
    const request=JSON.parse(init.body);
    const data=request.params.name==='list_reset_events'?
      {product:'claude',events:[{kind:'reset',effective_at:'2025-05-30T16:05:00Z'}]}:
      {products:[{product:'claude',announced_upcoming_reset:{kind:'banked',effective_at:'2099-05-15T00:00:00Z'}}]};
    return new Response('event: message\ndata: '+JSON.stringify({result:{content:[{type:'text',text:JSON.stringify(data)}]}})+'\n\n');
  };
  const {records,statusAvailable}=await currentEvents('claude',{fetcher});
  assert.equal(records[0].date,'2025-05-31');assert.equal(records[1].kind,'forecast');assert(statusAvailable);
});
test('news cleaning, keyword intersection, groups and reports',()=>{
  assert.equal(cleanURL('javascript:alert(1)'),'');
  assert.equal(cleanURL('https://name:pass@host.example/page'),'');
  assert.equal(tidySummary('一段可读的正文 <span data-lark-record-data="{'),'一段可读的正文');
  const feed='<rss><channel><item><title>Google releases Gemini model</title><link>https://example.org/a</link><pubDate>2026-09-19T07:00:00Z</pubDate><description>Some useful text &lt;span data-lark-record-data="abc"</description></item></channel></rss>';
  const [a]=parseFeed({id:'deepmind',name:'Google DeepMind',type:'official'},feed,Date.parse('2026-09-20'));
  const b={...a,id:'b',source:'aws',time:a.time-60_000};
  assert.equal(a.summary,'Some useful text');
  assert.equal(filterNews([a,b],{pick:true,q:'Gemini Google',tags:['gemini'],source:'deepmind'}).length,1);
  assert.equal(filterNews([a],{since:'2026-09-20'}).length,0);
  assert.equal(stories([a,b],a.time+2000)[0].providers,2);
  assert.equal(stories([a],a.time+50*3600*1000).length,0);
  assert.equal(digest([a,b],'weekly',weekOf(a.day)).total,2);
  assert.equal(digest([a,b],'monthly','2026-08').total,0);
  assert.equal(weekOf('2027-01-01'),'2026-12-28');
});
test('price calculator preserves missing prices, original currency and provider identity',()=>{
  assert.equal(modelCost({input:2,output:5},1e6,2e5),3);
  assert.equal(modelCost({input:2,output:null},1e6,2e5),null);
  assert.equal(modelCost({input:0},1e6,0),0);
  assert.equal(price(null),'—');assert.equal(price(.5,7),'¥3.5');
  const m={id:'alpha',name:'Alpha',cost:{input:1,output:2},limit:{context:4096}};
  const providers={vendor:{models:{a:m}}};
  assert.equal(matchPrice('Alpha (high)','vendor',providers).input,1);
  assert.equal(matchPrice('Alpha','other',providers).input,null);
  providers.vendor.models.b={...m,id:'alpha-custom'};
  assert.equal(matchPrice('Alpha','vendor',providers).input,null);
  assert.match(csv([['=SUM(1,2)']]),/['"]'=SUM/);
});
test('price frontier considers the best cheaper option and excludes missing costs',()=>{
  const rows=[{key:'a',cost:2,score:3},{key:'b',cost:2,score:4},{key:'c',cost:1,score:2},
    {key:'d',cost:3,score:3},{key:'e',cost:null,score:10}];
  const {leaders,better}=frontier(rows);
  assert.deepEqual(leaders.map(r=>r.key),['c','b']);
  assert.equal(better.get('a').key,'b');assert.equal(better.get('d').key,'b');
});
test('claim cycles use provider time, fall back to Beijing, and roll into a new year',()=>{
  const daily={cycle:'daily',resetUtc:'00:00'},monthly={cycle:'monthly'};
  const last=Date.parse('2026-12-31T15:59:59Z'),after=last+1000;
  assert.equal(cycleDay(daily,after),'2026-12-31');
  assert.equal(cycleDay(monthly,after),'2027-01-01');
  assert.equal(nextCycle(monthly,last),after);
  assert.equal(nextCycle(daily,last),Date.parse('2027-01-01T00:00Z'));
  assert(claimed(monthly,'2026-12-01',last));assert(!claimed(monthly,'2026-12-31',after));
  assert(claimed({cycle:'once'},'2020-01-01',after));
});
test('updated reading data merges by timestamp, including removals',()=>{
  const row={category:'read',item:'id-1',changed:12,value:1};
  const removed={...row,changed:13,value:null};
  assert.deepEqual(mergeUpdates([removed],[row]),[removed]);
  assert(!snapshot(mergeUpdates([row],[removed]),'read').size);
  assert.equal(validUpdate({...row,item:'<script>'}),false);
  assert.equal(validUpdate({...row,changed:Date.now()+3_600_000}),false);
});
test('editable prompts keep input literal without recursive expansion',()=>{
  assert(promptCatalog.length>=28);
  for(const item of promptCatalog)assert(promptFields(item.body).length>0);
  assert.equal(fillPrompt('【a】【b】',{a:'【b】',b:'ok'}),'【b】ok');
  assert.equal(fillPrompt('【a】',{a:'  '}),'【a】');
});

test('credit reminders observe the claim ledger and separate actual expiry from rollover',()=>{
  const now=Date.parse('2027-01-01T23:30:00Z');
  const w={id:'demo',cycle:'daily',resetUtc:'00:00',lead:60,closing:true,renewal:true,expiry:now+1200000};
  const claims=new Map([[claimKey(w,now),'2027-01-01']]);
  const due=watch=>offerDue(watch,claims,now);
  const first=due(w);
  assert.deepEqual(first.due.map(x=>x.type),['expiry']);
  assert.equal(due(first.updated).due.length,0);
  claims.clear();
  const second=due(first.updated);
  assert.deepEqual(second.due.map(x=>x.type),['closing']);
  assert.equal(due(second.updated).due.length,0);
  const next=offerDue(second.updated,claims,now+1800000);
  assert.deepEqual(next.due.map(x=>x.type),['renewal']);
  assert.equal(offerDue(next.updated,claims,now+3600000).due.length,0);
  const once={...w,cycle:'once',expiry:null};
  assert.deepEqual(due(once).due,[]);
  const cal=offerCalendar('test','A,B',[{type:'expiry',label:'Credit',time:w.expiry,lead:15}],'https://example.org/',now);
  assert(cal.includes('DTSTART:20270101T235000Z\r\n'));
  assert(cal.includes('TRIGGER:-PT15M'));
  assert(cal.includes('SUMMARY:A\\,B'));
});

test('price changes never infer missing, zero-base or cross-provider amounts',()=>{
  const id='a/model';
  assert.equal(priceChange(2,1.5),-25);
  assert.equal(priceChange(0,1),null);
  assert.equal(priceChange(1,0),-100);
  const rates=ratesFor([{provider:'a',modelId:'model',input:2,output:4},{provider:'b',modelId:'model',input:null,output:3}]);
  assert.deepEqual(rates,{[id]:[2,4]});
  assert.equal(priceSeries([{day:'2026-12-20',rates},{day:'2026-12-20',rates}],id).length,1);
  const watch={[id]:{time:1,pair:[3,4]}};
  assert.equal(changedRates(watch,{checkedAt:2,rates}).length,1);
  assert.equal(changedRates(watch,{checkedAt:2,stale:true,rates}).length,0);
  assert.equal(changedRates(watch,{checkedAt:1,rates}).length,0);
  assert.equal(changedRates(watch,{checkedAt:3,rates:{[id]:[3,4]}}).length,0);
});

test('model recommendations enforce workload budgets, actual task coverage and unique providers',()=>{
  const base={input:2,output:4,provider:'demo',modelId:'a',scores:{coding:{rank:2}},taskRanks:{creative_writing:1,math:2,hard_prompts:4}};
  const models=[base,{...base,scores:{coding:{rank:6}}},{...base,modelId:'b',input:1,taskRanks:{math:1},scores:{coding:{rank:3}}},
    {...base,provider:'second',output:5,scores:{coding:{rank:1}}},{...base,modelId:'c',input:null}];
  const o={task:'coding',input:1000000,output:1000000,budget:6};
  assert.deepEqual(recommend(models,o).map(r=>r.rank),[2,3]);
  assert.equal(recommend(models,{...o,priority:'cost'})[0].id,'demo/b');
  assert.equal(recommend(models,{...o,task:'reasoning'})[0].rank,3);
  assert.equal(recommend(models,{...o,task:'writing'})[0].rank,1);
  assert.equal(recommend(models,{...o,task:'reasoning',budget:5}).length,0);
  assert.equal(recommend(models,{...o,budget:7})[0].provider,'second');
  assert.equal(recommend(models,{...o,input:0,output:0}).length,0);
});

test('status normalization isolates Copilot and Gemini and uses official incident times',()=>{
  const site=id=>platforms.find(s=>s.id===id);
  const data={status:{indicator:'major'},components:[{name:'Copilot',status:'operational'},{name:'Actions',status:'major_outage'}]};
  const record={id:'incident',created_at:'2027-01-01T12:00Z',name:'Actions issue',status:'resolved',
    resolved_at:'2027-01-01T11:00Z',incident_updates:[{display_at:'2027-01-01T10:45Z'}]};
  const github=normalizeStatus(site('github'),data,{incidents:[record]});
  assert.equal(github.state,'normal');
  assert.equal(github.records.length,0);
  const openai=normalizeStatus(site('openai'),null,{incidents:[record]});
  assert.equal(openai.state,'unknown');
  assert.equal(openai.records[0].end-openai.records[0].start,900000);
  const active={...record,id:'live',status:'monitoring',resolved_at:null};
  const issue=normalizeStatus(site('claude'),{status:{indicator:'none'},incidents:[active]},{incidents:[active,record]});
  assert.equal(issue.state,'disruption');
  assert.equal(issue.records.length,2);
  assert.equal(issue.records[0].state,'monitoring');
  const g={id:'g',begin:'2026-12-01T01:30Z',service_name:'Cloud Run',external_desc:'Server errors'};
  assert.equal(normalizeStatus(site('google'),null,[g]).state,'unreported');
  assert.equal(normalizeStatus(site('google'),null,[{...g,service_name:'Vertex AI'}]).state,'disruption');
  assert.throws(()=>normalizeStatus(site('google'),null,{}));
  assert.throws(()=>publicSummary('DeepSeek <script>All systems operational</script>'));
  assert.equal(publicSummary('DeepSeek · Everything is running smoothly').status.indicator,'none');
});
