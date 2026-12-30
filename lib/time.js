export const DAY = 86400000;
export const dayOf = (time = Date.now()) => new Date(Number(new Date(time)) + 8*3600000).toISOString().slice(0,10);
export const beijing = time => new Date(Number(new Date(time)) + 8*3600000).toISOString().slice(0,16).replace('T',' ');
export const stamp = time => beijing(time).slice(5).replace('-', '/');
export const clock = time => beijing(time).slice(11);
export const shortDay = day => Number(day.slice(5,7))+'月'+Number(day.slice(-2))+'日';
export const weekday = day => '日一二三四五六'[new Date(day).getUTCDay()];
export const weekOf = day => new Date(Date.parse(day)-((new Date(day).getUTCDay()+6)%7)*DAY).toISOString().slice(0,10);
export const periodOf = (day,period) => period==='weekly' ? weekOf(day) : period==='monthly' ? day.slice(0,7) : day;
export const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().startsWith(value);
