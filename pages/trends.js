import { $, t, e, icon, option, english } from '../lib/ui.js';
import { resetPatterns } from '../calendar.js';
import { upcomingEvent } from '../lib/resets.js';

export const trendSection=()=>`<details class="guide trends">
  <summary>${icon('right',16)}${t('重置趋势与常见时段','Reset intervals and times')}</summary>
  <section class="paper trend-surface">
    <div class="between"><h3>${t('自动重置分析','Automatic resets')}</h3>
      <select id="trend-window" aria-label="${t('统计范围','Period')}">
        ${option('30',t('近 30 天','30 days'))}${option('90',t('近 90 天','90 days'),'90')}${option('0',t('全部记录','All records'))}
      </select></div>
    <div id="trend-results" aria-live="polite"></div>
  </section>
</details>`;
export function drawTrends(records,today){
  const select=$('#trend-window');
  const {intervals,hours,total,timed}=resetPatterns(records,today,Number(select.value));
  const chart=(name,labels,counts,amount)=>`<div class="distribution"><h4>${name} · ${amount}</h4>${amount?
    counts.map((n,i)=>`<div><span>${labels[i]}</span><meter aria-label="${labels[i]}" value="${n}" min="0" max="${amount}"></meter><b>${n}</b></div>`).join(''):
    `<p class="meta">${t('记录不足，暂不统计','Not enough records')}</p>`}</div>`;
  const next=upcomingEvent(records,today);
  const planned=!next?t('尚无预告','Not announced'):next.undated?t('已预告，时间待定','Announced, time pending'):
    next.date+(next.time&&!['day','unknown'].includes(next.precision)?' '+next.time:'');
  $('#trend-results').innerHTML=`<p class="trend-deck">${t('自动重置 ','Reset days ')}<b>${total}</b> · ${t('下一轮 ','Next ')}<b>${e(planned)}</b></p>
    <div class="trend-columns">${chart(t('相隔自然日','Calendar-day gaps'),['1','2–3','4–7','8–14','15+'].map(x=>x+(english?'d':' 天')),intervals,Math.max(0,total-1))}
      ${chart(t('重置时段','Time of day'),hours.map((_,i)=>String(i*4).padStart(2,'0')+':00–'+String(i*4+3).padStart(2,'0')+':59'),hours,timed)}</div>
    <p class="meta">${t('按北京时间，每天取最早一次自动重置。时段统计排除时间不详的记录。历史分布无法保证下一次到账时间。','GMT+8. Earliest automatic reset per day. Unknown times are excluded. Past patterns cannot predict the next grant.')}</p>`;
  select.onchange=()=>drawTrends(records,today);
}
