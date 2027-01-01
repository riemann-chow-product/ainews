import {cycleDay, nextCycle} from './cost.js';
import {weekOf} from './time.js';

export function claimKey(offer,now){
  const day=cycleDay(offer,now);
  const suffix=offer.cycle==='daily'?day:offer.cycle==='weekly'?weekOf(day):offer.cycle==='monthly'?day.slice(0,7):'';
  return offer.id+(suffix?':'+suffix:'');
}

// A personal credit expiry is independent of the provider's claim window.
export function offerDue(watch,claims,now=Date.now()){
  const due=[],nextAt=nextCycle(watch,now);
  const updated={...watch,nextAt};
  const before=watch.lead*60000;
  if(watch.expiry>now&&watch.expiry-now<=before&&watch.warned!==watch.expiry){
    due.push({type:'expiry',time:watch.expiry});
    updated.warned=watch.expiry;
  }
  if(nextAt&&!claims.has(claimKey(watch,now))){
    if(watch.closing&&nextAt-now<=before&&watch.closed!==nextAt){
      due.push({type:'closing',time:nextAt});
      updated.closed=nextAt;
    }else if(watch.renewal&&watch.nextAt&&now>=watch.nextAt){
      due.push({type:'renewal',time:now});
    }
  }
  return {due,updated};
}

const calendarTime=ts=>new Date(ts).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
const text=value=>String(value).replace(/([,;\\])/g,'\\$1').replace(/[\r\n]+/g,'\\n');
export function offerCalendar(id,name,events,link,now=Date.now()){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AINEWS//Credit reminders//EN'];
  for(const {type,time,label,lead} of events){
    const title=text(name+' · '+label);
    lines.push('BEGIN:VEVENT','UID:'+text(id)+'-'+type+'-'+time+'@ainews',
      'DTSTAMP:'+calendarTime(now),'DTSTART:'+calendarTime(time),'DURATION:PT5M',
      'SUMMARY:'+title,'URL:'+link,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title,
      'TRIGGER:-PT'+Math.max(0,Math.min(lead,Math.floor((time-now)/60000)))+'M',
      'END:VALARM','END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].join('\r\n');
}
