import { $, get, put, t, e, icon, url, api, modal, toast, external, seed } from '../lib/ui.js';
import { price } from '../lib/cost.js';
import { priceSeries, priceChange, rateKey, validPair } from '../lib/rates.js';
import { askNotifications } from './alerts.js';

function chart(rows,key,label){
  const first=rows[0],last=rows.at(-1);
  const diff=rows.length>1?priceChange(first[key],last[key]):null;
  const values=rows.map(p=>p[key]);
  const lo=Math.min(...values),hi=Math.max(...values);
  const x=p=>rows.length===1?160:8+304*(Date.parse(p.day)-Date.parse(first.day))/(Date.parse(last.day)-Date.parse(first.day));
  const y=p=>hi===lo?42:74-64*(p[key]-lo)/(hi-lo);
  const pct=diff==null?'':diff>0?'+'+diff+'%':diff+'%';
  return `<figure class="rate-chart">
    <figcaption class="between"><span>${label}</span><b>${price(last[key])}
      <small class="${diff<0?'positive':diff>0?'increase':''}">${pct}</small></b></figcaption>
    <svg viewBox="0 0 320 84" role="img" aria-label="${label} · ${price(first[key])} → ${price(last[key])}">
      <path d="M8 10H312M8 42H312M8 74H312" stroke="var(--line)" stroke-dasharray="4 4"/>
      <polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" points="${rows.map(p=>x(p)+','+y(p)).join(' ')}"/>
      ${rows.map(p=>`<circle cx="${x(p)}" cy="${y(p)}" r="3.5" fill="currentColor"><title>${p.day} · ${price(p[key])}</title></circle>`).join('')}
    </svg><div class="between meta"><span>${first.day} · ${price(first[key])}</span><span>${last.day}</span></div></figure>`;
}
function priceEvidence(p){
  return /^[a-f0-9]{40}$/.test(p.sha)?external('https://github.com/anomalyco/models.dev/tree/'+p.sha,p.day,12):e(p.day);
}
export async function drawPricePanel(panel,model,data){
  const id=rateKey(model);
  if(!panel||!id||!validPair([model.input,model.output]))return;
  panel.innerHTML=`<div class="between"><h3>${t('历史价格','Price history')}</h3>
    <button class="btn" data-rate-watch disabled></button></div>
    <p class="meta">${e(id)} · USD / 1M tokens</p>
    <div data-rate-series aria-live="polite"></div><p class="meta" data-watch-status></p>`;
  const button=$('[data-rate-watch]',panel),status=$('[data-watch-status]',panel);
  let latest,checkedAt;
  const display=()=>{
    const watching=!!get('price-alerts',{})[id];
    button.innerHTML=icon('bell',15)+(watching?t('关闭价格提醒','Stop alerts'):t('价格变动提醒','Price alerts'));
    button.setAttribute('aria-pressed',String(watching));
    status.textContent=watching?(globalThis.Notification?.permission==='granted'?
      t('已关注。打开本站时检查报价，价格变化后在本机通知。','Watching. Check for new prices while AINEWS is open.'):
      t('已关注。打开本站时在站内提醒。','Watching. In-page alerts while AINEWS is open.')):'';
  };
  display();
  const draw=(rows,saved)=>{
    if(!panel.isConnected||!rows.length)return;
    latest=rows.at(-1);
    button.disabled=false;
    $('[data-rate-series]',panel).innerHTML=`<div class="rate-charts">${chart(rows,'input',t('输入','Input'))}${chart(rows,'output',t('输出','Output'))}</div>
      <p class="meta">${saved?t('存档 · ','Saved · '):''}${rows.length>1?t('涨跌幅按首末采样日比较，仅展示已采集的基础单价。','Changes compare first and last samples. Observed base prices only.'):t('只有一次有效报价，暂不计算涨跌。','One sample. Change unavailable.')}</p>
      <details><summary>${t('查看采样记录','Observations')} · ${rows.length}</summary>
        <div class="rate-log"><table><thead><tr><th>UTC</th><th>${t('输入','Input')}</th><th>${t('输出','Output')}</th></tr></thead>
        <tbody>${[...rows].reverse().map(p=>`<tr><td>${priceEvidence(p)}</td><td>${price(p.input)}</td><td>${price(p.output)}</td></tr>`).join('')}</tbody></table></div>
      </details>
      <p class="meta">${external(data.pricingSource,'Models.dev')} · ${external(data.pricingLicense,'MIT')}</p>`;
  };
  button.onclick=async()=>{
    const enabled=!get('price-alerts',{})[id];
    button.disabled=true;
    if(enabled)await askNotifications();
    if(!panel.isConnected||!panel.closest('dialog')?.open)return;
    const watches=get('price-alerts',{});
    if(enabled)watches[id]={name:model.name,time:checkedAt||Date.parse(latest.day),pair:[latest.input,latest.output]};
    else delete watches[id];
    put('price-alerts',watches);button.disabled=false;
    display();toast(enabled?t('已关注价格变化','Price alert enabled'):t('已关闭提醒','Price alert removed'));
  };
  const remote=api('/api/v1/price-history?model='+encodeURIComponent(id),7000).catch(()=>null);
  const archive=await seed('price-history').catch(()=>[]);
  checkedAt=data.checkedAt;
  const current={day:data.asOf,rates:{[id]:[model.input,model.output]}};
  const base=priceSeries([...archive,current],id);
  draw(base,true);
  const result=await remote;
  if(result?.model!==id||!Array.isArray(result.history)||!result.history.length)return;
  // The leaderboard and price feed refresh independently. A fresher
  // leaderboard can override the same day, never the rest of the series.
  const history=result.history.map(p=>({day:p.day,sha:p.sha,rates:{[id]:[p.input,p.output]}}));
  const preferRank=!!result.stale||(checkedAt||0)>(result.checkedAt||0);
  const rows=priceSeries([...archive,...(preferRank?[...history,current]:[current,...history])],id);
  checkedAt=Math.max(checkedAt||0,result.checkedAt||0);
  draw(rows,!!result.stale);
}

export function priceDialog(row,data){
  const dlg=modal(row.name,'<section class="rate-panel"></section>','model-modal');
  void drawPricePanel($('.rate-panel',dlg),row,data);
}
export function managePriceAlerts(){
  const watches=get('price-alerts',{});
  const dlg=modal(t('价格提醒','Price alerts'),`<p>${t('在榜单选择任一有报价的模型，查看历史价格并开启变动提醒。','Choose a priced model to see price history and turn on alerts.')}</p>
    <div class="claim-history">${Object.entries(watches).map(([id,entry])=>`<div class="between"><a href="${url('leaderboard',{prices:id})}">${e(entry.name)}</a>
      <button data-remove-rate="${e(id)}" class="muted-link">${t('取消','Remove')}</button></div>`).join('')}</div>`);
  for(const button of dlg.querySelectorAll('[data-remove-rate]'))button.onclick=()=>{
    const current=get('price-alerts',{});delete current[button.dataset.removeRate];
    put('price-alerts',current);button.parentElement.remove();
  };
}
