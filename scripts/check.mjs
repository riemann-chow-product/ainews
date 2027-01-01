import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {routes,nav,serviceURL,projectURL} from '../lib/routes.js';
import {products} from '../lib/resets.js';
import {wordmark} from '../lib/wordmark.js';
import {openAPI,agentGuide} from '../service/discovery.js';
import {pagesURL} from '../service/reader.js';
import {topics,sources,topicsById,sourcesById} from '../lib/catalog.js';
import {timeline,historicalNotes} from '../lib/milestones.js';
import {promptCatalog} from '../lib/prompts.js';
import {cleanURL} from '../lib/news.js';
import {isDate} from '../lib/time.js';
import chinese from '../data/news-zh.json' with {type:'json'};
import news from '../data/news.json' with {type:'json'};
import events from '../data/resets.json' with {type:'json'};
import offers from '../data/offers.json' with {type:'json'};
import tasks from '../data/task-ranks.json' with {type:'json'};
import { auxiliaryAxes } from '../lib/advisor.js';
import ranking from '../data/leaderboard.json' with {type:'json'};
import {build} from 'esbuild';

const file=path=>readFile(path,'utf8');
const hash=blob=>createHash('sha256').update(blob).digest('hex').slice(0,10);
const required=['styles.css','portal.css','assets/app.js'];
const checksums=new Map();
for(const asset of required)checksums.set(asset,hash(await readFile(asset)));
const expected=await build({entryPoints:['app.js'],bundle:true,minify:true,legalComments:'inline',write:false,platform:'browser',format:'esm',target:'es2022'});
assert.equal(hash(expected.outputFiles[0].contents),checksums.get('assets/app.js'),'Run npm run build to refresh the Pages artifact');
assert.equal((await file('assets/wordmark.svg')).trim(),wordmark,'Run npm run build to refresh the wordmark');
assert.deepEqual(JSON.parse(await file('openapi-v1.json')),openAPI);
assert.equal(await file('llms.txt'),agentGuide);
const runtime=[...required,'notify.js',...products.map(p=>'assets/products/'+p.id+'.svg'),'llms.txt','openapi-v1.json','mark.svg','agent/SKILL.md',...(await readdir('data')).filter(name=>name.endsWith('.json')).map(name=>'data/'+name)];
for(const asset of runtime){
  const text=await file(asset);
  assert.doesNotMatch(text,/aihot\.news/i,asset+' must not depend on the reference host');
  assert.doesNotMatch(text,/<iframe[\s>]|http-equiv\s*=\s*["']refresh/i,asset);
}
for(const key of ['',...Object.keys(routes)]){
  const html=await file((key?key+'/':'')+'index.html');
  assert(html.includes('data-page="'+(key||'codex-reset')+'"'));
  for(const [asset,version] of checksums){
    assert(html.includes('"'+(key?'../':'')+asset+'?v='+version+'"'),'Stale '+asset+' on '+key);
  }
  assert.doesNotMatch(html,/aihot\.news|http-equiv\s*=\s*["']refresh|<iframe[\s>]/i);
}
for(const [route] of nav)assert(Object.hasOwn(routes,route));
for(const product of products) {
  assert(Object.hasOwn(routes,product.route));
  const rows=events.entries[product.id];
  assert(rows.length>0);
  for(const row of rows){
    assert(isDate(row.date));
    for(const source of row.sources)assert(cleanURL(source.url));
  }
}
const unique=arr=>assert.equal(new Set(arr.map(r=>r.id)).size,arr.length);
for(const list of [news.items,sources,topics,promptCatalog,offers,ranking.axes])unique(list);
for(const [key,text] of Object.entries(chinese)){
  assert.match(key,/^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/);
  assert.equal(typeof text,'string');
  assert.ok(text.trim()&&!text.includes('<'));
}
for(const item of news.items) {
  assert(isDate(item.day)&&Object.hasOwn(sourcesById,item.source)&&cleanURL(item.url),item.id);
  assert(item.tags.every(k=>Object.hasOwn(topicsById,k)));
  assert.doesNotMatch(item.summary||'',/<\w+\s+|data-lark-record|&lt;span/i,item.id);
}
for(const note of historicalNotes){
  assert(isDate(note.day)&&cleanURL(note.url)&&note.tags.every(k=>Object.hasOwn(topicsById,k)),note.title);
}
for(const {id} of topics)assert(timeline(news.items,id).length>0,'Empty topic '+id);
for(const offer of offers){
  assert(cleanURL(offer.url)&&cleanURL(offer.claimUrl)&&isDate(offer.checkedAt));
  assert(['daily','weekly','monthly','once','ongoing'].includes(offer.cycle));
  if(offer.usd!==null)assert(offer.conversion&&Number.isFinite(offer.usd)&&offer.usd>=0);
  if(offer.resetUtc)assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(offer.resetUtc));
}
for(const key of auxiliaryAxes)assert(Object.values(tasks.tasks).filter(v=>v[key]>0).length>10);
for(const axis of ranking.axes)assert(ranking.models.filter(m=>m.scores[axis.id]).length>=50);
assert.equal(pagesURL,projectURL);
assert((await file('agent/SKILL.md')).includes(serviceURL+'/api/mcp'));
console.log('Validated',Object.keys(routes).length+1,'Pages routes,',news.items.length,'archived articles,',topics.length,'topics,',offers.length,'offers and',ranking.axes.length,'rankings.');
