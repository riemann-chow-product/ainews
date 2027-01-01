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
import { groupCoverage } from '../lib/news.js';
test('Bilingual stories require corroborating evidence, close dates and compatible versions',()=>{
  const rows=[
    'Google releases Gemini 4.1',
    '谷歌正式发布 Gemini 4.1 模型',
    '谷歌发布 Gemini 4.2',
    'Google starts a privacy review',
    'Google buys a new data center',
    'SpaceX used Anthropic AI to train Grok',
    'SpaceX 被曝使用 Anthropic 模型训练 Grok',
    'Google releases Gemini 4.1'
  ].map((title,id)=>({id,title,time:id===7?7*86400000:id*4000}));
  const groups=groupCoverage(rows);
  assert.deepEqual(groups.map(g=>g.map(r=>r.id)),[[0,1],[2],[3],[4],[5,6],[7]]);
  assert.equal(groups.flat().length,rows.length);
});

import {contextFor} from '../lib/context.js';
test('Separate roundups from single-event articles and label reading prompts',()=>{
  const row={title:'Google releases Gemini 4.1',time:1000,category:'模型'};
  assert.equal(groupCoverage([row,{...row,title:'早报 谷歌发布 Gemini 4.1；其他消息'}]).length,2);
  assert.match(contextFor(row).why,/提示词/);
  assert.match(contextFor({...row,title:'Costs for the new API'},true).who,/budget/);
});

import { personalFeed } from '../lib/personal.js';
test('Recommendations use explicit interests and keep unread matches ahead of read ones',()=>{
  const rows=news.items.slice(0,4).map((r,i)=>({...r,tags:i===1?['ignored']:['chosen'],score:90-i}));
  const ranked=personalFeed(rows,['chosen'],new Set([rows[0].id]),rows[0].time+100);
  assert.equal(ranked.length,3);
  assert.equal(ranked.at(-1).item.id,rows[0].id);
  assert.equal(personalFeed(rows,[],new Set()).length,0);
});

import {issueMetrics} from '../lib/issue.js';
test('Reading estimates and selected publisher counts reflect the issue',()=>{
  const metrics=issueMetrics([{title:'读'.repeat(351),category:'行业',source:'aws'},{title:'More news',source:'aws',category:'行业'}]);
  assert.equal(metrics.minutes,2);
  assert.equal(metrics.publishers,1);
  assert.deepEqual(metrics.categories,[{name:'行业',n:2}]);
});
