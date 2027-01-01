import { $, get, put, file, url, t, toast, api, serviceURL, e, modal, icon, copy } from '../lib/ui.js';
import { productById } from '../lib/resets.js';
import { alertEvents, alertID, alertLabel } from '../lib/alerts.js';
import { DAY, stamp } from '../lib/time.js';
import { changedRates } from '../lib/rates.js';
import { price } from '../lib/cost.js';
import { offerDue } from '../lib/credit-alerts.js';
import { selection } from '../lib/state.js';

export async function askNotifications(){
  if(!('Notification' in window)||!isSecureContext)return false;
  try{
    const allowed=Notification.permission==='granted'||(Notification.permission==='default'&&await Notification.requestPermission()==='granted');
    if(allowed&&navigator.serviceWorker){
      await navigator.serviceWorker.register(file('notify.js'),{scope:file('alerts/')}).catch(()=>null);
    }
    return allowed;
  }catch{return false;}
}

export async function notifyReader(tag,title,body,link){
  toast(title+' · '+body);
  if(globalThis.Notification?.permission!=='granted')return;
  const options={body,tag,icon:file('mark.svg'),data:{link}};
  try{
    const worker=await navigator.serviceWorker?.getRegistration(file('alerts/'));
    if(worker?.active){await worker.showNotification(title,options);return;}
    const notice=new Notification(title,options);
    notice.onclick=()=>{window.focus();location.href=link;};
  }catch{/* Browser settings or platform support may limit alerts to the page. */}
}

export function observeReset(id,events){
  const prefs=get('reset-alerts',{});
  const watch=prefs[id];
  if(!watch?.enabled||!productById[id]||!events?.length)return;
  const rows=alertEvents(events);
  const seen=new Set(watch.seen||[]);
  const latest=rows.find(r=>!seen.has(alertID(r))&&Date.parse(r.date+'T23:59:59+08:00')>=watch.since-DAY);
  if(!latest)return;
  prefs[id].seen=[...new Set([...rows.map(alertID),...seen])].slice(0,100);
  if(!put('reset-alerts',prefs))return;
  const product=productById[id];
  void notifyReader('reset-'+id,product.name+' · '+alertLabel(latest,t),
    latest.date+(latest.time?' '+latest.time:'')+' · GMT+8',url(product.route,{date:latest.date}));
}

export function resetAlerts(product,records){
  const button=$('[data-reset-alerts]'),id=product.id;
  const feed=serviceURL+'/feed/resets/'+id+'.xml';
  const enabled=()=>!!get('reset-alerts',{})[id]?.enabled;
  function display(){button.setAttribute('aria-pressed',String(enabled()));}
  display();
  window.addEventListener('storage',display);
  button.onclick=()=>{
    const dlg=modal(product.name+' · '+t('重置提醒','Reset alerts'),`
      <p>${t('有新的公开预告、确认重置或重置卡记录时提醒。是否到账请以个人账户为准。','Get new public forecasts, resets and credit grants. Check delivery in your own account.')}</p>
      <button class="btn" data-alert-toggle></button>
      <p class="meta" role="status" data-alert-state></p>
      <section class="subscription-options">
        <h3>${t('关闭网页后继续接收','Receive updates with the site closed')}</h3>
        <p>${t('邮件和 Telegram 由第三方 RSS 阅读器投递。请在对方页面确认订阅或退订。','Email and Telegram use third-party RSS readers. Confirm or unsubscribe there.')}</p>
        <a target="_blank" rel="noopener noreferrer" href="https://blogtrottr.com/?subscribe=${encodeURIComponent(feed)}">${icon('rss',16)}${t('用 Blogtrottr 订阅邮件','Email with Blogtrottr')}</a>
        <div class="flex">
          <button data-copy-command>${icon('copy',16)}${t('复制订阅命令','Copy command')}</button>
          <a target="_blank" rel="noopener noreferrer" href="https://t.me/RustRssBot">Telegram · RustRssBot</a>
        </div>
        <p class="meta">${t('将命令粘贴到机器人对话中发送即可订阅。也可复制下方地址到其他阅读器。','Send the copied command to the bot, or subscribe to the URL in another RSS reader.')}</p>
        <input readonly aria-label="RSS" value="${e(feed)}"><button data-copy-feed>${icon('copy',16)}${t('复制 RSS 地址','Copy RSS URL')}</button>
      </section>`,'alert-dialog');
    const toggle=$('[data-alert-toggle]',dlg),state=$('[data-alert-state]',dlg);
    function sync(){
      const yes=enabled();
      toggle.textContent=yes?t('关闭本机提醒','Turn off local alerts'):t('开启本机提醒','Enable local alerts');
      toggle.setAttribute('aria-pressed',String(yes));
      state.textContent=yes&&globalThis.Notification?.permission!=='granted'?
        t('系统通知未授权或不可用，打开网站时仅显示站内提醒。','System notifications are unavailable. Alerts will appear in the open site.'):
        t('打开本站时每 15 分钟检查一次，返回网站时也会检查。','Checked every 15 minutes while open and when you return.');
      display();
    }
    toggle.onclick=async()=>{
      const turnOn=!enabled();
      toggle.disabled=true;
      if(turnOn)await askNotifications();
      const prefs=get('reset-alerts',{});
      if(turnOn)prefs[id]={enabled:true,since:Date.now(),seen:alertEvents(records()).map(alertID)};
      else delete prefs[id];
      put('reset-alerts',prefs);toggle.disabled=false;sync();
    };
    $('[data-copy-feed]',dlg).onclick=()=>copy(feed);
    $('[data-copy-command]',dlg).onclick=()=>copy('/sub '+feed);
    sync();
  };
}

export function startAlerts(){
  scheduleOffers();
  let running=false,last=0;
  async function poll(){
    if(running||document.hidden||Date.now()-last<60_000)return;
    running=true;last=Date.now();
    try{
      const ids=Object.keys(get('reset-alerts',{})).filter(id=>Object.hasOwn(productById,id));
      const checks=ids.map(async id=>{
        const result=await api('/api/v1/'+productById[id].route+'s',14000);
        if(!result.stale&&result.product===id)observeReset(id,result.events);
      });
      if(Object.keys(get('price-alerts',{})).length)checks.push(checkPrices());
      await Promise.allSettled(checks);
    }finally{running=false;}
  }
  window.addEventListener('online',poll);
  document.addEventListener('visibilitychange',poll);
  setInterval(poll,900000);
  void poll();
}
const creditLabels={
  expiry:t('个人额度即将到期','Personal credits expiring'),
  closing:t('本期还未记录领取','Claim window closing'),
  renewal:t('已进入新周期，可再次查看领取资格','New cycle. Check eligibility again')
};
export function checkOffers(now=Date.now()){
  const prefs=get('offer-alerts',{});
  const notices=[];
  let changed=false;
  for(const [id,watch] of Object.entries(prefs)){
    const {due,updated}=offerDue(watch,selection('claims'),now);
    if(updated.nextAt!==watch.nextAt||due.length)changed=true;
    prefs[id]=updated;
    for(const event of due)notices.push({...event,id,name:watch.name});
  }
  if(!changed||!put('offer-alerts',prefs))return;
  for(const event of notices){
    void notifyReader('offer-'+event.id+'-'+event.type,event.name,creditLabels[event.type]+
      (event.type==='renewal'?'':' · '+stamp(event.time)+' GMT+8'),url('free-tokens',{id:event.id}));
  }
}
export function scheduleOffers(){
  checkOffers();
  setInterval(()=>checkOffers(),60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkOffers();});
}

async function checkPrices(){
  const latest=await api('/api/v1/price-history');
  const watches=get('price-alerts',{});
  const changes=changedRates(watches,latest);
  if(!changes.length)return;
  for(const {id,prior,pair} of changes)watches[id]={name:prior.name,pair,time:latest.checkedAt};
  if(!put('price-alerts',watches))return;
  for(const {id,prior,pair} of changes){
    const delta=pair.map((v,i)=>v===prior.pair[i]?'':(i?t('输出 ','Output '):t('输入 ','Input '))+price(prior.pair[i])+' → '+price(v)).filter(Boolean).join(' · ');
    void notifyReader('price-'+id,prior.name+' · '+t('价格变动','Price change'),delta+' / 1M',url('leaderboard',{prices:id}));
  }
}
