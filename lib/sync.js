import { isDate } from './time.js';

// Timestamped per-item updates, including tombstones. Imported files are validated as untrusted data.
export const categories=['saved','read','prompts','claims','follows','models'];
const validKey = /^[\w.:-]{1,128}$/;

export function validUpdate(x, now=Date.now()) {
  return x && categories.includes(x.category) && typeof x.item==='string' && validKey.test(x.item) &&
    Number.isSafeInteger(x.changed) && x.changed>0 && x.changed<=now+300_000 &&
    (x.value===null || (x.category==='claims' ? typeof x.value==='string' && isDate(x.value) : x.value===1));
}

export function mergeUpdates(...groups) {
  const items=new Map();
  for(const group of groups) {
    if(!Array.isArray(group)) continue;
    for(const row of group) {
      if(!validUpdate(row)) continue;
      const {category,item,changed,value}=row;
      const key=category+'|'+item;
      const previous=items.get(key);
      if(!previous || previous.changed<changed || (previous.changed===changed && value===null)) {
        items.set(key,{category,item,changed,value});
      }
    }
  }
  return [...items.values()].sort((a,b)=>b.changed-a.changed);
}
export function snapshot(rows,category) {
  return new Map(rows.filter(row=>row.category===category && row.value!==null).map(row=>[row.item,row.value]));
}
