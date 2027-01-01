import { $, $$, e, t, english, title, url, page, icon, mount, external, params, stateURL, shareButton, tabbar, reduced, api, seed, toast, file } from '../lib/ui.js';
import { resetAlerts, observeReset } from './alerts.js';
import { swipe } from '../lib/swipe.js';
import { shareData } from '../lib/share.js';
import { dayOf, stamp, isDate, weekday } from '../lib/time.js';
import { trendSection, drawTrends } from './trends.js';
import { products, combineEvents, currentEvents, upcomingEvent } from '../lib/resets.js';
import notes from '../data/event-notes.json' with {type:'json'};
import { posts } from '../records.js';
import { addDays, dateLabel, grid, monthOf, moveMonth, summarize } from '../calendar.js';

const product=products.find(p=>p.route===page);
let today=dayOf();
const display=d=>english?new Date(d).toLocaleDateString('en',{timeZone:'UTC',day:'numeric',month:'short'}):dateLabel(d);
const labels={reset:t('已确认重置','Reset'),credit:t('重置卡','Credit'),forecast:t('重置预告','Forecast'),unknown:t('已确认重置','Confirmed'),boost:t('额度提升','Boost'),change:t('限额调整','Limit change')};
const titles={reset:t('自动重置','automatic reset'),credit:t('重置卡发放','reset credits'),forecast:t('重置预告','reset forecast'),
  unknown:t('额度重置','quota reset'),boost:t('额度提升','temporary boost'),change:t('限额调整','limit change')};
const auto=t('自动重置','Resets'),credit=t('重置卡','Credits');
const recent=()=>t('近 90 天','Last 90 days');
let requestedDate=params.get('date');
let records=[],selected,latest,first,last,checked,sourceState,lastTry=0;
const observation=r=>posts[r?.id]?.observed?t('AIHOT 实测到账 '+posts[r.id].observed+'（北京时间）','AIHOT observed '+posts[r.id].observed+' GMT+8'):'';
const intro=()=>t('跟踪 '+product.people+' 发布的 '+product.name+' 额度重置'+(product.credits?'和重置卡发放':'')+'消息',
  'Quota resets'+(product.credits?' and reset credits':'')+' for '+product.name+' from '+product.people.replaceAll(' 和 ',' and '));
function layout() {
  const heading=t('重置监控','Quota resets');
  const back=t('今天','Today');
  return `<header class="heading reset-heading">
      <h1><span class="sr-only">${product.name} ${english?'':'额度'}</span>${heading}</h1>
      <div class="checked">
        <span>${t('北京时间','GMT+8')}</span>
        <button id="refresh" title="${t('刷新重置数据','Refresh data')}"><span></span>${icon('refresh',15)}</button>
        <button class="round" data-reset-alerts title="${t('重置提醒','Reset alerts')}" aria-label="${t('重置提醒','Reset alerts')}">${icon('bell',18)}</button>
      </div>${shareButton()}
    </header>
    <div class="product-tabs">
      ${tabbar(products.map(p=>[p.route,p.name,null,file('assets/products/'+p.id+'.svg')]),page,t('产品','Product'))}
    </div>
    <section class="overview" aria-label="${t('最近动态','Latest changes')}">
      <div class="latest">
        <div><div id="latest"></div><p class="comment" id="arrival"></p></div>
        <div><div id="upcoming"></div>
          <details class="original"><summary aria-controls="original">${t('查看原帖','Source posts')}${icon('down',14)}</summary></details>
        </div>
      </div>
      <div class="metrics"><h2>${icon('stats',17)}${recent()}<button class="trend-open" aria-controls="trend-window">${t('查看趋势','Trends')}</button><a class="all-monitors" href="${url('monitors')}">${t('全部平台','All platforms')}${icon('right',14)}</a></h2><dl id="stats"></dl></div>
      <div id="original" hidden></div>
    </section>
    <section class="calendar">
      <h2 class="sr-only">${t('重置日历','Reset calendar')}</h2>
      <div class="panel">
        <div class="picker">
          <div class="between"><h3 id="month" aria-live="polite"></h3>
            <div class="controls">
              <button class="return" hidden>${back}</button>
              <button id="prev" aria-label="${t('上个月','Previous month')}">${icon('left',18)}</button>
              <button id="next" aria-label="${t('下个月','Next month')}">${icon('right',18)}</button>
            </div>
          </div>
          <div class="weekdays" aria-hidden="true">${(english?['Mo','Tu','We','Th','Fr','Sa','Su']:[...'一二三四五六日'].map(d=>'周'+d)).map(x=>'<span>'+x+'</span>').join('')}</div>
          <div id="days" role="grid" aria-labelledby="month" aria-description="${t('使用方向键切换日期','Use the arrow keys to move between days')}"></div>
          <ul id="totals" class="legend" aria-label="${t('本月统计','Monthly totals')}"></ul>
        </div>
        <aside id="detail" aria-labelledby="day-title"></aside>
      </div>
    </section>
    ${trendSection()}
    <details class="guide">
      <summary>${icon('right',16)}${t('怎样看重置记录？','How to read these records')}</summary>
      <div>
        <p>${e(intro())}${t('。点选日期可查看适用范围与原帖。','. Select a day for coverage and sources.')}</p>
        <p><strong>${t('记录时间。','Timing. ')}</strong>${t('统一使用北京时间。公开发帖时间与账户实际收到额度的时间可能不同。','Dates use Beijing time. Delivery may differ from the post time.')}</p>
        <p><strong>${t('统计方法。','Counting. ')}</strong>${t('按当天往前统计 90 天。同一天的自动重置只计一次，发卡按不同发放记录单独计数。预告、临时加量和方式未明确的记录不计入两项统计。','Count reset days and separate credit grants over the last 90 days. Forecasts, boosts and unspecified methods are excluded.')}</p>
        <p><strong>${t('重置卡。','Credits. ')}</strong>${t('需要手动使用才会恢复额度。实际发放范围请以账户为准。','Redeem credits manually. Check eligibility in your account.')}</p>
        <p><strong>${t('到账区间。','Observed times. ')}</strong>${t('实测到账时间来自 AIHOT 的个别账户观察记录，不能代表所有账户。','AIHOT delivery windows reflect individual accounts.')}</p>
        <p><strong>${t('来源与更新。','Sources. ')}</strong>${external('https://tooloy.com/docs/mcp','Tooloy MCP')} ${t('提供历史记录和来源索引。打开页面时检查更新，服务端每个产品缓存 15 分钟。点击上方核对时间可刷新。','provides event history and source links. Records are checked on page load with a 15 minute server cache. Tap the timestamp to refresh.')}</p>
        <p><strong>${t('有遗漏？','Missing a record? ')}</strong><a href="${url('feedback',{kind:'correction',product:product.name})}">${t('提交纠错','Submit a correction')}</a> · <a href="${url('agent',{section:'api'})}">${t('使用 API 查询','API access')}</a></p>
      </div>
    </details>
    <footer class="foot"><span><i></i><span id="status"></span></span><span>${t('北京时间 · AINEWS 整理 · 非官方页面','GMT+8 · AINEWS · Unofficial tracker')}</span></footer>`;
}
function xLink(id) {return external('https://x.com/thsottiaux/status/'+id,t('在 X 查看','Open on X'),12);}
function post(id) {
  const p=posts[id];
  if(!p)return '';
  const quote=p.quote;
  return `<article class="post"><header>
      <span class="avatar" aria-hidden="true">T<img width="36" height="36" alt="" referrerpolicy="no-referrer" src="https://pbs.twimg.com/profile_images/2093807917833281537/2yBgpwVV_bigger.jpg"></span>
      <div><strong>Tibo</strong><small>@thsottiaux</small></div>
    </header>
    <blockquote>${e(t(p.translation,p.original))}</blockquote>
    ${quote?`<div class="context">${t('引用','Quote')} ${external('https://x.com/i/status/'+quote.id,'@thsottiaux',0)}<p>${e(t(quote.translation,quote.original))}</p></div>`:''}
    <footer class="between"><time>${e(p.at)}</time>${xLink(id)}</footer>
    <details class="english"><summary>${icon('right',12)}${t('英文原文','Chinese translation')}</summary>
      <p lang="${t('en','zh-CN')}">${e(t(p.original,p.translation))}</p>${quote?`<p class="context">${e(t(quote.original,quote.translation))}</p>`:''}
    </details></article>`;
}
const users={_mohansolo:'Varun',ClaudeDevs:'Claude Developers',claudeai:'Claude',Ronny_MiniMax:'Ronny',thsottiaux:'Tibo',bot:'Grok Bot'};
function sourceCard(s,r) {
  const author=s.author||product.name,name=Object.hasOwn(users,author)?users[author]:author;
  const isX=/^https:\/\/(?:www\.)?(x|twitter)\.com\//.test(s.url);
  // A reader can receive newer announcements before the API cache
  // carries the matching editorial note. Keep the original one click away.
  const localNote=Object.hasOwn(notes,r.id)?notes[r.id]:null;
  const note=r.sources?.[0]?.url===s.url?(localNote||r.note):'';
  const body=s.excerpt||r.scope||product.name+' '+titles[r.kind]+' · '+r.date;
  const primary=note?t(note,body):body;
  return `<article class="post">
    <header><span class="avatar">${e(name[0])}</span><div><strong>${e(name)}</strong><small>${isX?'@':''}${e(author)}</small></div></header>
    <blockquote>${e(primary)}</blockquote>
    <footer class="between"><time>${e(s.posted?.slice(5).replace('-','/')||r.date)}</time>
    ${external(s.url,isX?t('在 X 查看','Open on X'):t('查看来源','Original'),12)}</footer>
    ${note&&s.excerpt?`<details class="english"><summary>${icon('right',12)}${t('原文摘录','Chinese summary')}</summary><p lang="${english?'zh-CN':/[\u4e00-\u9fff]/.test(s.excerpt)?'zh-CN':'en'}">${e(t(s.excerpt,note))}</p></details>`:''}
  </article>`;
}
function sources(r,all) {
  if(!r)return '';
  if(posts[r.id]) return post(r.id);
  const [first,...rest]=r.sources||[];
  if(!first)return '';
  const more=rest.map(s=>sourceCard(s,r)).join('');
  return sourceCard(first,r)+(all?more:more?`<details class="related"><summary>${icon('right',12)}${t('其他来源','Other sources')} (${rest.length})</summary>${more}</details>`:'');
}
function detailRow(r) {
  const {id,time,kind,scope}=r, item=posts[id],extra=item?.related;
  const receipt=item?.observed?t('实测到账 '+item.observed+(time?' · '+time+' 核实':''),'Observed '+item.observed+(time?' · Checked '+time:'')):
    [time,scope].filter(Boolean).join(' · ');
  const status=r.phase==='in_progress'?t('正在发放','In progress'):
    ['reset','credit','unknown'].includes(kind)?t('已确认','Confirmed'):kind==='forecast'?t('预告','Forecast'):'';
  return `<article class="event ${e(kind)}">
    <div class="event-heading">
      <h4>${product.name} ${r.grant==='credit'?t('重置卡','reset credit'):titles[kind]}</h4>
      ${status?`<span class="event-label">${status}</span>`:''}
    </div>
    ${receipt?`<p class="receipt">${e(receipt)}</p>`:''}${sources(r,false)}
    ${extra?`<details class="related"><summary>${icon('right',12)}${t('另有 1 条相关原帖，最早 ','1 related post · ')}${posts[extra].at}</summary>${post(extra)}</details>`:''}
    </article>`;
}
function renderDetail() {
  const week=english?new Date(selected).toLocaleDateString('en',{timeZone:'UTC',weekday:'short'}):'周'+weekday(selected);
  const events=records.filter(r=>r.date===selected);
  const empty=selected>today?t('这一天暂无重置预告。','No forecast for this day.'):t('这一天没有重置记录。','No reset recorded on this day.');
  $('#detail').innerHTML=`<header class="between">
    <h3 id="day-title" aria-live="polite"><time datetime="${selected}">${display(selected)}</time><span>${week}${selected===today?' · '+t('今天','Today'):''}</span></h3>
    <button class="share" data-share="${selected}" aria-label="${t('分享','Share')} ${selected}">${icon('share',18)}</button>
    </header><div class="events">${events.length?events.map(detailRow).join(''):`<div class="empty">
      ${icon('note',30)}<p>${empty}</p>
      ${latest?`<button class="muted-link" data-latest>${t('查看最近记录','Latest record')}${icon('right',15)}</button>`:''}</div>`}</div>`;
}
function renderCalendar() {
  const month=monthOf(selected);
  const monthly=records.filter(r=>monthOf(r.date)===month);
  const stats=summarize(monthly);
  $('#month').textContent=t(month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月',new Date(selected).toLocaleDateString('en',{timeZone:'UTC',month:'long',year:'numeric'}));
  $('#prev').disabled=month===monthOf(first);$('#next').disabled=month===monthOf(last);
  $$('.return').forEach(b=>{b.hidden=selected===today;});
  const key=[['reset',auto,stats.resets],['credit',credit,stats.credits],['forecast',t('预告','Forecast')]];
  for(const kind of ['boost','change','unknown'])if(monthly.some(r=>r.kind===kind))key.push([kind,kind==='unknown'?t('方式未明','Other'):labels[kind]]);
  $('#totals').innerHTML=key.map(([kind,label,count])=>`<li><i class="dot ${kind}"></i>${label}${count!=null?`<b>${count}</b>`:''}</li>`).join('');
  $('#days').innerHTML=grid(month).map(date=>{
    const current=date===selected, outside=monthOf(date)!==month;
    const events=records.filter(r=>r.date===date);
    const kinds=[...new Set(events.map(row=>row.kind))];
    const grants=events.filter(row=>row.kind==='credit').length;
    const badge=kinds.map(k=>k==='credit'&&grants>1?t('发卡×','Credits ×')+grants:labels[k]).join(' · ');
    const label=date+(date===today?t('，今天',', today'):'')+' '+badge;
    const marks=events.filter((row,i)=>row.kind==='credit'||events.findIndex(r=>r.kind===row.kind)===i);
    return `<button class="day ${e(kinds[0]||'')} ${outside?'outside':''}" role="gridcell"
      aria-label="${e(label.trim())}" ${badge?`title="${e(badge)}"`:''} aria-selected="${current}" ${date===today?'aria-current="date"':''}
      data-day="${date}" tabindex="${current?0:-1}" ${date<first||date>last?'disabled':''}>
      <span class="day-num">${Number(date.slice(8))}</span>
      ${badge?`<span aria-hidden="true" class="markers">${marks.map(row=>`<i class="dot ${e(row.kind)}"></i>`).join('')}<span class="sr-only">${badge}</span></span>`:''}
    </button>`;
  }).join('');
  renderDetail();
}
function select(date,focus=false) {
  if(date<first||date>last||!isDate(date))return;
  requestedDate=date;selected=date;stateURL({date});renderCalendar();
  if(focus)$('#days [aria-selected=true]').focus({preventScroll:true});
}
function setStatus() {
  const offline=sourceState==='archive';
  $('#refresh span').textContent=stamp(checked)+(offline?t(' 存档',' saved'):t(' 已核对',' checked'));
  $('#status').textContent=offline?t('暂用本地存档 · 点击时间重试','Saved data · tap timestamp to retry'):
    sourceState==='loading'?t('正在检查更新','Checking for updates'):t('已同步公开记录','Public data synced');
  $('.foot i').style.color=offline?'var(--amber)':'';
}
function render(data) {
  const focus=$('#days')?.contains(document.activeElement);
  const expanded=$$('#view details[open]').map(el=>(el.closest('#detail')?'#detail .':'.')+[...el.classList].join('.'));
  records=data.events;checked=data.checkedAt;sourceState=data.state;
  const confirmed=records.filter(r=>r.date<=today&&['reset','credit'].includes(r.kind));
  latest=confirmed[0]||records[0];
  first=monthOf([records.at(-1)?.date,today].filter(Boolean).sort()[0])+'-01';
  last=addDays(moveMonth(monthOf([records[0]?.date,today].filter(Boolean).sort().at(-1))+'-01',1),-1);
  const next=upcomingEvent(records,today);
  const preferred=next?.undated&&next.date===today?today:latest?.date||today;
  selected=isDate(requestedDate)&&requestedDate>=first&&requestedDate<=last?requestedDate:preferred;
  const stats=summarize(records.filter(r=>r.date>=addDays(today,-89)&&r.date<=today));
  const observed=posts[latest?.id]?.observed;
  const comment=observed?t('实测到账 ','Observed ')+observed:
    latest?.scope||(latest?.kind==='credit'?t('需手动使用','Redeem manually'):latest?.time?t(latest.time+' 记录','Logged at '+latest.time):'');
  $('#latest').innerHTML=`<h2>${icon('confirmed',18)}${labels[latest?.kind]||labels.reset}</h2><p>${latest?display(latest.date):'—'}</p>`;
  $('#arrival').textContent=comment;
  $('#upcoming').innerHTML=`<h2>${icon('clock',17)}${t('下一轮','Next')}</h2><p>${next?(next.undated?labels.forecast:display(next.date)+(next.time&&!['day','unknown'].includes(next.precision)?' <small>'+e(next.time)+'</small>':'')):t('暂无预告','No forecast')}</p>${next?.scope?`<p class="comment">${e(next.scope)}</p>`:''}`;
  $('#original').innerHTML=sources(latest,true)+sources(next,true);
  $('.original').hidden=!$('#original').innerHTML;
  const unit=english?'':'次';
  const summaries=[[auto,stats.resets,unit],[credit,stats.credits,unit],
    [t('间隔中位数','Median gap'),stats.median?Number(stats.median):'—',stats.median?t('天','days'):''],
    [t('上次自动重置','Last reset'),stats.latest?stats.latest.slice(5).replace('-','/'):'—','']];
  $('#stats').innerHTML=summaries.map(([key,value,suffix])=>`<div><dt>${key}</dt><dd>${value}${suffix?`<small> ${suffix}</small>`:''}</dd></div>`).join('');
  if(sourceState==='online')observeReset(product.id,records);
  drawTrends(records,today);
  setStatus();renderCalendar();
  for(const selector of expanded) {const target=$(selector);if(target)target.open=true;}
  if(focus)$('#days [aria-selected=true]').focus({preventScroll:true});
}
let updating;
async function refresh(manual=false) {
  if(updating)return updating;
  today=dayOf();lastTry=Date.now();$('#refresh').setAttribute('aria-busy','true');
  updating=(async()=>{
    try {
      const data=await api('/api/v1/'+product.route+'s',12000);
      if(!data?.events?.length||data.product!==product.id)throw Error('Invalid response');
      if(data.stale&&data.checkedAt>=(checked||0))render({...data,state:'archive'});
      if(data.stale)throw Error('Stale cache');
      render({...data,state:'online'});
    } catch {
      try {
        const {records:events}=await currentEvents(product.id);
        if(!events.length)throw Error('No records');
        render({events:combineEvents(product.id,records,events),state:'online',checkedAt:Date.now()});
      }catch{
        sourceState='archive';setStatus();
      }
    } finally {
      $('#refresh').removeAttribute('aria-busy');updating=null;
      if(manual)toast($('#status').textContent);
      document.body.dataset.source=sourceState;
    }
  })();
  return updating;
}
export async function resetPage() {
  document.addEventListener('error',ev=>{if(ev.target.matches?.('.post img'))ev.target.remove();},true);
  mount(layout());
  $('.original').ontoggle=ev=>{$('#original').hidden=!ev.currentTarget.open;};
  let archive;
  try {archive=await seed('resets');}catch{}
  if(archive) render({events:combineEvents(product.id,archive.entries[product.id]),checkedAt:archive.checkedAt,state:'loading'});
  else {const remote=await api('/api/v1/'+product.route+'s');render({...remote,state:remote.stale?'archive':'online'});}
  resetAlerts(product,()=>records);
  $('#detail').onclick=ev=>{if(latest&&ev.target.closest('[data-latest]'))select(latest.date);};
  $('#prev').onclick=()=>select(moveMonth(selected,-1));
  $('#next').onclick=()=>select(moveMonth(selected,1));
  $$('.return').forEach(b=>b.onclick=()=>select(today));
  $('#refresh').onclick=()=>refresh(true);
  $('.trend-open').onclick=()=>{
    $('.trends').open=true;
    $('.trends').scrollIntoView({behavior:reduced()?'instant':'smooth'});
    $('#trend-window').focus({preventScroll:true});
  };
  swipe($('.picker'),step=>$(step<0?'#prev':'#next').click());
  $('#days').onclick=ev=>{
    const button=ev.target.closest('[data-day]');if(!button)return;
    select(button.dataset.day,ev.detail===0);
    if(!matchMedia('(min-width:860px)').matches)$('#detail').scrollIntoView({behavior:reduced()?'instant':'smooth'});
  };
  $('#days').onkeydown=ev=>{
    const step={ArrowRight:1,ArrowLeft:-1,ArrowDown:7,ArrowUp:-7}[ev.key];
    if(step){ev.preventDefault();select(addDays(selected,step),true);}
    if(['PageDown','PageUp'].includes(ev.key)){ev.preventDefault();select(moveMonth(selected,ev.key==='PageUp'?-1:1),true);}
  };
  shareData(date=>{
    const link=new URL(location.pathname,location.origin);
    if(date)link.searchParams.set('date',date);
    const text=date?records.filter(r=>r.date===date).map(r=>[titles[r.kind],r.time,r.scope,observation(r)].filter(Boolean).join(' · ')).join('\n'):
      [$('#latest').innerText,$('#arrival').textContent,$('#upcoming').innerText,recent(),
        ...$$('#stats div').map(node=>$('dt',node).textContent+' '+$('dd',node).textContent)].filter(Boolean).join('\n');
    return {title:title(page)+(date?' · '+date:''),text:text||t('当天暂无记录。','No events on this date.'),url:link.href};
  });
  const check=()=>{if(!document.hidden&&(Date.now()-lastTry>=900000||today!==dayOf()))refresh();};
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',()=>refresh());
  setInterval(check,60000);refresh();
}
