import { $, t, e, get, put, page, title, url, heading, steps, mount, toggle, has, icon, empty } from '../lib/ui.js';
import { selection } from '../lib/state.js';
import { topics, topicsById } from '../lib/catalog.js';
import { readingProgress } from './progress.js';
import { personalFeed } from '../lib/personal.js';
import { itemCard, feedState } from './articles.js';

export function personalPage(data){
  const topicsURL=url('topics');
  const suggestions=topics.map(k=>({...k,count:data.items.filter(r=>r.tags.includes(k.id)).length}))
    .filter(k=>k.count).sort((a,b)=>b.count-a.count).slice(0,12);
  let limit=24;
  mount(heading(title(page),t('根据关注主题、发布时间和推荐分排序，优先显示未读内容。','Based on followed topics, recency and relevance. Unread stories first.'),
    '<button class="btn" data-home></button>')+`
    <section class="paper taste-settings">
      <div class="between"><h2></h2><a class="muted-link" href="${topicsURL}">${t('管理全部主题','All topics')}</a></div>
      <div class="pills"></div>
    </section>
    <section class="feed-column" id="personal-feed"></section>${feedState(data)}`);
  const home=$('[data-home]');
  function showHome(){
    const chosen=get('home')===page;
    home.setAttribute('aria-pressed',String(chosen));
    home.innerHTML=chosen?icon('check',16)+t('已设为首页','Default page'):t('设为首页','Set as home');
  }
  home.onclick=()=>{
    put('home',get('home')===page?'codex-reset':page);showHome();
    document.querySelectorAll('[data-home-page]').forEach(s=>s.value=get('home'));
  };
  showHome();
  const progress=readingProgress($('#personal-feed'));
  function draw(){
    const followed=[...selection('follows').keys()].filter(k=>Object.hasOwn(topicsById,k));
    const choices=new Set([...followed,...suggestions.map(k=>k.id)]);
    $('.taste-settings h2').textContent=followed.length?t('已关注 ','Following ')+followed.length:t('先选几个感兴趣的主题','Choose a few interests');
    $('.taste-settings .pills').innerHTML=[...choices].map(id=>
      `<button class="pill" data-interest="${e(id)}" aria-pressed="${has('follows',id)}">${icon(has('follows',id)?'check':'plus',14)}${e(topicsById[id].name)}</button>`).join('');
    const results=personalFeed(data.items,followed,selection('read'));
    const list=$('#personal-feed');
    limit=progress.begin(results.map(r=>r.item),limit);
    if(!results.length){
      list.innerHTML=empty(followed.length?t('已关注的主题暂无更新','No matches for these topics yet'):t('选中主题后，这里会出现相关资讯。','Stories appear here as you select topics.'),
        `<a href="${url('featured')}" class="btn">${title('featured')}</a>`);
      return;
    }
    list.innerHTML='<div class="feed-group featured">'+results.slice(0,limit).map(({item,reason,others})=>
      itemCard(item,'',others,t('因为你关注了 ','Following ')+reason.map(id=>topicsById[id].name).join(' · '))).join('')+'</div>'+
      (results.length>limit?`<button class="btn wide" data-personal-more>${t('加载更多','Show more')}</button>`:'');
  }
  steps('[data-interest]',button=>{
    const id=button.dataset.interest;
    toggle('follows',id);limit=24;draw();
    [...document.querySelectorAll('[data-interest]')].find(b=>b.dataset.interest===id)?.focus({preventScroll:true});
  });
  steps('[data-personal-more]',()=>{limit+=24;draw();});
  window.addEventListener('pageshow',ev=>{if(ev.persisted)draw();});
  window.addEventListener('sync-complete',draw);
  draw();
}
