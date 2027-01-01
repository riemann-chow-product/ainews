import { $, e, t, file, page, url, title, icon, mount, heading, api, seed, waitBox } from '../lib/ui.js';
import { combineEvents, products, upcomingEvent } from '../lib/resets.js';
import { addDays, summarize } from '../calendar.js';
import { dayOf, stamp } from '../lib/time.js';
import { observeReset } from './alerts.js';

const checked=new Map();
function row(product,today){
  const {id,name,route}=product;
  const {events=[],checkedAt,stale}=checked.get(id)||{};
  const dateText=item=>e(item.date.slice(5).replace('-','/'))+
    (item.time&&!['day','unknown'].includes(item.precision)?' '+e(item.time):'');
  const confirmed=events.filter(r=>r.date<=today&&['reset','credit'].includes(r.kind)&&r.phase!=='in_progress');
  const last=confirmed[0],next=upcomingEvent(events,today);
  const stats=summarize(confirmed.filter(r=>r.date>=addDays(today,-89)));
  const label=last?.kind==='reset'?t('自动重置','Automatic'):t('重置卡','Credit');
  const link=item=>url(route,{date:item?.date});
  const days=Array.from({length:14},(_,i)=>{
    const day=addDays(today,i-13);
    const resets=confirmed.filter(r=>r.date===day);
    if(!resets.length)return '<i></i>';
    const auto=resets.some(r=>r.kind==='reset'),credit=resets.some(r=>r.kind==='credit');
    const tip=name+' · '+day+' · '+[auto?t('自动重置','Automatic'):'',credit?t('重置卡','Credit'):''].filter(Boolean).join(' + ');
    return `<a href="${url(route,{date:day})}" title="${tip}" aria-label="${tip}" class="${auto?'auto-day':''} ${credit?'credit-day':''}"></a>`;
  }).join('');
  return `<article class="monitor-row" data-platform="${id}">
    <div><h2><a href="${link()}"><img width="26" height="26" src="${file('assets/products/'+id+'.svg')}" alt="">${name}${icon('right',15)}</a></h2>
      <span>${!checkedAt?t('暂无数据','No data'):(stale?t('存档 ','Saved '):t('已核对 ','Checked '))+stamp(checkedAt)}</span></div>
    <div><small>${t('最近确认','Last confirmed')}</small>${last?`<a href="${link(last)}">${dateText(last)}</a><span>${label}</span>`:'—'}</div>
    <div><small>${t('下一轮','Next')}</small>${next?`<a class="notice-link" href="${link(next)}">${next.undated?t('时间待定','Time pending'):dateText(next)}</a><span>${t('已预告','Announced')}</span>`:checkedAt?t('暂无预告','Unannounced'):'—'}</div>
    <div><small>${t('近 90 天','90 days')}</small>${checkedAt?stats.resets+t(' 次重置',' resets'):'—'}<span>${checkedAt?stats.credits+t(' 张卡',' credits'):''}</span></div>
    <div class="monitor-dates"><small>${t('近 14 天','14 days')}</small>${checkedAt?`<div class="activity-strip">${days}</div>`:'—'}</div>
  </article>`;
}
function draw(){
  const today=dayOf();
  $('#monitor-rows').innerHTML=products.map(p=>row(p,today)).join('');
  const count=products.filter(p=>checked.get(p.id)?.stale===false).length;
  $('#monitor-state').textContent=t('已核对 '+count+' / '+products.length+' 个平台',count+' / '+products.length+' platforms checked');
}
let pending=false;
async function sync(){
  if(pending)return;
  pending=true;
  $('#monitor-sync').disabled=true;
  $('#monitor-state').textContent=t('正在核对…','Checking…');
  await Promise.allSettled(products.map(async p=>{
    const prior=checked.get(p.id);
    if(prior)prior.stale=true;
    const result=await api('/api/v1/'+p.route+'s');
    if(result.product!==p.id||!result.events?.length||!result.checkedAt||result.checkedAt<(prior?.checkedAt||0))return;
    const events=combineEvents(p.id,result.events);
    checked.set(p.id,{events,checkedAt:result.checkedAt,stale:!!result.stale});
    if(!result.stale)observeReset(p.id,events);
  }));
  draw();
  $('#monitor-sync').disabled=false;
  pending=false;
}
export async function monitorsPage(){
  mount(heading(title(page),t('北京时间 · 点击日期可查看记录和来源','GMT+8 · Select a date to inspect the record and sources'))+
    `<div class="monitor-actions between"><p class="meta" role="status" id="monitor-state"></p>
      <button class="btn" id="monitor-sync">${icon('refresh',15)}${t('全部刷新','Refresh all')}</button></div>
    <section class="paper monitors">
      <div class="monitor-row monitor-labels" aria-hidden="true"><div>${t('平台','Platform')}</div>
        <div>${t('最近确认','Last confirmed')}</div><div>${t('下一轮','Next')}</div><div>${t('近 90 天','90 days')}</div><div>${t('近 14 天','14 days')}</div></div>
      <div id="monitor-rows">${waitBox()}</div>
    </section>
    <div class="monitor-key meta">
      <span>${t('自动重置','Automatic reset')}</span><span>${t('重置卡','Credit')}</span>
      ${t('从左到右为近 14 天。空格表示没有确认记录。','Last 14 days, oldest first. A blank day has no confirmed records.')}
    </div>`);
  const initial=await seed('resets').catch(()=>null);
  if(initial){
    for(const p of products)checked.set(p.id,{events:combineEvents(p.id,initial.entries[p.id]||[]),checkedAt:initial.checkedAt,stale:true});
    draw();
  }
  $('#monitor-sync').onclick=sync;
  sync();
  window.addEventListener('online',sync);
  setInterval(()=>{if(!document.hidden)sync();},15*60000);
}
