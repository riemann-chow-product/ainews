import { itemKey } from '../lib/news.js';
import { fail } from './reader.js';

// Store a bounded number of public editions so a reader can finish paging while sources refresh.
async function remember(db, revision, rows) {
  const found=await db.prepare('SELECT 1 FROM selected_editions WHERE revision=? AND part=0').bind(revision).first();
  if(found)return;
  const at=Date.now(), statements=[];
  for(let pos=0;pos<Math.max(1,rows.length);pos+=100) {
    statements.push(db.prepare('INSERT OR IGNORE INTO selected_editions(revision,part,content,created) VALUES (?,?,?,?)')
      .bind(revision,pos/100,JSON.stringify(rows.slice(pos,pos+100)),at));
  }
  statements.push(db.prepare(`DELETE FROM selected_editions WHERE revision IN (
    SELECT revision FROM selected_editions WHERE part=0 ORDER BY created DESC LIMIT -1 OFFSET 48)`));
  await db.batch(statements);
}

async function previous(db, revision) {
  const {results}=await db.prepare('SELECT content FROM selected_editions WHERE revision=? ORDER BY part').bind(revision).all();
  if(!results.length)throw fail(410,'Expired cursor. Start a new snapshot.');
  return results.flatMap(r=>JSON.parse(r.content));
}

export async function selectionPage(db, mode, items, params, limit) {
  const cursor=params.get('cursor')||'';
  const changes=mode==='changes';
  const match=/^([0-9a-z]+-[0-9a-z]+)(?:\.([0-9a-z]+-[0-9a-z]+)\.(\d{1,6}))?$/.exec(cursor);
  if((cursor&&!match)||(changes&&!match))throw fail(400,'Invalid cursor');
  const current=items.filter(i=>i.score>=68);
  const revision=itemKey(JSON.stringify(current));
  const base=match?.[1]||revision;
  const target=match?.[2]||(changes?revision:base);
  const offset=Number(match?.[3]||0);
  const rows=target===revision?current:await previous(db,target);
  let entries=rows;
  if(changes){
    const before=base===target?rows:await previous(db,base);
    const old=new Map(before.map(i=>[i.id,i]));
    const updated=[];
    for(const row of rows){
      if(JSON.stringify(row)!==JSON.stringify(old.get(row.id)))updated.push({type:'upsert',id:row.id,item:row});
      old.delete(row.id);
    }
    entries=[...updated,...[...old.keys()].map(id=>({type:'remove',id}))];
  }
  if(offset>entries.length)throw fail(400,'Invalid page offset');
  if(target===revision)await remember(db,revision,rows);
  const page=entries.slice(offset,offset+limit),next=offset+page.length,hasMore=next<entries.length;
  const nextCursor=hasMore?[base,target,next].join('.'):null;
  return {revision:target,total:entries.length,hasMore,cursor:nextCursor||target,page:{nextCursor,hasMore},
    ...(changes?{changes:page}:{items:page})};
}
