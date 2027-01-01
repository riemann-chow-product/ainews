import { $, $$, e, t, english, title, url, file, page, icon, get, put, toast, mount, waitBox, empty, steps, reduced, closeButton, accountAction } from './lib/ui.js';
import { nav, homePages, navPage, repository } from './lib/routes.js';
import { share } from './lib/share.js';
import { wordmark } from './lib/wordmark.js';
import { monitorsPage } from './pages/monitors.js';
import { resetPage } from './pages/reset.js';
import { newsPage } from './pages/news.js';
import { statusPage } from './pages/status.js';
import { advisorPage } from './pages/advisor.js';
import { rankingPage } from './pages/ranking.js';
import { offersPage } from './pages/offers.js';
import { promptsPage } from './pages/prompts.js';
import { infoPage, preferences } from './pages/info.js';

import { startAlerts } from './pages/alerts.js';
import { quickSearch } from './pages/quick-search.js';
import { setupNavigation } from './pages/navigation.js';

const here=navPage(page);
const compact=[0,1,2,3,6,7,14], phone=[0,2,3,6,7,14];
function navLink(i,size=19,items=[]) {
  const [route,image,zh,en,shortZh,shortEn]=nav[i];
  const state=route===here || (route==='more'&&items.length&&!items.some(n=>nav[n][0]===here));
  return `<a data-route="${route}" href="${url(route)}" ${state?'aria-current="page"':''}><span>${icon(image,size)}</span><span class="nav-title">${e(items.length?t(shortZh||zh,shortEn||en):t(zh,en))}</span></a>`;
}
const list=(a,b)=>nav.slice(a,b).map((_,i)=>navLink(a+i)).join('');
const logo=`<img src="${file('mark.svg?v=2')}" width="33" height="33" alt="">${wordmark}`;
const themeButton=`<button data-switch-theme aria-label="${t('切换外观','Toggle theme')}"></button>`;
const barTitle=page.endsWith('-reset')?t('重置监控','Quota resets'):title(page);
const back={items:'all',stories:'hot',story:'hot',topic:'topics',prompt:'prompts',search:'all',more:'featured'}[page]||'more';

document.documentElement.lang=english?'en':'zh-CN';
document.title=title(page)+' · AINEWS';
document.body.innerHTML=`
  <a href="#main" class="skip">${t('跳到正文','Skip to content')}</a>
  <aside class="sidebar">
    <div class="brand-row"><a class="logo" href="${url('featured')}" aria-label="AINEWS">${logo}</a>
    <button class="rail-toggle" aria-controls="primary-nav">${icon('panel',18)}</button></div>
    <nav id="primary-nav" class="wide-links" aria-label="${t('主导航','Main navigation')}">
      <h2 class="nav-heading">${t('资讯','News')}<button data-edit-nav aria-label="${t('管理置顶','Manage pins')}" title="${t('管理置顶','Manage pins')}">${icon('pin',16)}</button></h2>${navLink(0)}${navLink(16)}${navLink(15)}${list(1,6)}
      <h2>${t('工具','Tools')}</h2>${navLink(6)}${navLink(18)}${navLink(7)}${navLink(17)}${navLink(19)}${list(8,11)}
    </nav>
    <nav class="rail-links" aria-label="${t('快捷导航','Shortcuts')}">${compact.map(i=>navLink(i,20,compact)).join('')}</nav>
    <div class="sidebar-footer">
      <nav class="secondary-links" aria-label="${t('更多导航','More navigation')}">
        <button data-jump aria-keyshortcuts="Control+K Meta+K" aria-label="${t('全站搜索','Quick search')}">${icon('search',18)}${t('全站搜索','Search')}<kbd>${/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl+'}K</kbd></button>
        ${navLink(13)}
        <button data-menu aria-label="${t('更多','More')}" aria-haspopup="dialog">${icon('more',19)}${t('更多','More')}</button>
      </nav>
      <div class="actions">
        ${navLink(14)}
        <a href="${repository}" title="GitHub" aria-label="GitHub" rel="noopener noreferrer" target="_blank">${icon('github',19)}</a>
        ${themeButton}
      </div>
    </div>
  </aside>
  <main id="main"><div class="wrap">
    <div class="topbar"><button data-back>${icon('left',25)}${t(back==='more'?'我的':'返回',back==='more'?'Me':'Back')}</button><strong>${e(barTitle)}</strong>${themeButton}</div>
    <div id="view">${waitBox()}</div>
  </div></main>
  <nav class="dock" aria-label="${t('底部导航','Navigation')}"><div>${phone.map(i=>navLink(i,23,phone)).join('')}</div></nav>
  <button id="to-top" aria-label="${t('回到顶部','Back to top')}" hidden>${icon('up',18)}</button>
  <dialog id="menu" aria-label="${t('更多','More')}">
    <div class="between"><strong>${t('更多','More')}</strong>${closeButton()}</div>
    ${preferences()}
    <nav aria-label="${t('更多链接','All links')}">${list(0,nav.length)}${navLinkForSources()}<a href="${url('privacy')}">${icon('user',17)}${title('privacy')}</a><a href="${url('terms')}">${icon('daily',17)}${title('terms')}</a></nav>
  </dialog>
  <dialog id="sharing" aria-label="${t('分享','Share')}"></dialog>
  <dialog id="modal" aria-labelledby="modal-title"></dialog>
  <div id="toast" role="status" hidden></div>`;

function navLinkForSources() {return `<a href="${url('sources')}">${icon('rss',17)}${title('sources')}</a>`;}
setupNavigation();
const dark=matchMedia('(prefers-color-scheme: dark)');
let mode='auto';
try {const m=localStorage.getItem('ainews-theme');if(['light','dark'].includes(m))mode=m;}catch {}
function appearance() {
  document.documentElement.dataset.theme=mode==='auto'?(dark.matches?'dark':'light'):mode;
  document.documentElement.dataset.font=get('font','normal');
  const isDark=document.documentElement.dataset.theme==='dark';
  const themeLabel=isDark?t('切换到浅色','Switch to light mode'):t('切换到深色','Switch to dark mode');
  $$('[data-switch-theme]').forEach(b=>{
    b.setAttribute('aria-label',themeLabel);b.title=themeLabel;
    b.innerHTML=icon(isDark?'sun':'moon',19);
  });
  $$('meta[name=theme-color]').forEach(meta=>meta.content=isDark?'#10141c':'#f6f8fc');
  $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $$('[data-font]').forEach(b=>b.value=get('font','normal'));
}
dark.addEventListener('change',appearance);appearance();
$$('.sidebar,.wide-links').forEach(el=>{
  let timer;
  el.addEventListener('scroll',()=>{
    el.classList.add('scrolling');clearTimeout(timer);
    timer=setTimeout(()=>el.classList.remove('scrolling'),650);
  },{passive:true});
});
const topButton=$('#to-top');
const updateTop=()=>{topButton.hidden=scrollY<480;};
window.addEventListener('scroll',updateTop,{passive:true});updateTop();
topButton.onclick=()=>window.scrollTo({top:0,behavior:reduced()?'instant':'smooth'});
$('[data-back]').onclick=()=>{
  if(back!=='more'&&document.referrer.startsWith(file(''))&&history.length>1)history.back();
  else location.href=url(back);
};

steps('[data-menu],[data-switch-theme],[data-close],[data-mode],[data-language],[data-share],[data-login]',b=>{
  const a=b.dataset;
  if('menu'in a)$('#menu').showModal();
  if('close'in a)b.closest('dialog')?.close();
  if('login'in a)accountAction();
  if('share'in a)share(a.share?{date:a.share}:{});
  if(a.mode||'switchTheme'in a){
    mode=a.mode||(document.documentElement.dataset.theme==='dark'?'light':'dark');try{localStorage.setItem('ainews-theme',mode);}catch{}
    appearance();
  }
  if(a.language&&put('language',a.language))location.reload();
});
document.addEventListener('change',ev=>{
  if(ev.target.matches('[data-home-page]')){
    const route=ev.target.value;
    if(homePages.includes(route)){
      put('home',route);$$('[data-home-page]').forEach(el=>el.value=route);
      toast(t('已更新默认首页','Home page updated'));
      if(page==='foryou')location.reload();
    }
  }
  if(ev.target.matches('[data-news-lang]')&&put(english?'translate-en':'translate-zh',ev.target.value==='auto'))location.reload();
  if(ev.target.matches('[data-font]')){put('font',ev.target.value);appearance();}
});
document.addEventListener('click',ev=>{
  if(ev.target.matches('dialog')){
    const r=ev.target.getBoundingClientRect();
    if(ev.clientX<r.left||ev.clientY<r.top||ev.clientX>r.right||ev.clientY>r.bottom)ev.target.close();
  }
});
window.addEventListener('sync-complete',()=>toast(t('已同步阅读记录','Reading data synced')));
window.addEventListener('storage-full',()=>toast(t('无法写入本机存储，请检查剩余空间。','Local storage unavailable.')));
steps('[data-jump]',quickSearch);
document.addEventListener('keydown',ev=>{
  if(!ev.isComposing&&!ev.altKey&&(ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='k'){
    ev.preventDefault();
    if($('#jump-query')?.closest('dialog[open]'))$('#modal').close();else quickSearch();
    return;
  }
  if(ev.key!=='/'||ev.ctrlKey||ev.altKey||ev.metaKey||ev.target.closest('input,textarea,select,dialog,[contenteditable]'))return;
  ev.preventDefault();
  const input=$('input[type=search]');
  if(input?.getClientRects().length){input.focus();input.select();}
  else location.href=url('search');
});
async function start() {
  const home=get('home');
  if($('meta[name="app-base"]').content==='./'&&homePages.includes(home)&&home!=='codex-reset'&&
      !location.hash&&[...new URLSearchParams(location.search).keys()].every(k=>k==='v')){
    location.replace(url(home));return;
  }
  const render=page==='monitors'?monitorsPage:page.endsWith('-reset')?resetPage:
    ['foryou','brief','featured','all','hot','daily','weekly','monthly','items','stories','story','topic','topics','starred','search','sources'].includes(page)?newsPage:
    page==='status'?statusPage:page==='advisor'?advisorPage:page==='leaderboard'?rankingPage:page==='free-tokens'?offersPage:
    ['prompt','prompts'].includes(page)?promptsPage:infoPage;
  startAlerts();
  try {await render();}
  catch(err) {
    console.error('Unable to open view',err);
    mount(`<h1>${title(page)}</h1>`+empty(t('内容加载失败，请检查网络后重试。','Unable to load. Please retry.'),
      `<button id="retry" class="primary">${t('重试','Retry')}</button>`));
    $('#retry').onclick=()=>location.reload();
  }
  appearance();
  if($('h1'))new IntersectionObserver(([el])=>$('.topbar').classList.toggle('scrolled',!el.isIntersecting),{rootMargin:'-48px 0px 0px'}).observe($('h1'));
  const tabs=$('.tabs'),active=tabs?.querySelector('[aria-current]');
  if(active&&active.offsetLeft+active.offsetWidth>tabs.offsetWidth+tabs.offsetLeft)tabs.scrollLeft=active.offsetLeft-tabs.offsetLeft-20;
  document.body.dataset.ready='true';
}
start();
