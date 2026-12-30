import { dayOf, DAY, weekOf } from './time.js';
export const domestic=new Set(['Moonshot AI','Alibaba','Z.ai','Xiaomi','Baidu','DeepSeek','ByteDance','Tencent','MiniMax','StepFun','Unisound','01.AI','Baidu AI','Huawei','iFlytek','Meituan','Shanghai AI Lab','InclusionAI','Qwen','Kuaishou','Ant Group']);
export function modelCost(model,input,output) {
  if(!Number.isFinite(input)||!Number.isFinite(output)||Math.min(input,output)<0)return null;
  if((input&&!Number.isFinite(model.input))||(output&&!Number.isFinite(model.output)))return null;
  return ((model.input||0)*input+(model.output||0)*output)/1e6;
}
export const price=(usd,rate=0)=>{
  if(usd==null||!Number.isFinite(usd))return '—';
  const amount=usd*(rate>0?rate:1);
  const digits=amount>0&&amount<.1?6:amount<1?4:2;
  return (rate>0?'¥':'$')+new Intl.NumberFormat('en-US',{maximumFractionDigits:digits}).format(amount);
};
export function cycleDay(offer,time=Date.now()) {
  if(!offer.resetUtc)return dayOf(time);
  const [hour,minutes]=offer.resetUtc.split(':').map(Number);
  return new Date(time-(hour*60+minutes)*60000).toISOString().slice(0,10);
}
export function claimed(offer,record,time=Date.now()) {
  if(!record)return false;
  if(offer.cycle==='daily')return record===cycleDay(offer,time);
  if(offer.cycle==='weekly')return weekOf(record)===weekOf(cycleDay(offer,time));
  if(offer.cycle==='monthly')return record.slice(0,7)===cycleDay(offer,time).slice(0,7);
  return true;
}
export function nextCycle(offer,time=Date.now()) {
  if(!['daily','weekly','monthly'].includes(offer.cycle))return null;
  const start=Date.parse(cycleDay(offer,time)+'T'+(offer.resetUtc?offer.resetUtc+':00Z':'00:00:00+08:00'));
  if(offer.cycle==='daily')return start+DAY;
  const day=cycleDay(offer,time);
  if(offer.cycle==='weekly')return start+Date.parse(weekOf(day))+7*DAY-Date.parse(day);
  const base=new Date(Date.UTC(Number(day.slice(0,4)),Number(day.slice(5,7)),1));
  return base.getTime()+start-Date.parse(day);
}
export function remaining(ms) {
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export const csv=rows=>'\uFEFF'+rows.map(row=>row.map(value=>{
  let text=String(value??'').replaceAll('"','""');
  if(typeof value==='string'&&/^[\t \n\r]*[=+@-]/.test(text))text="'"+text;
  return '"'+text+'"';
}).join(',')).join('\r\n');
export function frontier(models) {
  const ranked=models.filter(row=>Number.isFinite(row.cost)).sort((a,b)=>a.cost-b.cost||b.score-a.score);
  const leaders=[],better=new Map();
  for(const row of ranked){
    const last=leaders.at(-1);
    if(!last||row.score>last.score)leaders.push(row);
    else if(last.cost<row.cost||last.score>row.score)better.set(row.key,last);
  }
  return {leaders,better};
}
