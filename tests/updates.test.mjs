import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isoWeek, mondayFromWeek, listItems } from '../service/compat.js';
import { selectionPage } from '../service/selection.js';
import { localDB } from './db.mjs';
import { parseExchange, fetchExchange } from '../service/exchange.js';
import { claimed, nextCycle } from '../lib/cost.js';
import { validUpdate } from '../lib/sync.js';
import { timeline, milestones } from '../lib/milestones.js';

const xml = `<Cube time='2026-12-30'>
  <Cube currency="USD" rate="1.2"/>
  <Cube currency='CNY' rate='8.46'/>
</Cube>`;

test('derive CNY per USD from the same ECB quote and reject invalid or older data', async () => {
  assert.equal(parseExchange(xml).rate, 7.05);
  assert.throws(() => parseExchange(xml.replace('USD', 'CHF')));
  assert.throws(() => parseExchange(xml.replace('1.2', '0')));
  assert.throws(() => parseExchange(xml.replace('12-30', '02-30')));
  await assert.rejects(fetchExchange(async () => new Response(xml.replace('2026', '2020'))), /Stale/);
  await assert.rejects(fetchExchange(async () => new Response('', { status: 503 })), /503/);
});

test('weekly credits reset on Monday, with or without a specified UTC hour', () => {
  const beijing = { cycle:'weekly' };
  const timed = { ...beijing, resetUtc:'05:30' };
  const change = Date.parse('2027-01-03T16:00:00Z');
  assert.equal(nextCycle(beijing, change - 1), change);
  assert(claimed(beijing, '2026-12-29', change - 1));
  assert(!claimed(beijing, '2026-12-29', change));
  assert(claimed(timed, '2026-12-29', change));
  assert.equal(nextCycle(timed, change), Date.parse('2027-01-04T05:30:00Z'));
  assert(!claimed(timed, '2027-01-03', Date.parse('2027-01-04T05:30:00Z')));
  const edit = { category:'claims', item:'napkin', changed:123, value:'2027-02-30' };
  assert(!validUpdate(edit));
  assert(!validUpdate({ ...edit, value:1 }));
  assert(validUpdate({ ...edit, value:null }));
});

test('topic timeline sorts by day and collapses duplicate source URLs', () => {
  const first = milestones('openai')[0];
  const item = { ...first, id:'new', url:first.url.replace(/\/$/, '') + '/' };
  const entries = timeline([{...item, tags:['other']}, item], 'openai');
  assert.equal(entries.length, milestones('openai').length);
  assert.equal(entries.filter(i => i.id === 'new').length, 1);
  assert(entries.every((r,i) => !i || entries[i-1].day >= r.day));
});

test('ISO weeks round trip at New Year, and item windows paginate without duplicate results', () => {
  assert.equal(isoWeek('2026-12-28'),'2026-W53');
  assert.equal(mondayFromWeek('2026-W53'),'2026-12-28');
  assert.throws(()=>mondayFromWeek('2027-W53'));
  const now=Date.parse('2027-01-01T12:00:00Z');
  const base={score:70,category:'模型',time:now-3600*1000};
  const rows=[{...base,id:'first'},{...base,id:'second'},{...base,id:'old',time:now-30*3600000}];
  const options=new URLSearchParams('window=24h&category=ai-models');
  const first=listItems(rows,options,1,x=>x,now);
  assert.equal(first.items[0].category,'ai-models');
  assert.equal(first.total,2);
  options.set('cursor',first.page.nextCursor);
  const second=listItems(rows,options,1,x=>x,now);
  assert.equal(second.items[0].id,'second');
  assert.equal(second.page.nextCursor,null);
});

test('stable selection pagination preserves a version across refreshes and reports removals',async t=>{
  const db=localDB();
  t.after(()=>db.close());
  const query=(rows,mode,cursor,limit=1)=>selectionPage(db,mode,rows,new URLSearchParams(cursor?{cursor}:{}),limit);
  const old=[{id:'A',score:75},{id:'B',score:70}];
  const current=[{id:'A',score:78},{id:'B',score:50},{id:'C',score:80}];
  const page=await query(old,'snapshot');
  const last=await query(current,'snapshot',page.cursor);
  assert.equal(last.items[0].id,'B');
  assert.equal(last.revision,page.revision);
  const update=await query(current,'changes',last.cursor);
  assert.equal(update.changes[0].item.score,78);
  assert(update.hasMore);
  const next=await query(old,'changes',update.cursor,3);
  assert.deepEqual(next.changes.map(r=>[r.id,r.type]),[['C','upsert'],['B','remove']]);
  assert(!next.hasMore);
  assert.equal((await query(current,'changes',next.cursor)).changes.length,0);
  await assert.rejects(query(current,'changes','unknown-cursor'),err=>err.status===410);
});
