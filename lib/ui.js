import { icon } from '../icons.js';
import { english, t, get, put, drop, has, toggle, syncAccount, rememberArticle } from './state.js';
import { routes, serviceURL } from './routes.js';
import { cleanURL } from './news.js';

export { icon, t, english, get, put, drop, has, toggle, serviceURL };
export const $=(selector,root=document)=>root.querySelector(selector);
export const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
export const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const page=document.body.dataset.page;
export const params=new URLSearchParams(location.search);
export const base=new URL($('meta[name=app-base]').content,location.href);
export const file=path=>new URL(path,base).href;
export function url(route,values={}) {
  if(!Object.hasOwn(routes,route))throw Error('Unknown route '+route);
  const link=new URL(route+'/',base);
  for(const [key,value] of Object.entries(values))if(value!=null&&value!=='')link.searchParams.set(key,value);
  return link.href;
}
export function stateURL(values) {
  const u=new URL(location.href);
  for(const [key,value] of Object.entries(values)){
    if(value==null||value===''||value===false) u.searchParams.delete(key);
    else u.searchParams.set(key,String(value));
  }
  history.replaceState(null,'',u);
}
export const external=(link,label,size=13)=>cleanURL(link)?
  `<a class="out" target="_blank" rel="noopener noreferrer" href="${e(cleanURL(link))}">${e(label)}${size?icon('external',size):''}</a>`:e(label);
export const title=route=>t(...routes[route]);
export const shareButton=(label=t('分享','Share'))=>`<button class="share" aria-label="${e(label)}" data-share>${icon('share',17)}${e(label)}</button>`;
export const heading=(label,subtitle='',action=shareButton(),right='')=>`<header class="heading">
  <div class="between"><h1>${e(label)}</h1>${action}</div>
  ${subtitle||right?`<div class="intro"><p>${e(subtitle)}</p>${right?`<p>${e(right)}</p>`:''}</div>`:''}</header>`;
export const tabbar=(items,current,aria=t('切换视图','Views'))=>`<div class="tabs"><nav aria-label="${e(aria)}">${items.map(([id,label,href,image])=>`<a href="${e(href||url(id))}" data-tab="${e(id)}" ${id===current?'aria-current="page"':''}>${image?`<img src="${e(image)}" alt="" width="21" height="21">`:''}${e(label)}</a>`).join('')}</nav></div>`;
export const pill=(name,value,label,chosen=false)=>`<button class="pill" data-${name}="${e(value)}" aria-pressed="${!!chosen}">${e(label)}</button>`;
export const empty=(text,footer='')=>`<div class="nothing">${icon('list',22)}<p>${e(text)}</p>${footer}</div>`;
export const waitBox=()=>`<div class="wait-box" role="status"><img width="28" height="28" src="${file('mark.svg?v=2')}" alt="">${t('正在读取…','Loading…')}</div>`;
export const closeButton=()=>`<button data-close aria-label="${t('关闭','Close')}">${icon('close',18)}</button>`;
export const option=(value,label,chosen)=>`<option value="${e(value)}" ${chosen===value?'selected':''}>${e(label)}</option>`;
export const groupLabel=zh=>t(zh,({'公司':'Companies','产品':'Products','模型':'Models','技术与协议':'Technology','行业':'Industry','观点':'Ideas','论文':'Papers','教程':'Guides'})[zh]);
export function mount(content) {$('#view').innerHTML=content;}
export function modal(name,body,style='') {
  const d=$('#modal');
  d.className=style;
  d.innerHTML=`<header class="between"><strong id="modal-title">${e(name)}</strong>${closeButton()}</header>${body}`;
  d.showModal();d.scrollTop=0;
  return d;
}
let timer;
export function toast(message) {
  const box=$('#toast');
  if(!box)return;
  box.textContent=message;box.hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,2800);
}
export async function copy(text,button) {
  const prev=button?.textContent;
  try {
    await navigator.clipboard.writeText(text);
    if(button) {button.textContent=t('已复制','Copied');setTimeout(()=>{if(button.isConnected)button.textContent=prev;},1600);}
    else toast(t('已复制到剪贴板','Copied'));
  } catch {
    const area=document.createElement('textarea');
    area.className='copy-area';area.value=text;area.readOnly=true;
    const host=$('dialog[open]')||modal(t('复制文本','Copy text'),'');
    host.append(area);area.select();area.focus();
    try { if(document.execCommand('copy')){area.remove();toast(t('已复制','Copied'));} } catch {}
  }
}
export function download(name,data,type='text/plain;charset=utf-8') {
  const anchor=document.createElement('a');
  const link=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  anchor.href=link;anchor.download=name;document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(link),60000);
}
export async function json(link,timeout=9500) {
  const response=await fetch(link,{signal:AbortSignal.timeout(timeout),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('HTTP '+response.status);
  return response.json();
}
export async function seed(name) {return json(file('data/'+name+'.json'),15000);}
export const api=(path,timeout)=>json(serviceURL+path,timeout);
export function saveAction(row,button) {
  const saved=toggle('saved',row.id);
  rememberArticle(row);
  if(button){
    button.setAttribute('aria-pressed',String(saved));
    button.classList.toggle('saved-now',saved);
  }
  toast(saved?t('已收藏','Saved'):t('已取消收藏','Removed'));
}
export function accountAction() {
  if(!syncAccount()) modal(t('登录与同步','Sign in & sync'),`<p>${t('请允许本站打开登录窗口，然后重试。','Allow pop-ups for this site and retry.')}</p>`);
}
export function steps(selector,fn,root=document) {
  root.addEventListener('click',ev=>{
    const target=ev.target.closest(selector);
    if(target)fn(target,ev);
  });
}
export function setTitle(text) {
  document.title=text+' · AINEWS';
  $('.topbar strong').textContent=text;
}
export const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
