import { $, $$, t, e, url, icon, heading, mount, empty, has, steps, groupLabel } from '../lib/ui.js';
import { setMany } from '../lib/state.js';
import { dailyBrief } from '../lib/brief.js';
import { shareData } from '../lib/share.js';
import { readingContext, itemURL, attribution, rowActions, feedState } from './articles.js';

export function brief(data){
  const {picks,rolling,day,stale,publishers}=dailyBrief(data.items);
  const title=stale?t('最近一期必读','Latest briefing'):t('今日必读','Essential today');
  const date=rolling?t('最近 24 小时','Last 24 hours'):day;
  const meta=date+' · '+t('来自 '+publishers+' 个来源的 '+picks.length+' 条动态',picks.length+' stories from '+publishers+' sources');
  const body=picks.map((row,i)=>`<article class="paper brief-entry" data-row="${e(row.id)}">
    <div class="between"><span class="brief-section">${icon('book',16)} ${groupLabel(row.category)}</span>${rowActions(row)}</div>
    <h2><a data-localize data-open="${e(row.id)}" href="${itemURL(row)}">${e(row.title)}</a></h2>
    ${row.summary?`<p data-localize>${e(row.summary)}</p>`:''}
    ${readingContext(row,true)}
    <footer class="between">${attribution(row)}<button class="muted-link" data-finish="${i}"></button></footer>
  </article>`).join('');
  mount(heading(title,meta)+(picks.length?`<div class="between brief-progress">
    <label><progress max="${picks.length}"></progress><span class="meta" role="status"></span></label>
    <a class="muted-link" href="${url('daily')}">${icon('daily',16)}${t('阅读完整日报','Full digest')}</a></div>
    <section class="brief-list">${body}</section>`:empty(t('暂时没有可用资讯','No briefing available')))+feedState(data));
  if(!picks.length)return;
  function update(){
    const count=picks.filter(row=>has('read',row.id)).length;
    $('.brief-progress progress').value=count;
    $('.brief-progress span').textContent=t('已读 ','Read ')+count+' / '+picks.length;
    $$('[data-finish]').forEach(button=>{
      const done=has('read',picks[+button.dataset.finish].id);
      button.setAttribute('aria-pressed',String(done));
      button.innerHTML=icon(done?'confirmed':'check',16)+(done?t('已读','Read'):t('标为已读','Mark read'));
    });
  }
  steps('[data-finish]',b=>{
    const {id}=picks[+b.dataset.finish];
    setMany('read',[id],has('read',id)?null:1);
  });
  window.addEventListener('reading-change',update);
  window.addEventListener('pageshow',update);
  update();
  shareData(()=>({title:title+' · '+date,text:picks.map(r=>r.title).join('\n')}));
}
