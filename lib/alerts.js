const labels={
  reset:['确认重置','Confirmed reset'],
  credit:['重置卡发放','Reset credit'],
  forecast:['重置预告','Reset announced']
};
export const alertEvents=rows=>rows.filter(r=>Object.hasOwn(labels,r.kind)&&r.phase!=='in_progress').slice(0,40);
export const alertID=r=>r.kind+'-'+(r.id||r.date+'-'+(r.time||''));
export const alertLabel=(r,t=(zh)=>zh)=>t(...labels[r.kind]);
