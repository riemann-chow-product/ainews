import { $, $$, e, t, english, url, icon, has, external, groupLabel, steps, saveAction, page, get, seed, api } from '../lib/ui.js';
import { contextFor } from '../lib/context.js';
import { sourcesById, topicsById } from '../lib/catalog.js';
import { setMany, selection, cacheBookmarks } from '../lib/state.js';
import { isOfficial, cleanURL } from '../lib/news.js';
import { dayOf, shortDay, weekday, stamp, clock, DAY } from '../lib/time.js';
import { share } from '../lib/share.js';

export const publisher=row=>sourcesById[row.source]?.name||row.source;
export const topicName=key=>topicsById[key]?.name||key;
export const itemURL=item=>url('items',{id:item.id});
export const storyURL=story=>url('story',{id:story.id});
export const dateText=d=>english?new Date(d).toLocaleDateString('en',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'}):
  (d===dayOf()?'今天 ':d===dayOf(Date.now()-DAY)?'昨天 ':'')+(d.slice(0,4)!==dayOf().slice(0,4)?d.slice(0,4)+'年':'')+shortDay(d)+' · 周'+weekday(d);
export const segment=(text,limit)=>text?.length>limit?text.slice(0,limit-1)+'…':text;
export const tagLinks=row=>row.tags.slice(0,5).map(key=>`<a class="tag" href="${url('topic',{id:key})}"># ${e(topicName(key))}</a>`).join('');
export function searchBox(label,value='',id='query') {
  return `<label class="search-box">${icon('search',17)}<input type="search" autocomplete="off" maxlength="140" id="${id}" value="${e(value)}" aria-label="${e(label)}" placeholder="${e(label)}"><kbd>/</kbd></label>`;
}
export function avatar(row) {
  const id=row.source;
  const hue=Array.from(id).reduce((sum,k)=>sum+k.charCodeAt(0)*7,0)%360;
  return `<span class="monogram" aria-hidden="true" style="--hue:${hue}">${e(publisher(row)[0].toUpperCase())}</span>`;
}
export function attribution(row,short=false) {
  return `<span class="attribution">${avatar(row)}<a href="${url('all',{source:row.source})}">${e(publisher(row))}</a>${isOfficial(row)?`<span class="verified" title="${t('一手','Primary')}">${icon('check',11)}</span>`:''}<span>·</span><time datetime="${new Date(row.time).toISOString()}">${short?clock(row.time):stamp(row.time)}</time></span>`;
}
export const rowActions=row=>`<span class="row-actions">
  <button data-bookmark="${e(row.id)}" aria-pressed="${has('saved',row.id)}" aria-label="${t('收藏','Save')}" title="${t('收藏','Save')}">${icon('bookmark',18)}</button>
  <button data-share-item="${e(row.id)}" aria-label="${t('分享动态','Share item')}">${icon('share',17)}</button></span>`;
export const score=row=>`<span class="score ${row.score>=68?'high':''}" title="${t('推荐分','Relevance')}">${row.score}</span>`;
function otherCoverage(rows){
  if(!rows.length)return '';
  const count=t('另有 '+rows.length+' 条报道',rows.length+' more report'+(rows.length>1?'s':''));
  return `<details class="coverage-links"><summary>${icon('right',14)}${count}</summary>
    ${rows.map(row=>`<div>
      <span class="meta">${e(publisher(row))} · ${stamp(row.time)}</span>
      <a data-localize href="${itemURL(row)}" data-open="${e(row.id)}">${e(row.title)}</a>
      ${row.summary?`<p data-localize>${e(row.summary)}</p>`:''}
    </div>`).join('')}</details>`;
}
export function itemCard(row,style='',coverage=[],reason='') {
  return `<article data-row="${e(row.id)}" class="news-card ${style} ${has('read',row.id)?'viewed':''}">
    <div class="between">${attribution(row,style!=='timeline')}<span class="row-attributes">${score(row)}${rowActions(row)}</span></div>
    <h3>${style==='lead'?`<span class="lead-label" title="${t('当日推荐分最高，至少 80 分','Daily top score of 80 or more')}">${t('重点','Top pick')}</span>`:''}<a href="${itemURL(row)}" data-open="${e(row.id)}">${e(row.title)}</a></h3>
    ${row.summary?`<p class="summary">${e(row.summary)}</p>`:''}
    <div class="row-foot"><span class="row-tags">${reason?`<small class="why-recommended">${e(reason)}</small>`:''}<span>${e(groupLabel(row.category))}</span>${tagLinks(row)}</span>
      <span class="source-action" data-open="${e(row.id)}">${external(row.url,t('原文','Source'))}</span>
    </div>
    ${otherCoverage(coverage)}
  </article>`;
}
export const itemLine=row=>`<div class="item-line"><time>${stamp(row.time)}</time>
  <a href="${itemURL(row)}" data-open="${e(row.id)}">${e(row.title)}</a>${rowActions(row)}</div>`;
export const feedState=data=>`<footer class="foot source-state"><span><i style="color:var(${data.fallback?'--amber':'--ok'})"></i>${data.fallback?t('本地存档','Archive'):t('最近更新','Last update')} ${stamp(data.checkedAt)} · GMT+8</span>
  <span><a href="${url('sources')}">${t('来源状态','Source status')}</a> · <button data-refresh-news>${t('刷新','Refresh')}</button></span></footer>`;

function archived() {
  return Object.values(get('articles',{})).filter(row=>row?.id&&typeof row.title==='string'&&
    typeof row.source==='string'&&Object.hasOwn(sourcesById,row.source)&&Array.isArray(row.tags)&&Number.isFinite(row.time)&&Math.abs(row.time)<1e14&&
    typeof row.day==='string'&&cleanURL(row.url)&&Number.isFinite(row.score));
}
export function withSaved(rows) {
  const seen=new Set(rows.map(item=>item.id));
  return [...rows,...archived().filter(r=>!seen.has(r.id)&&has('saved',r.id))];
}
export async function loadArchive(data,ids) {
  const recent=withSaved(data.items);
  const known=new Set(recent.map(r=>r.id));
  const missing=ids.filter(id=>/^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(id)&&!known.has(id));
  if(!missing.length)return;
  const found=[];
  for(let i=0;i<missing.length;i+=80) {
    try {
      const groups=missing.slice(i,i+80);
      const res=await api('/api/v1/items?ids='+groups.join(','),7000);
      for(const r of res.items)if(groups.includes(r.id)&&cleanURL(r.url))found.push(r);
    } catch {break;}
  }
  if(!found.length)return;
  data.items=[...data.items,...found];
  cacheBookmarks(found);
}
export async function restoreSaved(data) {
  await loadArchive(data,[...selection('saved').keys()]);
}
export function listenArticles(rows) {
  const index=new Map(rows.map(row=>[row.id,row]));
  steps('[data-bookmark],[data-share-item],[data-open]',b=>{
    const a=b.dataset;
    const row=index.get(a.bookmark||a.shareItem||a.open);
    if(!row)return;
    if(a.bookmark)saveAction(row,b);
    if(a.shareItem)share({title:row.title,text:[publisher(row)+' · '+stamp(row.time),row.summary||''].join('\n'),url:itemURL(row)});
    if(a.open&&!has('read',row.id))setMany('read',[row.id]);
  });
  steps('[data-refresh-news]',()=>{
    try {sessionStorage.removeItem('ainews-feed');}catch{}
    location.reload();
  });
  function update() {
    $$('[data-bookmark]').forEach(b=>b.setAttribute('aria-pressed',String(has('saved',b.dataset.bookmark))));
    $$('[data-row]').forEach(el=>el.classList.toggle('viewed',has('read',el.dataset.row)));
  }
  window.addEventListener('reading-change',update);
  window.addEventListener('pageshow',update);
}
export async function getFeed() {
  const cached=seed('news').catch(()=>null);
  let previous;
  try {previous=JSON.parse(sessionStorage.getItem('ainews-feed'));}catch{}
  if(previous?.data?.items?.length&&Date.now()-previous.at<120000)return previous.data;
  try {
    const data=await api('/api/feed',8500);
    if(!data.items?.length)throw Error('Empty feed');
    try {sessionStorage.setItem('ainews-feed',JSON.stringify({at:Date.now(),data}));}catch{}
    return data;
  } catch {
    const fallback=previous?.data?.items?.length?previous.data:await cached;
    if(!fallback)throw Error('No feed');
    return {...fallback,fallback:true};
  }
}
export function markdown(rows) {
  return rows.map(row=>`- [${row.title.replace(/[[\]]/g,' ')}](${row.url}) · ${publisher(row)} · ${stamp(row.time)}${row.summary?'\n  '+row.summary:''}`).join('\n');
}

export function readingContext(row,compact=false){
  const {what,why,who}=contextFor(row,english);
  const details=`<dl class="insight">
    ${compact?'':`<dt>${t('发生了什么','What happened')}</dt>
      <dd><p class="article-summary">${e(row.summary||what)}</p></dd>`}
    <dt>${t('为什么重要','Why it matters')}</dt><dd>${e(why)}</dd>
    <dt>${t('影响谁','Who is affected')}</dt><dd>${e(who)}</dd></dl>
    <small class="insight-note">${t('根据标题与栏目匹配阅读提示，事实以来源为准。','Reading prompts matched by headline and category. Check the source for facts.')}</small>`;
  return compact?`<details class="brief-context"><summary>${icon('right',14)}${t('一句话解读','Quick context')}</summary>${details}</details>`:
    `<section class="insight-panel paper"><h2>${t('一句话解读','Quick context')}</h2>${details}</section>`;
}
