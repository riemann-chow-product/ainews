import { $, $$, t, get, put, has, modal, e } from '../lib/ui.js';
import { DAY } from '../lib/time.js';

export function setupNavigation(){
  const rail=$('.sidebar'),toggle=$('.rail-toggle'),links=$$('.wide-links a');
  const sections=$$('.wide-links h2');
  const pins=get('nav-pins',[]);
  const selected=new Set(Array.isArray(pins)?pins:[]);
  const pinned=document.createElement('h2');
  pinned.textContent=t('置顶','Pinned');
  sections[0].before(pinned);
  for(const a of links)a.title=a.textContent;
  function arrange(){
    // Move existing anchor nodes, retaining a single current page and their tab order.
    const hosts=[pinned,...sections];
    const tails=[...hosts];
    for(const a of links){
      const slot=selected.has(a.dataset.route)?0:Number(a.dataset.group);
      tails[slot].after(a);
      tails[slot]=a;
    }
    pinned.hidden=tails[0]===pinned;
    sections[1].hidden=tails[2]===sections[1];
  }
  for(const a of links)a.dataset.group=a.compareDocumentPosition(sections[1])&4?'1':'2';
  arrange();
  // When the list still needs scrolling (short windows or pinned groups),
  // reveal the current tool without moving the main reading position.
  function revealCurrent(){
    const current=$('.wide-links [aria-current]');
    if(!current||!current.getClientRects().length)return;
    const nav=$('.wide-links');
    const host=nav.clientHeight<nav.scrollHeight?nav:rail;
    const bounds=host.getBoundingClientRect(),item=current.getBoundingClientRect();
    if(item.bottom>bounds.bottom)host.scrollTop+=item.bottom-bounds.bottom+3;
    else if(item.top<bounds.top)host.scrollTop-=bounds.top-item.top+3;
  }
  new ResizeObserver(revealCurrent).observe($('.wide-links'));
  function fold(small){
    rail.classList.toggle('folded',small);
    toggle.setAttribute('aria-expanded',String(!small));
    toggle.title=small?t('展开侧栏','Expand sidebar'):t('收起侧栏','Collapse sidebar');
    toggle.setAttribute('aria-label',toggle.title);
  }
  fold(get('nav-compact')===true);
  toggle.onclick=()=>{
    const small=!rail.classList.contains('folded');
    fold(small);put('nav-compact',small);
  };
  $('[data-edit-nav]').onclick=()=>{
    const box=modal(t('置顶常用入口','Pin shortcuts'),'<div class="pin-options">'+links.map(a=>
      '<label><input type="checkbox" value="'+a.dataset.route+'" '+(selected.has(a.dataset.route)?'checked':'')+'>'+e(a.title)+'</label>').join('')+'</div>');
    $('.pin-options',box).onchange=({target})=>{
      if(target.checked)selected.add(target.value);else selected.delete(target.value);
      put('nav-pins',[...selected]);arrange();revealCurrent();
    };
  };
  const badge=document.createElement('small');
  badge.className='unread-count';
  $('.wide-links [data-route="all"]').append(badge);
  function update(){
    const items=get('unread-window',[]);
    const count=Array.isArray(items)?items.filter(r=>r?.time>Date.now()-DAY&&!has('read',r.id)).length:0;
    badge.hidden=!count;
    badge.title=t('近 24 小时未读 ','Unread in 24 hours: ')+count;
    badge.setAttribute('aria-label',badge.title);
    badge.textContent=count>99?'99+':String(count);
  }
  window.addEventListener('feed-loaded',({detail})=>{
    put('unread-window',detail.filter(x=>x.time>Date.now()-DAY).map(({id,time})=>({id,time})));
    update();
  });
  window.addEventListener('reading-change',update);
  window.addEventListener('pageshow',update);
  update();
}
