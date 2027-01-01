import { $, $$, e, t, file, page, params, stateURL, url, title, icon, groupLabel, steps, get, put, drop, modal, toast, mount, empty, heading, shareButton, option, has, download, tabbar } from '../lib/ui.js';
import { readingProgress } from './progress.js';
import { swipe } from '../lib/swipe.js';
import { shareData } from '../lib/share.js';
import { filterNews, stories, groupCoverage } from '../lib/news.js';
import { sources, channels, topics, topicsById } from '../lib/catalog.js';
import { selection, setMany } from '../lib/state.js';
import { searchBox, storyURL, itemCard, dateText, feedState, withSaved, markdown } from './articles.js';
import { isDate } from '../lib/time.js';

const featured=page==='featured',saved=page==='starred',searching=page==='search';
const groups=[['',t('全部','All')],['first',t('一手','Primary')],...channels.map(c=>[c,groupLabel(c)])];
const displayFilters=['source','min','since','until','date','tags','unread','following','sort'];
function readFilters() {
  const saved=safeFilters(get('filters')||{});
  const opts=Object.fromEntries(params);
  const values=safeFilters({...(!searching&&!params.size?saved:{}),...opts});
  return {...values,q:(params.get('q')||'').slice(0,140),channel:groups.some(([v])=>v===opts.channel)?opts.channel:''};
}
function safeFilters(input) {
  const out={};
  for(const key of displayFilters) {
    const val=input[key];
    if(!val)continue;
    if(['date','since','until'].includes(key)&&isDate(val))out[key]=val;
    if(key==='min'&&Number(val)>=1&&Number(val)<=99)out[key]=String(Number(val));
    if(['unread','following'].includes(key)&&val==='1')out[key]='1';
    if(key==='sort'&&val==='score')out[key]=val;
    if(key==='source'&&sources.some(s=>s.id===val))out[key]=val;
    if(key==='tags'&&typeof val==='string')out[key]=val.split(',').filter(k=>Object.hasOwn(topicsById,k)).slice(0,30).join(',');
  }
  return out;
}
function miniHot(data) {
  const list=stories(data.items).slice(0,5);
  if(!list.length)return '';
  return `<section class="mini-hot paper"><header class="between"><h2>${icon('fire',18)}${t('当前热点','Trending now')}</h2><a href="${url('hot')}">${t('完整榜单','All stories')}${icon('right',14)}</a></header>
    <ol id="hot-preview">${list.map((s,i)=>`<li><a href="${storyURL(s)}">
      <b>${String(i+1).padStart(2,'0')}</b><strong>${e(s.main.title)}</strong>
      <span class="hot-meta">${s.providers} ${t('个来源','sources')} · ${t('热度 ','Heat ')}${s.heat}</span>
    </a></li>`).join('')}</ol>
    ${list.length>2?`<button class="peek-hot" aria-controls="hot-preview" aria-expanded="false">${icon('down',16)}<span>${t('展开热点','More stories')}</span></button>`:''}</section>`;
}

export function feed(data) {
  let filters=readFilters(),limit=28,results=[],recent=get('history',[]);
  if(!Array.isArray(recent))recent=[];
  const pool=saved?withSaved(data.items):data.items;
  const hint=searching?t('搜索标题、摘要、来源或主题','Search titles, summaries, sources or topics'):t('搜索','Search');
  const searchLabel=t('搜索','Search'),filterLabel=t('筛选','Filter');
  if(['all','featured'].includes(page)) {
    document.body.classList.add('feed-home');
    $('.topbar').innerHTML=`<a class="mobile-brand" href="${url('featured')}" aria-label="AINEWS"><img width="29" height="29" src="${file('mark.svg?v=2')}" alt=""></a>
    ${tabbar([['featured',t('精选','Featured')],['all',t('全部','All')]],page)}
    <span class="mobile-actions">${shareButton()}<button data-filter aria-label="${filterLabel}">${icon('filter',20)}</button><a href="${url('search')}" aria-label="${searchLabel}">${icon('search',20)}</a></span><strong hidden></strong>`;
  }
  mount(`${heading(title(page),saved?t('收藏的文章会保留在本机，也可以登录后同步。','Bookmarks are stored locally and can be synced.'):
      '',saved?`<button class="btn" data-login>${icon('user',15)}${t('登录同步','Sync')}</button>`:shareButton())}
    <div class="feed-tools">
      <div id="channels"></div>
      <form id="query-form">${searchBox(hint,filters.q)}
        <button class="round" data-filter type="button" title="${filterLabel}" aria-label="${filterLabel}">${icon('filter',17)}</button>
      </form>
    </div>
    <div id="search-history"></div>
    <div class="feed-layout">
      <aside id="hotbox">${featured?miniHot(data):''}</aside>
      <div class="feed-column">
        <div class="reading-tools">${featured?`<a class="brief-link" href="${url('brief')}">${icon('book',16)}${title('brief')}</a>`:''}<div id="result-actions"></div><button class="muted-link density" data-density aria-controls="feed-list"></button></div>
        <div id="feed-list"></div>${feedState(data)}
      </div>
    </div>`);
  const list=$('#feed-list');
  const density=$('[data-density]');
  function setCompact(compact){
    list.classList.toggle('compact',compact);
    density.setAttribute('aria-pressed',String(compact));
    const label=compact?t('切换到舒适模式','Comfortable view'):t('切换到紧凑模式','Compact view');
    density.title=label;
    density.setAttribute('aria-label',label);
    density.innerHTML=icon(compact?'daily':'list',16)+'<span>'+(compact?t('舒适','Expand'):t('紧凑','Compact'))+'</span>';
  }
  setCompact(get('density')==='compact');
  density.onclick=()=>{
    const compact=!list.classList.contains('compact');
    setCompact(compact);put('density',compact?'compact':'comfortable');
  };
  const progress=readingProgress(list);
  const collapsed=new Set();
  const bookmarkOrder=()=>new Map([...selection('saved').keys()].map((token,i)=>[token,i]));
  function refreshHistory() {
    $('#search-history').innerHTML=searching&&recent.length&&!filters.q?
      `<div class="history-strip"><span>${t('最近搜索','Recent')}</span>${recent.map(term=>`<button data-recent="${e(term)}">${e(term)}</button>`).join('')}<button data-clear-recent>${t('清除','Clear')}</button></div>`:'';
  }
  function remember(){
    const term=filters.q?.trim();
    if(!term||!searching)return;
    recent=[term,...recent.filter(q=>q!==term)].slice(0,8);put('history',recent);
  }
  function apply(restart=true) {
    if(restart)limit=28;
    const chan=filters.channel;
    const choices=filters.tags?.split(',').filter(Boolean)||[];
    const follows=[...selection('follows').keys()];
    results=filterNews(pool,{...filters,pick:featured,first:chan==='first',category:channels.includes(chan)?chan:'',tags:choices});
    if(filters.unread)results=results.filter(row=>!has('read',row.id));
    if(filters.following)results=results.filter(row=>row.tags.some(k=>follows.includes(k)));
    if(saved) {
      const order=bookmarkOrder();
      results=results.filter(row=>order.has(row.id)).sort((a,b)=>order.get(a.id)-order.get(b.id));
    }
    if(filters.sort==='score')results.sort((a,b)=>b.score-a.score);
    const active=displayFilters.some(k=>filters[k])||!!chan;
    const filtered=active||chan||filters.q;
    const coverage=new Map();
    if(!saved&&!searching&&!filtered){
      results=groupCoverage(results).map(([lead,...others])=>{
        if(others.length)coverage.set(lead.id,others);
        return lead;
      });
    }
    if(restart&&progress)limit=progress.begin(results,limit);
    $('#hotbox').hidden=!featured||!!filtered||!$('.mini-hot');
    $('#channels').innerHTML=tabbar(groups.map(([id,label])=>[id,label,url(page,{...filters,channel:id})]),chan,t('栏目','Categories'));
    const nav=$('#channels .tabs'),picked=$('[aria-current]',nav);
    if(picked&&picked.offsetLeft+picked.offsetWidth>nav.offsetLeft+nav.clientWidth)nav.scrollLeft=picked.offsetLeft-nav.offsetLeft-20;
    $$('[data-filter]').forEach(b=>b.classList.toggle('active',active));
    refreshHistory();
    const readText=t('只看未读','Unread');
    $('#result-actions').innerHTML=`<div class="between subbar">
      <div class="flex meta"><span aria-live="polite">${results.length} ${t('条','items')}</span>
      ${filtered?`<button class="accent" data-clear>${t('清除筛选','Clear filters')} ${icon('close',12)}</button>`:''}
      ${saved&&selection('saved').size>results.length&&!filtered?`<span>${t('部分旧内容已归档','Some items are archived')}</span>`:''}</div>
      <div class="flex">
        ${saved?`<button data-export ${results.length?'':'disabled'}>${icon('download',13)}${t('导出','Export')}</button>`:''}
        <button data-unread aria-pressed="${!!filters.unread}">${filters.unread?icon('check',13):''}${readText}</button>
        <button data-mark ${!results.length?'disabled':''}>${icon('check',14)}${t('标为已读','Mark read')}</button>
      </div></div>`;
    if(!results.length) {
      list.innerHTML=empty(saved&&!filtered?t('还没有收藏，点击动态旁的书签即可保存。','Tap a bookmark icon to save a story.'):
        t('没有匹配的动态','No matching news'),filtered?`<button class="btn" data-clear>${t('清除筛选','Reset filters')}</button>`:`<a class="btn" href="${url('featured')}">${t('去看精选','Read featured news')}</a>`);
      return;
    }
    const shown=results.slice(0,limit);
    const byDate=!saved&&filters.sort!=='score';
    const days=byDate?[...new Set(shown.map(i=>i.day))]:[''];
    const grouping=byDate?Object.groupBy(results,item=>item.day):{'':results};
    const visible=byDate?Object.groupBy(shown,item=>item.day):{'':shown};
    // Highlight one eligible lead per date without changing the order of the feed.
    const leads=new Set();
    if(!saved&&byDate&&!filtered)for(const group of Object.values(grouping)){
      const best=group.reduce((top,row)=>row.score>top.score?row:top);
      if(best.score>=80&&group.length>1)leads.add(best.id);
    }
    list.innerHTML=days.map(day=>`<section class="day-block">
      ${day?`<button class="date-head" data-fold="${day}" aria-expanded="${!collapsed.has(day)}"><strong>${dateText(day)}</strong>
        <span>${grouping[day].length} ${t('条','items')}</span>${icon('down',15)}</button>`:''}
      <div class="feed-group ${featured?'featured':'dense'}" ${collapsed.has(day)?'hidden':''}>${visible[day].map(row=>itemCard(row,leads.has(row.id)?'lead':'',coverage.get(row.id))).join('')}</div></section>`).join('')+
      (results.length>limit?`<button data-more class="btn wide">${t('加载更多','Load more')} ${icon('down',14)}</button>`:'');
  }
  function writeURL() {
    stateURL(Object.fromEntries([...displayFilters,'q','channel'].map(k=>[k,filters[k]])));
  }
  function update() {progress?.checkpoint();writeURL();apply();}
  function drawer() {
    const group=filters.tags?.split(',')||[];
    const dlg=modal(filterLabel,`<form id="filter-form" class="form">
      <label>${t('栏目','Category')}<select name="channel">${groups.map(([v,label])=>option(v,label,filters.channel)).join('')}</select></label>
      <div class="fields"><label>${t('消息来源','Publisher')}<select name="source">${option('',t('全部','All'),filters.source)}${sources.map(s=>option(s.id,s.name,filters.source)).join('')}</select></label>
      <label>${t('最低推荐分','Minimum score')}<input type="number" min="0" max="99" name="min" value="${e(filters.min)}" placeholder="0"></label></div>
      <div class="fields"><label>${t('开始日期','From')}<input type="date" name="since" value="${e(filters.date||filters.since)}"></label>
      <label>${t('结束日期','To')}<input type="date" name="until" value="${e(filters.date||filters.until)}"></label></div>
      <label>${t('排序','Sort')}<select name="sort">${option('',t('最新发布','Most recent'),filters.sort)}${option('score',t('推荐分优先','Highest score'),filters.sort)}</select></label>
      <details class="filter-topics" ${group.length?'open':''}><summary>${icon('right',13)}${t('主题方向','Topics')} · ${t('可多选','Choose any')}</summary>
        <div>${topics.map(k=>`<label class="chip-check"><input type="checkbox" name="tag" value="${k.id}" ${group.includes(k.id)?'checked':''}><span>${e(k.name)}</span></label>`).join('')}</div></details>
      <label class="check"><input type="checkbox" name="unread" value="1" ${filters.unread?'checked':''}>${t('只看未读','Unread only')}</label>
      <label class="check"><input type="checkbox" name="following" value="1" ${filters.following?'checked':''}>${t('只看已关注主题','Only followed topics')} (${selection('follows').size})</label>
      <label class="check"><input type="checkbox" name="remember" ${get('filters')?'checked':''}>${t('下次沿用这些筛选','Remember these filters')}</label>
      <div class="between"><button type="button" class="btn" data-clear>${t('清除','Reset')}</button><button class="primary">${t('应用筛选','Apply filters')}</button></div>
    </form>`,'filter-dialog');
    $('#filter-form',dlg).onsubmit=ev=>{
      ev.preventDefault();const form=new FormData(ev.target);
      const values=safeFilters({...Object.fromEntries(form),tags:form.getAll('tag').join(',')});
      if(values.since&&values.until&&values.since>values.until){ev.target.elements.until.setCustomValidity(t('结束日期早于开始日期','End date is too early'));ev.target.reportValidity();return;}
      if(form.has('remember'))put('filters',values);else drop('filters');
      filters={...values,q:filters.q,channel:form.get('channel')||''};
      dlg.close();update();
    };
    $('#filter-form',dlg).oninput=ev=>ev.currentTarget.elements.until.setCustomValidity('');
  }
  let typing;
  $('#query').oninput=ev=>{
    filters.q=ev.target.value;clearTimeout(typing);typing=setTimeout(update,120);
  };
  $('#query-form').onsubmit=ev=>{ev.preventDefault();clearTimeout(typing);remember();update();$('#query').blur();};
  $('#query').onchange=remember;
  if(searching&&!filters.q)$('#query').focus();
  steps('[data-filter]',drawer);
  swipe(list,step=>{
    const next=groups[groups.findIndex(([id])=>id===filters.channel)+step];
    if(!next)return;
    filters.channel=next[0];update();
    $('#channels').scrollIntoView({block:'start'});
  });
  steps('.peek-hot',b=>{
    const expanded=b.getAttribute('aria-expanded')==='true';
    b.setAttribute('aria-expanded',String(!expanded));
    $('span',b).textContent=expanded?t('展开热点','More stories'):t('收起热点','Less');
  });
  steps('#channels [data-tab]',(b,ev)=>{if(ev.ctrlKey||ev.metaKey||ev.shiftKey)return;ev.preventDefault();filters.channel=b.dataset.tab;update();});
  steps('[data-clear]',()=>{
    filters={channel:'',q:''};$('#query').value='';drop('filters');$('#modal').close();update();
  });
  steps('[data-fold]',b=>{
    const id=b.dataset.fold;
    if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);
    b.nextElementSibling.hidden=collapsed.has(id);b.setAttribute('aria-expanded',String(!collapsed.has(id)));
  });
  steps('[data-recent]',b=>{filters.q=b.dataset.recent;$('#query').value=filters.q;update();});
  steps('[data-clear-recent]',()=>{recent=[];drop('history');refreshHistory();});
  steps('[data-unread]',()=>{filters.unread=filters.unread?'':'1';update();});
  steps('[data-more]',()=>{limit+=28;apply(false);});
  steps('[data-mark]',()=>{
    const rows=results.slice(0,limit).filter(row=>!collapsed.has(row.day));
    setMany('read',rows.map(r=>r.id));toast(t('已标记当前显示的 '+rows.length+' 条动态','Marked '+rows.length+' visible items as read'));
  });
  steps('[data-export]',()=>download('ainews-saved.md','# AINEWS\n\n'+markdown(results)));
  window.addEventListener('reading-change',()=>{if(saved||filters.unread||filters.following)queueMicrotask(()=>apply(false));});
  window.addEventListener('pageshow',ev=>{if(ev.persisted)apply(false);});
  shareData(()=>({title:title(page)+(filters.q?' · '+filters.q:''),text:results.slice(0,5).map((r,i)=>(i+1)+'. '+r.title).join('\n')}));
  apply();
}
