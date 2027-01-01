import { $, $$, e, t, page, title, url, params, stateURL, icon, mount, heading, modal, external, steps, shareButton, option, pill, empty, get, put, seed, api, toast } from '../lib/ui.js';
import { searchBox } from './articles.js';
import { shareData } from '../lib/share.js';
import { selection, setMany } from '../lib/state.js';
import { price, claimed, cycleDay, nextCycle, remaining } from '../lib/cost.js';
import exchange from '../data/exchange.json' with {type:'json'};
import { stamp, dayOf } from '../lib/time.js';
import { claimKey as keyFor } from '../lib/credit-alerts.js';
import { offerBell, offerReminder, watchesOffer } from './offer-reminder.js';

const cycles={daily:t('每日刷新','Daily'),weekly:t('每周刷新','Weekly'),monthly:t('每月刷新','Monthly'),once:t('一次性','One-time'),ongoing:t('长期免费','Ongoing')};
const categories={'推理':'Inference','搜索':'Search','编程':'Coding','音频':'Audio','向量':'Embeddings','视频':'Video','图像':'Images','办公':'Office','开发':'Development','对话':'Chat'};
const tag=key=>t(key,categories[key]);
const isClaimed=(o,now)=>claimed(o,selection('claims').get(keyFor(o,now)),now);
const button=(o,active)=>`<button data-record="${o.id}" aria-pressed="${active}" class="${active?'btn marked':'primary'}">${active?icon('check',15)+t('已记录','Recorded'):t('标记已领','Mark claimed')}</button>`;
let quote=exchange;
const offerRate=()=>get('offer-rate',quote.rate);
const money=value=>price(value,offerRate());
const initials=o=>o.name.split(/[\s-]/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
function logo(o) {
  const hue=Array.from(o.id).reduce((sum,c)=>sum+c.charCodeAt(0)*23,0)%360;
  return `<span class="offer-logo" style="--hue:${hue}">${e(initials(o))}</span>`;
}
export async function offersPage() {
  const saved=seed('offers').catch(()=>null);
  let offers;
  try {
    const response=await api('/api/v1/free-tokens',7500);
    if(response.offers?.length&&response.offers.length>=((await saved)?.length||0))offers=response.offers;
    if(response.exchange?.rate>0&&response.exchange.date>=quote.date)quote=response.exchange;
  }catch{}
  document.body.dataset.source=offers?.length?'online':'archive';
  if(!offers?.length)offers=await saved;
  const list=new Map(offers.map(o=>[o.id,o]));
  const categories=[...new Set(offers.map(o=>o.category))];
  let category=categories.includes(params.get('category'))?params.get('category'):'';
  let cycle=Object.hasOwn(cycles,params.get('cycle'))?params.get('cycle'):'';
  let show='all',q=params.get('q')?.slice(0,120)||'';
  const controls=`<div class="flex"><button class="muted-link" data-changes>${icon('reset',15)}${t('更新记录','Updates')}</button>${shareButton()}</div>`;
  mount(heading(title(page),t('免费额度与免费 API。按公开单价估算，使用资格以服务商条款为准。','Free credits and APIs. Estimates use published prices. Provider terms apply.'),controls)+
    `<div class="offer-tools flex"><a class="muted-link" href="${url('feedback',{kind:'offer'})}">${icon('plus',15)}${t('提报一条羊毛','Submit an offer')}</a>
      <span class="meta" id="rate-summary"></span><button data-conversion class="muted-link">${icon('info',14)}${t('怎么折算','Valuation')}</button></div>
    <dl class="offer-totals paper"></dl>
    <section class="paper collection"><div class="between"><div><h2>${t('我的卡册','My collection')}</h2><span id="collection-count" class="meta"></span></div>
      <button class="muted-link" data-login>${icon('user',15)}${t('登录同步卡册','Sync collection')}</button></div>
      <div class="mini-deck"></div><div id="history-link"></div>
    </section>
    <div class="between offers-query">
      ${searchBox(t('搜索服务或用途','Search services'),q)}
      <div class="flex">
        <select id="category" aria-label="${t('用途','Use case')}">${option('',t('全部用途','All uses'),category)}${categories.map(k=>option(k,tag(k),category)).join('')}</select>
        <select id="collection-view" aria-label="${t('领取状态','Claim status')}">${option('all',t('全部状态','All statuses'),show)}${option('open',t('还没领','Unclaimed'),show)}${option('done',t('已记录','Recorded'),show)}${option('watch',t('已设提醒','Reminders'),show)}</select>
      </div>
    </div>
    <div class="pills" id="cycles"></div><div id="offers"></div>
    <p class="credits">${t('记录按钮只更新卡册。实际开通、登录和领取都在各服务商官网完成。无明确重置时间的额度按北京时间切换打卡周期，周额度按周一重置。','Marking an offer updates your collection only. Redeem with each provider. Unknown reset times use Beijing calendar boundaries. Weekly credits roll over on Mondays.')}</p>`);
  function recordList() {
    return [...selection('claims').entries()].map(([key,day])=>({key,day,offer:list.get(key.split(':')[0])})).filter(r=>r.offer&&typeof r.day==='string');
  }
  function card(o,now) {
    const marked=isClaimed(o,now);
    return `<article class="paper offer" data-id="${o.id}">
      <header class="between"><div class="flex">${logo(o)}<div><h3><button data-offer="${o.id}">${e(o.name)}</button></h3>
        <span class="meta">${tag(o.category)} · ${o.checkedAt} ${t('核实','checked')}</span></div></div>
        <div class="offer-price"><strong>${e(o.amount)}</strong>${o.usd!=null?`<small>≈ ${money(o.usd)}</small>`:''}</div>
      </header>
      <p>${e(o.description)}</p>
      <footer class="between"><div class="flex">${offerBell(o)}<button class="muted-link" data-offer="${o.id}">${t('详情与条款','Terms')} ${icon('right',13)}</button></div>
        <div class="flex">${external(o.claimUrl,t('去领取','Redeem'))}${button(o,marked)}</div></footer></article>`;
  }
  let next=0;
  function tick() {
    const el=$('#countdown');
    if(el)el.textContent=remaining(next-Date.now());
  }
  function draw() {
    const now=Date.now(),month=dayOf(now).slice(0,7);
    const records=recordList(),recent=records.filter(row=>row.day.startsWith(month));
    const pending=offers.filter(o=>!isClaimed(o,now));
    next=Math.min(...offers.map(o=>nextCycle(o,now)).filter(Boolean));
    const usd=pending.reduce((s,o)=>s+(o.usd||0),0);
    const claimedUsd=recent.reduce((s,row)=>s+(row.offer.usd||0),0);
    $('.offer-totals').innerHTML=`<div><dt>${t('今天还能领','Available now')}</dt><dd>${money(usd)}</dd><small>${pending.filter(o=>o.usd!=null).length} ${t('项可折算','priced offers')}</small></div>
      <div><dt>${t('本月已领到','Recorded this month')}</dt><dd>${money(claimedUsd)}</dd><small>${recent.length} ${t('次记录','claims')}</small></div>
      <div><dt>${t('下次刷新','Next cycle')}</dt><dd id="countdown"></dd><small>${stamp(next)} GMT+8</small></div>`;
    $('#rate-summary').textContent=offerRate()>0?(get('offer-rate')==null?'ECB '+quote.date:t('自定汇率','Custom rate'))+' · $1 ≈ ¥'+offerRate():t('美元计价','USD');
    tick();
    $('#collection-count').textContent=(offers.length-pending.length)+' / '+offers.length+t(' 张 · 当前周期',' cards this cycle');
    $('.mini-deck').innerHTML=offers.map(o=>`<button data-offer="${o.id}" class="mini-card ${isClaimed(o,now)?'collected':''}" title="${e(o.name)}">
      <small>${e(o.amount)}</small>${logo(o)}<strong>${e(o.name)}</strong>${isClaimed(o,now)?icon('check',13):''}</button>`).join('');
    $('#history-link').innerHTML=records.length?`<button class="muted-link" data-claims>${t('查看领取记录','Claim history')} (${records.length}) ${icon('right',13)}</button>`:'';
    $('#cycles').innerHTML=[['',t('全部','All')],...Object.entries(cycles)].map(([k,v])=>pill('cycle',k,v,k===cycle)).join('');
    const filtered=offers.filter(o=>(!cycle||o.cycle===cycle)&&(!category||category===o.category)&&
      (show==='all'||show==='watch'&&watchesOffer(o.id)||show==='open'&&!isClaimed(o,now)||show==='done'&&isClaimed(o,now))&&
      (o.name+' '+o.description+' '+o.category+' '+tag(o.category)).toLowerCase().includes(q.trim().toLowerCase()));
    $('#offers').innerHTML=Object.entries(cycles).map(([k,name])=>{
      const items=filtered.filter(o=>o.cycle===k);
      if(!items.length)return '';
      return `<section class="offer-group"><h2>${name} <small>${items.length}</small></h2><div class="offer-grid">${items.map(o=>card(o,now)).join('')}</div></section>`;
    }).join('')||empty(t('没有符合条件的额度','No matching offers'));
    stateURL({category,cycle,q});
    shareData(()=>({title:title(page),text:filtered.slice(0,7).map(o=>o.name+' · '+o.amount+' · '+cycles[o.cycle]).join('\n')}));
  }
  function detail(o) {
    modal(o.name,`<div class="offer-details">
      <p class="accent">${e(o.amount)} · ${cycles[o.cycle]}</p><p>${e(o.description)}</p>
      <p>${o.usd!=null?'≈ '+money(o.usd)+' · '+e(o.conversion):t('没有可直接比较的公开单价，不计入金额。','No comparable list price. Excluded from totals.')}</p>
      <p class="meta source-date">${t('核对日期','Checked')} ${o.checkedAt} · ${external(o.url,t('查看官方条款','Provider terms'))}</p>
      ${o.resetUtc?`<p class="meta">${t('刷新时间','Resets')} ${o.resetUtc} UTC · ${stamp(nextCycle(o)).slice(-5)} GMT+8</p>`:''}
      <div class="between">${external(o.claimUrl,t('去官网领取','Redeem with provider'))} ${button(o,isClaimed(o,Date.now()))}</div>
      <div class="flex">${offerBell(o)}${t('额度提醒','Credit reminders')}</div>
      <a href="${url('feedback',{kind:'correction',product:o.name})}" class="muted-link">${t('条款有变？提交纠错','Report changed terms')}</a></div>`);
  }
  function history() {
    const rows=recordList();
    if(!rows.length){$('#modal').close();return;}
    modal(t('领取记录','Claim history'),`<div class="claim-history">${rows.map(r=>`<div class="between"><span>${e(r.offer.name)}<small>${e(r.day)} · ${money(r.offer.usd)}</small></span>
      <button class="muted-link" data-undo="${e(r.key)}">${t('撤销','Undo')}</button></div>`).join('')}</div>`);
  }
  steps('[data-record]',b=>{
    const o=list.get(b.dataset.record);if(!o)return;
    const now=Date.now(),active=isClaimed(o,now);
    setMany('claims',[keyFor(o,now)],active?null:cycleDay(o,now));
    $('#modal').close();draw();
    toast(active?t('已撤销记录','Record removed'):t('已记入卡册，请在服务商官网完成领取。','Recorded. Redeem on the provider site.'));
  });
  steps('[data-offer-bell]',b=>offerReminder(list.get(b.dataset.offerBell),draw));
  steps('[data-offer]',b=>detail(list.get(b.dataset.offer)));
  steps('[data-claims]',history);
  steps('[data-undo]',b=>{setMany('claims',[b.dataset.undo],null);draw();history();});
  steps('[data-changes]',()=>modal(t('更新记录','Updates'),`<p>${t('各服务最近一次核对日期','Last review by service')}</p>
    <div class="claim-history">${offers.slice().sort((a,b)=>b.checkedAt.localeCompare(a.checkedAt)).map(o=>`<div class="between">${external(o.url,o.name)}<time>${o.checkedAt}</time></div>`).join('')}</div>`));
  steps('[data-conversion]',()=>{
    modal(t('金额怎么计算','How valuation works'),`<p>${t('额度按服务商公开的同类付费单价折算成美元。未找到单价的项目保留领取入口，但不计入金额。可领取金额包括当前未记录的一次性额度和周期额度。','Public pay-as-you-go prices determine estimates. Missing prices are excluded. Current totals include one-time and recurring credits.')}</p>
      <p>${external(quote.source,t('欧洲央行参考汇率','ECB reference rates'))} · ${quote.date} · $1 ≈ ¥${quote.rate}</p>
      <form class="form" id="currency"><label>${t('每美元折合人民币，填 0 显示美元','CNY per USD, 0 for USD')}<input name="rate" type="number" min="0" max="1000" step="0.00001" value="${e(offerRate())}"></label>
      <div class="between"><button type="button" class="btn" id="auto-rate">${t('使用参考汇率','Use ECB rate')}</button><button class="primary">${t('应用','Apply')}</button></div></form>
      ${offers.filter(o=>o.usd!=null).map(o=>`<p>${external(o.url,o.name)} · ${price(o.usd)}<br>${e(o.conversion)}</p>`).join('')}`);
    $('#auto-rate').onclick=()=>{put('offer-rate',null);$('#modal').close();draw();};
    $('#currency').onsubmit=ev=>{ev.preventDefault();put('offer-rate',Number(ev.target.elements.rate.value));$('#modal').close();draw();};
  });
  $('#category').onchange=ev=>{category=ev.target.value;draw();};
  $('#query').oninput=ev=>{q=ev.target.value;draw();};
  $('#collection-view').onchange=ev=>{show=ev.target.value;draw();};
  steps('[data-cycle]',b=>{cycle=b.dataset.cycle;draw();});
  window.addEventListener('sync-complete',draw);
  draw();
  setInterval(()=>{if(Date.now()>=next)draw();else tick();},1000);
  const offer=list.get(params.get('id'));if(offer)detail(offer);
}
