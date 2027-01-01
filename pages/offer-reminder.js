import { $, t, e, icon, get, put, modal, toast, url, download, option } from '../lib/ui.js';
import { beijing } from '../lib/time.js';
import { nextCycle } from '../lib/cost.js';
import { offerCalendar, claimKey } from '../lib/credit-alerts.js';
import { selection } from '../lib/state.js';
import { askNotifications, checkOffers } from './alerts.js';

export const watchesOffer=id=>!!get('offer-alerts',{})[id];
export function offerBell(o){
  const name=e(o.name+' · '+t('额度提醒','Credit reminders'));
  return `<button class="round offer-bell" data-offer-bell="${e(o.id)}" aria-pressed="${watchesOffer(o.id)}" aria-label="${name}" title="${name}">${icon('bell',17)}</button>`;
}
export function offerReminder(o,redraw){
  const old=get('offer-alerts',{})[o.id];
  const nextAt=nextCycle(o);
  const time=value=>beijing(value).replace(' ','T');
  const dlg=modal(o.name+' · '+t('额度提醒','Credit reminders'),`
    <form class="form" id="offer-reminder">
      ${nextAt?`
        <p class="meta">${t('下次周期切换','Next cycle')} · ${beijing(nextAt)} GMT+8${!o.resetUtc?t('。按北京时间估算，实际发放以服务商为准。','. Estimated calendar boundary. Check with the provider.'):''}</p>
        <label class="reminder-check"><input type="checkbox" name="closing" ${!old||old.closing?'checked':''}>${t('本期即将结束且未标记已领时提醒','Warn before the cycle ends if unclaimed')}</label>
        <label class="reminder-check"><input type="checkbox" name="renewal" ${!old||old.renewal?'checked':''}>${t('新周期可以再领时提醒','Notify me at the next cycle')}</label>`:''}
      <label>${t('个人额度到期时间','Personal expiry')} · GMT+8 ${nextAt?t('（可选）','(optional)'):''}
        <input type="datetime-local" name="expiry" min="${time(Date.now()+60000)}" value="${old?.expiry>Date.now()?time(old.expiry):''}" ${nextAt?'':'required'}></label>
      <label>${t('提前提醒','Notify before the deadline')}
        <select name="lead">${[15,60,180,720].map(m=>option(String(m),m<60?m+t(' 分钟',' min'):m/60+t(' 小时',' h'),String(old?.lead||60))).join('')}</select></label>
      <p class="meta">${t('到期时间请按服务商账户填写。本站在本机打开时每分钟检查。也可将下一次提醒导入系统日历，关闭网页后仍可使用。','Enter the expiry shown in your account. AINEWS checks every minute while open. Export the next reminders to a calendar to use offline.')}</p>
      <div class="flex"><button class="primary" type="submit">${t('保存提醒','Save reminders')}</button>
        <button class="btn" type="button" data-ical>${icon('note',15)}${t('导出日历','Export calendar')}</button>
        ${old?`<button type="button" class="muted-link" data-unwatch>${t('关闭提醒','Turn off')}</button>`:''}</div>
      <p class="meta" role="status" data-reminder-status></p>
    </form>`);
  const form=$('#offer-reminder',dlg);
  const message=text=>{$('[data-reminder-status]',dlg).textContent=text;};
  function settings(){
    if(!form.reportValidity())return;
    const values=new FormData(form);
    const expiry=values.get('expiry')?Date.parse(values.get('expiry')+ '+08:00'):null;
    const closing=values.has('closing'),renewal=values.has('renewal');
    if(!expiry&&!closing&&!renewal)return message(t('请选择至少一项提醒。','Select at least one reminder.'));
    if(expiry&&expiry<=Date.now())return message(t('请选择还未到期的时间。','Choose a future date.'));
    return {id:o.id,name:o.name,cycle:o.cycle,resetUtc:o.resetUtc,nextAt:nextCycle(o),
      lead:Number(values.get('lead')),closing,renewal,expiry,warned:old?.warned,closed:old?.closed};
  }
  form.onsubmit=async ev=>{
    ev.preventDefault();
    const watch=settings();if(!watch)return;
    const button=$('button[type=submit]',form);button.disabled=true;
    const allowed=await askNotifications();
    button.disabled=false;
    if(!form.isConnected||!dlg.open)return;
    if(!put('offer-alerts',{...get('offer-alerts',{}),[o.id]:watch}))return message(t('保存失败，请检查本机存储。','Check local storage and retry.'));
    dlg.close();redraw();
    toast(allowed?t('本机提醒已保存','Local reminders saved'):t('已保存，将在站内提醒','Saved for in-page reminders'));
    checkOffers();
  };
  $('[data-ical]',dlg).onclick=()=>{
    const watch=settings();if(!watch)return;
    const events=[];
    if(watch.expiry)events.push({type:'expiry',time:watch.expiry,lead:watch.lead,label:t('额度到期','Credits expire')});
    if(watch.closing&&!selection('claims').has(claimKey(o,Date.now())))
      events.push({type:'closing',time:watch.nextAt,lead:watch.lead,label:t('本周期结束','Cycle ends')});
    if(watch.renewal)events.push({type:'renewal',time:watch.nextAt,lead:0,label:t('新周期开始','New cycle')});
    if(!events.length)return message(t('本期已记录领取，暂无可导出的提醒。','Already marked claimed. No event to export.'));
    download('ainews-'+o.id+'.ics',offerCalendar(o.id,o.name,events,url('free-tokens',{id:o.id})),'text/calendar;charset=utf-8');
    message(t('日历文件只含下一次提醒，导入后不会随卡册更新。','The calendar contains the next reminders only. Imported events will not sync.'));
  };
  if(old)$('[data-unwatch]',dlg).onclick=()=>{
    const prefs=get('offer-alerts',{});delete prefs[o.id];
    put('offer-alerts',prefs);dlg.close();redraw();toast(t('本机提醒已关闭','Local reminders off'));
  };
}
