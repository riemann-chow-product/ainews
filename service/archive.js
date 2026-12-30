import { DAY, isDate, weekOf, periodOf } from '../lib/time.js';
import { digest, deduplicate, tidySummary } from '../lib/news.js';
import seed from '../data/news.json' with { type:'json' };

const byId = new Map(seed.items.map(item=>[item.id,item]));
export const articleId = id => typeof id === 'string' && /^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(id);
const parse = row => {
  const item = JSON.parse(row.payload);
  if(item.summary) item.summary = tidySummary(item.summary);
  return item;
};

// One bound JSON parameter per batch of public feed metadata. Reader data never enters this table.
export async function storeArchive(db, rows) {
  if(!rows.length)return;
  const insert = `INSERT INTO news_archive(id,day,published,score,source,payload)
    SELECT value->>'$.id',value->>'$.day',value->>'$.time',value->>'$.score',value->>'$.source',value
    FROM json_each(?) WHERE 1
    ON CONFLICT(id) DO UPDATE SET
      day=excluded.day,published=excluded.published,score=excluded.score,source=excluded.source,payload=excluded.payload
    WHERE excluded.score>=news_archive.score AND excluded.payload<>news_archive.payload`;
  const statements=[];
  for(let i=0;i<rows.length;i+=80)statements.push(db.prepare(insert).bind(JSON.stringify(rows.slice(i,i+80))));
  await db.batch(statements);
}

export async function lookupArchive(db, ids) {
  const keys=[...new Set(ids.filter(articleId))].slice(0,80);
  if(!keys.length)return [];
  const {results}=await db.prepare('SELECT payload FROM news_archive WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(keys)).all();
  const records=new Map(results.map(parse).map(item=>[item.id,item]));
  return keys.map(id=>records.get(id)||byId.get(id)).filter(Boolean);
}

export function periodBounds(kind, key) {
  const start=kind==='monthly'?key+'-01':key;
  if(!isDate(start)||kind==='weekly'&&weekOf(start)!==key)return null;
  const days=kind==='weekly'?7:kind==='monthly'?new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).getUTCDate():1;
  return [start,new Date(Date.parse(start)+days*DAY).toISOString().slice(0,10)];
}

// The digest needs at most 24 top-scoring rows plus each publisher's strongest item.
// Keep responses bounded even when a month has accumulated thousands of stories.
export async function readIssue(db, kind, selected, current) {
  const {results}=await db.prepare(`SELECT day, json_extract(payload,'$.title') AS title, max(score) AS score
    FROM news_archive GROUP BY day ORDER BY day DESC LIMIT 2000`).all();
  const best=new Map();
  for(const row of [...current,...results]) {
    const key=periodOf(row.day,kind);
    if(!best.has(key)||best.get(key).score<row.score)best.set(key,{key,title:row.title,score:row.score});
  }
  const available=[...best.keys()].sort().reverse();
  const key=selected||available[0];
  const bounds=periodBounds(kind,key);
  if(!bounds||!best.has(key))return null;
  const where=' FROM news_archive WHERE day>=? AND day<?';
  const {results:leaders}=await db.prepare(
    `SELECT payload FROM (SELECT payload,score,published,
       row_number() OVER (PARTITION BY source ORDER BY score DESC,published DESC) AS per_source,
       row_number() OVER (ORDER BY score DESC,published DESC) AS overall`+where+
    ') WHERE per_source=1 OR overall<=24').bind(...bounds).all();
  const {results:seen}=await db.prepare('SELECT id,source'+where).bind(...bounds).all();
  const active=current.filter(row=>row.day>=bounds[0]&&row.day<bounds[1]);
  const combined=[...active,...seen];
  const report=digest(deduplicate([...active,...leaders.map(parse)]),kind,key);
  return {...report,total:new Set(combined.map(i=>i.id)).size,sources:new Set(combined.map(i=>i.source)).size,
    available,archive:available.map(k=>({key:k,title:best.get(k).title}))};
}
