import { mergeUpdates, snapshot, categories } from './sync.js';
import { serviceURL } from './routes.js';

export function get(key,fallback=null) {
  try { return JSON.parse(localStorage.getItem('ainews:'+key))??fallback; } catch { return fallback; }
}
export function put(key,value) {
  try { localStorage.setItem('ainews:'+key,JSON.stringify(value)); return true; }
  catch { window.dispatchEvent(new Event('storage-full')); return false; }
}
export function drop(key) {try { localStorage.removeItem('ainews:'+key); } catch {}}
export const english=get('language')==='en';
export const t=(zh,en)=>english&&en?en:zh;
let updates=mergeUpdates(get('reading',[])).slice(0,4000);
const indexes=new Map();
export function selection(kind) {
  if(!indexes.has(kind)) indexes.set(kind,snapshot(updates,kind));
  return indexes.get(kind);
}
export const has=(kind,id)=>selection(kind).has(id);
export const historyRows=()=>updates.slice();
export function merge(rows) {
  updates=mergeUpdates(rows,updates,get('reading',[])).slice(0,4000);
  indexes.clear();put('reading',updates);
  window.dispatchEvent(new Event('reading-change'));
}
export function setMany(category,ids,value=1) {
  if(!categories.includes(category)) return;
  const now=Math.max(Date.now(),(updates[0]?.changed||0)+1);
  merge(ids.map(item=>({item,category,changed:now,value})));
}
export function toggle(kind,id) {
  const state=!has(kind,id);
  setMany(kind,[id],state?1:null);
  return state;
}
export function cacheBookmarks(rows) {
  const saved=get('articles',{});
  for(const row of rows)if(has('saved',row.id))saved[row.id]=row;
  put('articles',Object.fromEntries(Object.entries(saved).slice(-400)));
}
export function rememberArticle(row) {
  const saved=get('articles',{});
  if(has('saved',row.id))saved[row.id]=row;
  else delete saved[row.id];
  put('articles',Object.fromEntries(Object.entries(saved).slice(-400)));
}
export function clearDevice() {
  for(const key of ['reading','filters','articles','receipts','history','lastSync','preferences','library','rate','offer-rate','compare','unread-window','nav-pins','nav-compact','density','translate-zh','translate-en','home','resume-all','resume-featured','resume-starred','resume-foryou','reset-alerts','offer-alerts','price-alerts'])drop(key);
  updates=[];indexes.clear();window.dispatchEvent(new Event('reading-change'));
}
window.addEventListener('storage',ev=>{
  if(ev.key!=='ainews:reading')return;
  updates=mergeUpdates(get('reading',[])).slice(0,4000);indexes.clear();
  window.dispatchEvent(new Event('reading-change'));
});
let accountWindow;
export function syncAccount() {
  accountWindow=window.open(serviceURL+'/account','ainews_sync','popup,width=520,height=680');
  return !!accountWindow;
}
window.addEventListener('message',event=>{
  if(!accountWindow||event.origin!==serviceURL||event.source!==accountWindow)return;
  if(event.data?.type==='ainews.request') accountWindow.postMessage({type:'ainews.changes',updates},serviceURL);
  if(event.data?.type==='ainews.synced'&&Array.isArray(event.data.updates)) {
    merge(event.data.updates);put('lastSync',Date.now());
    window.dispatchEvent(new Event('sync-complete'));
  }
});
