// Generate small read-only fallbacks. No article body, private account or raw API dump goes into the site.
import { writeFile,readFile } from 'node:fs/promises';
import { sources } from '../lib/catalog.js';
import { parseFeed } from '../service/sources.js';
import { deduplicate } from '../lib/news.js';
import { queryTooloy, normalizeEvents, products } from '../lib/resets.js';

const fixtures=process.env.FEEDS_DIR;
const rows=[];
const errors=[];
for (const s of sources) {
  try {
    const raw=fixtures ? await readFile(fixtures+'/'+s.id+(s.id==='openai'?'.xml':'.body'),'utf8') :
      await fetch(s.url,{headers:{'User-Agent':'AINEWS public feed reader'},signal:AbortSignal.timeout(15000)}).then(r=>{
        if (!r.ok) throw Error('HTTP '+r.status);
        return r.text();
      });
    const news=parseFeed(s,raw);
    console.log(s.id,news.length);
    rows.push(...news.slice(0,s.id==='arxiv'?16:45));
  } catch (err) {errors.push(s.id); console.warn(s.id,err.message);}
}
if(rows.length<40 || errors.length>sources.length/2) throw Error('Too few feeds available');
const items=deduplicate(rows);
await writeFile('data/news.json',JSON.stringify({checkedAt:Date.now(),items})+'\n');
console.log(items.length,'stories');
if(process.argv.includes('--news-only')) process.exit(0);
const entries={};
for (const {id} of products) {
  const events=[];
  let offset=0;
  do {
    const result=await queryTooloy(id,{offset});
    events.push(...normalizeEvents(id,result));
    offset+=result.events.length;
    if (offset>=result.total) break;
  } while(offset<150);
  entries[id]=events.map(e=>({...e,sources:e.sources.map(({url,posted,author})=>({url,posted,author}))}));
  console.log(id,entries[id].length);
}
await writeFile('data/resets.json',JSON.stringify({checkedAt:Date.now(),via:'Tooloy MCP',entries})+'\n');
