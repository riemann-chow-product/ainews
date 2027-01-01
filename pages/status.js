import { $, $$, e, t, title, page, icon, api, seed, mount, heading, pill, option, external, empty, params, stateURL, toast } from '../lib/ui.js';
import { beijing, stamp } from '../lib/time.js';
import { shareData } from '../lib/share.js';
import { platforms, closed, isCurrent } from '../lib/platforms.js';

const states={
  normal:t('运行正常','Operational'),unknown:t('暂无法核实','Unverified'),maintenance:t('维护中','Maintenance'),
  unreported:t('暂无异常通报','No issues reported'),disruption:t('服务受影响','Disruption'),outage:t('重大故障','Major outage'),
  monitoring:t('修复后观察','Monitoring'),investigating:t('排查中','Investigating'),reported:t('已报告','Reported'),
  identified:t('已定位','Identified'),resolved:t('已恢复','Resolved')
};
const filters={all:t('全部事件','All incidents'),active:t('处理中','Open'),resolved:states.resolved};

function renderEvent(item){
  const {site,record,stale}=item;
  const when=record.start||record.reported;
  const duration=record.start&&record.end?Math.round((record.end-record.start)/60000):null;
  const state=stale&&!closed(record)?'unknown':record.state;
  const info=[
    when?(record.start?t('开始 ','Started '):t('公告 ','Reported '))+beijing(when):'',
    record.end?t('恢复 ','Restored ')+beijing(record.end):'',
    duration>0?duration+t(' 分钟',' min'):''
  ].filter(Boolean);
  return `<article class="service-event">
    <div><b>${e(site.name)}</b><span class="health-label" data-health="${e(state)}">${states[state]||states.unknown}</span></div>
    <div><h3>${e(record.name)}</h3><p class="meta">${info.map(e).join(' · ')}</p></div>
    ${external(record.url,t('官方记录','Official report'))}
  </article>`;
}

export async function statusPage(){
  let selected=platforms.some(s=>s.id===params.get('platform'))?params.get('platform'):'';
  let filter=Object.hasOwn(filters,params.get('state'))?params.get('state'):'all';
  let busy=false,limit=12;
  const data=new Map();
  const stored=await seed('incidents').catch(()=>[]);
  for(const row of stored)data.set(row.id,{...row,stale:true});
  mount(heading(title(page),t('汇总官方状态页与事件公告 · 北京时间','Official status pages and incidents · GMT+8'))+`
    <div class="between status-summary"><p class="meta" id="health-count" role="status"></p>
      <button class="btn" data-status-refresh>${icon('refresh',15)}${t('重新核对','Refresh')}</button>
    </div>
    <div class="platform-cards"></div>
    <section class="paper recent-events">
      <div class="between status-tools">
        <h2>${t('故障与恢复记录','Incident history')}</h2>
        <div class="flex"><div class="pills">${Object.entries(filters).map(([k,name])=>pill('status-filter',k,name,k===filter)).join('')}</div>
        <select id="platform-filter" aria-label="${t('选择平台','Platform')}">${option('',t('全部平台','All platforms'),selected)}
        ${platforms.map(s=>option(s.id,s.name,selected)).join('')}</select></div>
      </div>
      <div id="status-history"></div>
    </section>
    <p class="credits">${t('状态来自平台公告，可能晚于实际故障。Google Cloud 仅展示 Gemini 和 Vertex AI 通报，GitHub 仅展示 Copilot。超过 15 分钟未核实的状态不计为正常。','Public reports can lag. Google Cloud covers Gemini and Vertex AI, GitHub covers Copilot. Data older than 15 minutes cannot establish current health.')}</p>`);
  const select=$('#platform-filter'),button=$('[data-status-refresh]');
  function draw(){
    const records=[],summary=[];
    let count=0,affected=0;
    $('.platform-cards').innerHTML=platforms.map(site=>{
      const item=data.get(site.id);
      const stale=!isCurrent(item);
      const state=!stale&&Object.hasOwn(states,item.state)?item.state:'unknown';
      if(state!=='unknown')count++;
      if(['outage','disruption'].includes(state))affected++;
      summary.push(site.name+' · '+states[state]);
      for(const record of item?.records||[])records.push({record,site,stale});
      const time=item?.checkedAt?(stale?t('存档 ','Saved '):t('核对于 ','Checked '))+stamp(item.checkedAt):t('暂无数据','No data');
      return `<article class="paper platform-card" data-provider="${site.id}" data-selected="${selected===site.id}">
        <div class="between"><h2><button data-choose-service="${site.id}" aria-pressed="${selected===site.id}">${e(site.name)}</button></h2>
          <span class="health-label" data-health="${state}">${states[state]}</span></div>
        <p class="meta">${site.scope}</p>
        <footer class="between"><span>${time}</span>${external(site.url,t('官网状态','Status page'))}</footer>
      </article>`;
    }).join('');
    const result=count?t('已核对 '+count+' / '+platforms.length+' 个平台 · 其中 '+affected+' 个受影响',count+' / '+platforms.length+' checked · '+affected+' of these affected'):
      t('暂未核实当前状态，下方保留历史记录。','Live status unavailable. Showing saved history.');
    $('#health-count').textContent=busy?t('正在核对官方状态…','Checking official reports…'):result;
    const shown=records.filter(({site,record})=>(!selected||selected===site.id)&&
      (filter==='all'||(filter==='resolved')===closed(record)))
      .sort((a,b)=>Number(closed(a.record))-Number(closed(b.record))||b.record.last-a.record.last);
    const message=filter==='active'?t('当前记录中没有正在处理的事件。','No open incidents in these records.'):t('暂未取得匹配的事件记录。','No matching reports available.');
    $('#status-history').innerHTML=shown.length?shown.slice(0,limit).map(renderEvent).join('')+
      (shown.length>limit?`<button class="muted-link" data-status-more>${t('查看更多','Show more')}${icon('down',15)}</button>`:''):empty(message);
    select.value=selected;
    for(const b of $$('[data-status-filter]'))b.setAttribute('aria-pressed',String(b.dataset.statusFilter===filter));
    stateURL({platform:selected,state:filter==='all'?'':filter});
    shareData(()=>({title:title(page),text:summary.join('\n')}));
  }
  async function refresh(manual=false){
    if(busy)return;
    busy=true;button.disabled=true;draw();
    try{
      const res=await api('/api/v1/platform-status',16000);
      if(!Array.isArray(res.services))throw Error('Invalid provider list');
      for(const site of platforms){
        const fresh=res.services.find(s=>s.id===site.id);
        const previous=data.get(site.id);
        if(!fresh||!fresh.checkedAt||fresh.checkedAt<(previous?.checkedAt||0)){
          if(previous)previous.stale=true;
          continue;
        }
        data.set(site.id,{...fresh,records:fresh.records?.length?fresh.records:!fresh.hasHistory?previous?.records||[]:[]});
      }
      document.body.dataset.source=res.services.some(isCurrent)?'online':'archive';
    }catch{
      for(const item of data.values())item.stale=true;
      document.body.dataset.source='archive';
      if(manual)toast(t('暂时无法刷新，保留已存档的事件。','Refresh unavailable. Showing saved incidents.'));
    }finally{
      busy=false;button.disabled=false;draw();
    }
  }
  $('.platform-cards').onclick=ev=>{
    const b=ev.target.closest('[data-choose-service]');if(!b)return;
    const key=b.dataset.chooseService;
    selected=key===selected?'':key;limit=12;draw();
    $('.recent-events').scrollIntoView({block:'start'});
  };
  select.onchange=()=>{selected=select.value;limit=12;draw();};
  for(const b of $$('[data-status-filter]'))b.onclick=()=>{filter=b.dataset.statusFilter;limit=12;draw();};
  $('#status-history').onclick=ev=>{if(ev.target.closest('[data-status-more]')){limit+=12;draw();}};
  button.onclick=()=>refresh(true);
  window.addEventListener('online',()=>refresh());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  setInterval(()=>{if(!document.hidden)refresh();},3*60000);
  void refresh();
}
