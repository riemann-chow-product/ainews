import { $, $$, e, t, english, title, url, page, icon, mount, external, params, stateURL, shareButton, tabbar, reduced, api, seed, toast, file } from '../lib/ui.js';
import { shareData } from '../lib/share.js';
import { dayOf, stamp, isDate } from '../lib/time.js';
import { products, combineEvents, currentEvents, upcomingEvent } from '../lib/resets.js';
import { posts } from '../records.js';
import { addDays, dateLabel, grid, monthOf, moveMonth, summarize } from '../calendar.js';

const product=products.find(p=>p.route===page);
let today=dayOf();
const display=d=>english?new Date(d).toLocaleDateString('en',{timeZone:'UTC',day:'numeric',month:'short'}):dateLabel(d);
const labels={reset:t('已确认重置','Reset'),credit:t('重置卡','Credit'),forecast:t('重置预告','Forecast'),unknown:t('已确认重置','Confirmed'),boost:t('额度提升','Boost'),change:t('限额调整','Limit change')};
const titles={reset:t('自动重置','automatic reset'),credit:t('重置卡发放','reset credits'),forecast:t('重置预告','reset forecast'),
  unknown:t('额度重置','quota reset'),boost:t('额度提升','temporary boost'),change:t('限额调整','limit change')};
const textTimes=n=>english?String(n):n+' 次';
const auto=t('自动重置','Automatic resets'),credit=t('发放重置卡','Reset credits');
const recent=()=>t('近 90 天','Last 90 days');
let requestedDate=params.get('date');
let records=[],selected,latest,first,last,checked,sourceState,lastTry=0;
const observation=r=>posts[r?.id]?.observed?t('AIHOT 实测到账 '+posts[r.id].observed+'（北京时间）','AIHOT observed '+posts[r.id].observed+' GMT+8'):'';
const intro=()=>t('跟踪 '+product.people+' 发布的 '+product.name+' 额度重置'+(product.credits?'和重置卡发放':'')+'消息',
  'Quota resets'+(product.credits?' and reset credits':'')+' for '+product.name+' from '+product.people.replaceAll(' 和 ',' and '));
function layout() {
  const heading=t('重置监控','Quota resets');
  const back=t('回到今天','Today');
  return `<header class="heading">
      <div class="between"><h1><span class="sr-only">${product.name} ${t('额度','')}</span>${heading}</h1>${shareButton()}</div>
      <div class="intro"><p>${e(intro())}</p><p>${t('全部为北京时间 · GMT+8','Beijing time · GMT+8')}</p></div>
    </header>
    ${tabbar(products.map(p=>[p.route,p.name]),page,t('产品','Product'))}
    <p class="checked"><button id="refresh" title="${t('刷新重置数据','Refresh data')}"></button></p>
    <section class="overview" aria-label="${t('最近动态','Latest changes')}">
      <div class="latest"><div id="latest"></div><div id="upcoming"></div></div>
      <details class="original"><summary>${t('查看原帖','Source posts')}${icon('down',13)}</summary><div id="original"></div></details>
    </section>
    <h2 class="stats-title">${recent()}</h2><dl id="stats"></dl>
    <section class="calendar">
      <h2>${t('重置日历','Reset calendar')}</h2><p>${t('点日期查看适用范围和原帖。预告不计入次数。','Select a date for coverage and sources. Forecasts are excluded from totals.')}</p>
      <div class="panel">
        <div class="picker">
          <div class="between"><h3 id="month" aria-live="polite"></h3>
            <div class="controls">
              <button class="return" hidden>${back}</button>
              <button id="prev" aria-label="${t('上个月','Previous month')}">${icon('left',15)}</button>
              <button id="next" aria-label="${t('下个月','Next month')}">${icon('right',15)}</button>
            </div>
          </div>
          <div class="month-meta"><p id="totals"></p><button class="return" hidden>${back}</button></div>
          <div class="weekdays" aria-hidden="true">${(english?['M','T','W','T','F','S','S']:[...'一二三四五六日']).map(x=>'<span>'+x+'</span>').join('')}</div>
          <div id="days" role="grid" aria-labelledby="month" aria-description="${t('使用方向键切换日期','Use the arrow keys to move between days')}"></div>
          <ul class="legend">${['reset','credit','forecast'].map(k=>`<li class="${k}">${labels[k]}</li>`).join('')}</ul>
        </div>
        <aside id="detail" aria-labelledby="day-title"></aside>
      </div>
    </section>
    <details class="guide">
      <summary>${icon('right',13)}${t('怎样看重置记录？','How to read these records')}</summary>
      <div>
        <p><strong>${t('记录时间。','Timing. ')}</strong>${t('统一使用北京时间。公开发帖时间与账户实际收到额度的时间可能不同。','Dates use Beijing time. Delivery may differ from the post time.')}</p>
        <p><strong>${t('统计方法。','Counting. ')}</strong>${t('按当天往前统计 90 天。同一天的自动重置只计一次，发卡按不同发放记录单独计数。预告、临时加量和方式未明确的记录不计入两项统计。','Count reset days and separate credit grants over the last 90 days. Forecasts, boosts and unspecified methods are excluded.')}</p>
        <p><strong>${t('重置卡。','Credits. ')}</strong>${t('需要手动使用才会恢复额度。实际发放范围请以账户为准。','Redeem credits manually. Check eligibility in your account.')}</p>
        <p><strong>${t('到账区间。','Observed times. ')}</strong>${t('来自公开的个别账户观察记录，不能代表所有账户。','Public delivery windows reflect individual accounts.')}</p>
        <p><strong>${t('来源与更新。','Sources. ')}</strong>${external('https://tooloy.com/docs/mcp','Tooloy MCP')} ${t('提供历史记录和来源索引。打开页面时检查更新，服务端每个产品缓存 15 分钟。点击上方核对时间可刷新。','provides event history and source links. Records are checked on page load with a 15 minute server cache. Tap the timestamp to refresh.')}</p>
        <p><strong>${t('有遗漏？','Missing a record? ')}</strong><a href="${url('feedback',{kind:'correction',product:product.name})}">${t('提交纠错','Submit a correction')}</a> · <a href="${url('agent',{section:'api'})}">${t('使用 API 查询','API access')}</a></p>
      </div>
    </details>
    <footer class="foot"><span><i></i><span id="status"></span></span><span>${t('AINEWS 整理 · 非官方页面','AINEWS · Unofficial tracker')}</span></footer>`;
}
function xLink(id) {return external('https://x.com/thsottiaux/status/'+id,t('在 X 查看','Open on X'),12);}
function post(id) {
  const p=posts[id];
  if(!p)return '';
  const quote=p.quote;
  return `<article class="post"><header>
      <img width="36" height="36" alt="" referrerpolicy="no-referrer" src="https://pbs.twimg.com/profile_images/2093807917833281537/2yBgpwVV_bigger.jpg">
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
  const note=r.sources?.[0]?.url===s.url?r.note:'';
  const body=s.excerpt||r.scope||product.name+' '+titles[r.kind]+' · '+r.date;
  const primary=note?t(note,body):body;
  return `<article class="post">
    <header><span class="avatar">${e(name[0])}</span><div><strong>${e(name)}</strong><small>${isX?'@':''}${e(author)}</small></div></header>
    <blockquote>${e(primary)}</blockquote>
    <footer class="between"><time>${e(s.posted?.slice(5).replace('-','/')||r.date)}</time>
    ${external(s.url,isX?t('在 X 查看','Open on X'):t('查看来源','Original'),12)}</footer>
    ${note&&s.excerpt?`<details class="english"><summary>${icon('right',12)}${t('原文摘录','Chinese summary')}</summary><p>${e(t(s.excerpt,note))}</p></details>`:''}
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
  const {id,date,time,kind,scope}=r, item=posts[id],extra=item?.related;
  const receipt=item?.observed?observation(r)+t(' · 到账日期 '+display(date)+' · 核实于 '+date.slice(5).replace('-','/')+' '+time,' · Checked on '+date+' '+time)
    :scope||t('适用范围请以原帖和账户实际显示为准。','Check eligibility in the source and your account.');
  return `<article class="event ${e(kind)}">
    <span class="event-label">${r.phase==='in_progress'?t('正在发放','In progress'):labels[kind]}</span><h4>${product.name} ${r.grant==='credit'?t('重置卡','reset credit'):titles[kind]}</h4>
    <p class="byline">${item?'Tibo · '+e(item.at)+t(' 发帖',' posted'):display(date)+(time?' · '+e(time):'')+t(' 记录',' recorded')}</p>
    <p class="receipt">${e(receipt)}</p>${sources(r,false)}
    ${extra?`<details class="related"><summary>${icon('right',12)}${t('另有 1 条相关原帖，最早 ','1 related post · ')}${posts[extra].at}</summary>${post(extra)}</details>`:''}
    </article>`;
}
function renderDetail() {
  const [year,month,day]=selected.split('-');
  const events=records.filter(r=>r.date===selected);
  const empty=selected>today?t('这一天暂无重置预告。','No forecast for this day.'):t('这一天没有重置记录。','No reset recorded on this day.');
  $('#detail').innerHTML=`<header class="between">
    <h3 id="day-title" aria-live="polite">${t(Number(month)+' 月 '+Number(day)+' 日',display(selected))}${selected===today?`<span>${t('今天','Today')}</span>`:''}</h3>
    <div class="year">${year}<button class="share" data-share="${selected}" aria-label="${t('分享','Share')} ${selected}">${icon('share',20)}</button></div>
    </header><div class="events">${events.length?events.map(detailRow).join(''):`<p class="empty">${empty}</p>`}</div>`;
}
function renderCalendar() {
  const month=monthOf(selected);
  const stats=summarize(records.filter(r=>monthOf(r.date)===month));
  $('#month').textContent=t(month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月',new Date(selected).toLocaleDateString('en',{timeZone:'UTC',month:'long',year:'numeric'}));
  $('#prev').disabled=month===monthOf(first);$('#next').disabled=month===monthOf(last);
  $$('.return').forEach(b=>{b.hidden=selected===today;});
  $('#totals').innerHTML=`<span>${auto} ${textTimes(stats.resets)}</span>`+`<span>${credit} ${textTimes(stats.credits)}</span>`;
  $('#days').innerHTML=grid(month).map(date=>{
    const current=date===selected, outside=monthOf(date)!==month;
    const events=records.filter(r=>r.date===date);
    const kinds=[...new Set(events.map(row=>row.kind))];
    const grants=events.filter(row=>row.kind==='credit').length;
    const badge=grants>1?t('发卡×','Credits ×')+grants:kinds.map(k=>kinds.length>1&&k==='reset'?t('已确认重置','Reset'):labels[k]).join(' ');
    const label=date+(date===today?t('，今天',', today'):'')+kinds.map(k=>' '+labels[k]).join('');
    return `<button class="day ${e(kinds[0]||'')} ${outside?'outside':''}" role="gridcell"
      aria-label="${e(label)}" aria-selected="${current}" ${date===today?'aria-current="date"':''}
      data-day="${date}" tabindex="${current?0:-1}" ${date<first||date>last?'disabled':''}>
      <span>${Number(date.slice(8))}</span>${kinds.length?`<b class="badge">${badge}</b>`:''}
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
  $('#refresh').textContent=(offline?t('上次保存 ','Saved '):t('上次完整核对 ','Last checked '))+stamp(checked);
  $('#status').textContent=offline?t('暂用本地存档 · 点击时间重试','Saved data · tap timestamp to retry'):
    sourceState==='loading'?t('正在检查更新','Checking for updates'):t('已同步公开记录','Public data synced');
  $('.foot i').style.color=offline?'var(--amber)':'';
}
function render(data) {
  const focus=$('#days')?.contains(document.activeElement);
  const expanded=$$('#view details[open]').map(el=>el.closest('#detail')?'#detail .'+el.className:'.'+el.className);
  records=data.events;checked=data.checkedAt;sourceState=data.state;
  const confirmed=records.filter(r=>r.date<=today&&['reset','credit'].includes(r.kind));
  latest=confirmed[0]||records[0];
  first=monthOf([records.at(-1)?.date,today].filter(Boolean).sort()[0])+'-01';
  last=addDays(moveMonth(monthOf([records[0]?.date,today].filter(Boolean).sort().at(-1))+'-01',1),-1);
  const next=upcomingEvent(records,today);
  const preferred=next?.undated&&next.date===today?today:latest?.date||today;
  selected=isDate(requestedDate)&&requestedDate>=first&&requestedDate<=last?requestedDate:preferred;
  const stats=summarize(records.filter(r=>r.date>=addDays(today,-89)&&r.date<=today));
  const comment=latest?(observation(latest)||(latest.kind==='credit'?t('重置卡需手动使用。','Redeem manually. '):'')+(latest.scope||'')):'';
  $('#latest').innerHTML=`<h2>${labels[latest?.kind]||labels.reset}</h2><p>${latest?display(latest.date):'—'}</p>${comment?`<p class="comment">${e(comment)}</p>`:''}`;
  $('#upcoming').innerHTML=`<h2>${t('下一轮','Next')}</h2><p>${next?(next.undated?labels.forecast:display(next.date)):t('暂无预告','No forecast')}</p>${next?.scope?`<p class="comment">${e(next.scope)}</p>`:''}`;
  $('#original').innerHTML=sources(latest,true)+sources(next,true);
  $('.original').hidden=!$('#original').innerHTML;
  const summaries=[[auto,textTimes(stats.resets)],[credit,textTimes(stats.credits)],
    [t('自动重置间隔中位数','Median interval'),stats.median?Number(stats.median)+t(' 天',' days'):'—'],
    [t('上次自动重置','Latest reset'),stats.latest?display(stats.latest):'—']];
  $('#stats').innerHTML=summaries.map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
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
  document.addEventListener('error',ev=>{if(ev.target.matches?.('.post img'))ev.target.outerHTML='<span class="avatar" aria-hidden="true">T</span>';},true);
  mount(layout());
  let archive;
  try {archive=await seed('resets');}catch{}
  if(archive) render({events:combineEvents(product.id,archive.entries[product.id]),checkedAt:archive.checkedAt,state:'loading'});
  else {const remote=await api('/api/v1/'+product.route+'s');render({...remote,state:remote.stale?'archive':'online'});}
  $('#prev').onclick=()=>select(moveMonth(selected,-1));
  $('#next').onclick=()=>select(moveMonth(selected,1));
  $$('.return').forEach(b=>b.onclick=()=>select(today));
  $('#refresh').onclick=()=>refresh(true);
  $('#days').onclick=ev=>{
    const button=ev.target.closest('[data-day]');if(!button)return;
    select(button.dataset.day,ev.detail===0);
    if(!matchMedia('(min-width:700px)').matches)$('#detail').scrollIntoView({behavior:reduced()?'instant':'smooth'});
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
      [$('#latest').innerText,$('#upcoming').innerText,recent(),$('#stats').innerText].join('\n');
    return {title:title(page)+(date?' · '+date:''),text:text||t('当天暂无记录。','No events on this date.'),url:link.href};
  });
  const check=()=>{if(!document.hidden&&(Date.now()-lastTry>=900000||today!==dayOf()))refresh();};
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',()=>refresh());
  setInterval(check,60000);refresh();
}
