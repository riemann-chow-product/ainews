import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyBrief } from '../lib/brief.js';
import news from '../data/news.json' with {type:'json'};

test('Briefs use a dated fallback without future or duplicate articles',()=>{
  const now=new Date('2026-12-30T23:30:00+08:00').getTime();
  const fresh=dailyBrief(news.items,now);
  assert.equal(fresh.stale,false);
  assert(fresh.picks.every(item=>item.time<=now));
  assert.equal(fresh.picks.length,8);
  assert.equal(new Set(fresh.picks.map(row=>row.id)).size,8);
  assert(fresh.publishers>1);
  const saved=dailyBrief(news.items,now+7*86400000);
  assert.equal(saved.day,'2026-12-30');
  assert.equal(saved.stale,true);
  assert.equal(dailyBrief([],now).picks.length,0);
});
