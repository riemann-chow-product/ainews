// Treat dates as civil dates. UTC arithmetic keeps browser time zones and DST out of the grid.
export const DAY = 86400000;
export const iso = date => new Date(date).toISOString().slice(0, 10);
export const addDays = (date, count) => iso(Date.parse(date) + count * DAY);
export const monthOf = date => date.slice(0, 7);
export const dateLabel = date => Number(date.slice(5, 7)) + '月' + Number(date.slice(8)) + '日';

export function moveMonth(date, step) {
  const d = new Date(date);
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + step + 1, 0));
  end.setUTCDate(Math.min(d.getUTCDate(), end.getUTCDate()));
  return iso(end);
}

export function grid(month) {
  const first = month + '-01';
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const count = (Date.parse(moveMonth(first, 1)) - Date.parse(first)) / DAY;
  const cells = Math.ceil((offset + count) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(first, i - offset));
}

export function summarize(events) {
  const credits = new Set();
  const resets = new Map();
  for (const event of events) {
    if (event.kind === 'credit') credits.add(event.id || event.date);
    if (event.kind !== 'reset') continue;
    const time = Date.parse(event.date + 'T' + (event.time || '00:00') + ':00+08:00');
    resets.set(event.date, Math.min(time, resets.get(event.date) ?? Infinity));
  }
  const times = Array.from(resets.values()).sort((a, b) => a - b);
  const gaps = times.slice(1).map((time, i) => (time - times[i]) / DAY).sort((a, b) => a - b);
  const half = Math.floor(gaps.length / 2);
  const median = gaps.length % 2 ? gaps[half] : (gaps[half - 1] + gaps[half]) / 2;
  return {
    resets: resets.size, credits: credits.size, latest: [...resets.keys()].sort().at(-1),
    median: gaps.length ? median.toFixed(1) : null
  };
}
// Civil-day gaps are distinct from elapsed hours. A date-only event belongs
// to the interval distribution but never to the midnight time bucket.
export function resetPatterns(records,today,windowDays=90) {
  const byDay=new Map();
  const cutoff=windowDays?addDays(today,1-windowDays):'';
  for(const row of records){
    if(row.kind!=='reset'||row.date>today||row.date<cutoff||row.phase==='in_progress')continue;
    const time=/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)&&!['day','unknown'].includes(row.precision)?row.time:null;
    const known=byDay.get(row.date);
    if(!known||time&&time<known)byDay.set(row.date,time);
  }
  const dates=[...byDay.keys()].sort();
  const intervals=[0,0,0,0,0],hours=[0,0,0,0,0,0];
  for(const [i,day] of dates.entries()){
    if(i){
      const diff=(Date.parse(day)-Date.parse(dates[i-1]))/DAY;
      intervals[diff===1?0:diff<=3?1:diff<=7?2:diff<=14?3:4]++;
    }
    const time=byDay.get(day);
    if(time)hours[Math.floor(Number(time.slice(0,2))/4)]++;
  }
  return {intervals,hours,total:dates.length,timed:hours.reduce((sum,n)=>sum+n,0)};
}
