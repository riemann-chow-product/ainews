import { $, $$, get, put, page, t, reduced, icon } from '../lib/ui.js';
import { itemKey } from '../lib/news.js';

// Store ids and offsets, not the headlines or search terms. Ignore stale
// coordinates on an intentionally filtered or linked view.
export function readingProgress(list){
  if(!['featured','all','foryou','starred'].includes(page))return null;
  const key='resume-'+page;
  const savedViews=get(key,{});
  const entries=savedViews&&typeof savedViews==='object'?savedViews:{};
  const scope=()=>{
    const params=new URLSearchParams(location.search);
    params.delete('v');params.sort();
    return itemKey(params.toString());
  };
  let current,previous,topTime=0,notice;
  const cards=()=> $$('[data-row]',list).filter(el=>el.offsetHeight);
  function checkpoint(){
    if(!current||!topTime||location.hash)return;
    const el=scrollY>120?cards().find(el=>el.getBoundingClientRect().bottom>90):null;
    const saved={topTime,id:el?.dataset.row,offset:el?.getBoundingClientRect().top||0};
    entries[current]=saved;
    const history=Object.entries(entries).filter(([id])=>id!==current).slice(-7);
    put(key,Object.fromEntries([...history,[current,saved]]));
  }
  window.addEventListener('pagehide',checkpoint);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
  function jump(){
    previous=null;notice?.remove();
    window.scrollTo({top:0,behavior:reduced()?'instant':'smooth'});
  }
  function begin(rows,limit){
    notice?.remove();
    const initial=!current;
    current=scope();previous=initial?entries[current]:null;
    topTime=rows.reduce((max,row)=>Math.max(row.time,max),0);
    if(!previous||location.hash)return limit;
    const count=rows.filter(row=>row.time>previous.topTime).length;
    if(count&&page!=='starred'){
      notice=document.createElement('button');
      notice.className='new-arrivals btn';
      notice.innerHTML=icon('up',15)+t('上次访问后新增 '+count+' 条',count+' new since last visit');
      notice.onclick=jump;
      list.before(notice);
    }
    const index=rows.findIndex(row=>row.id===previous.id);
    if(index<0)return limit;
    const saved=previous;
    const align=()=>{
      if(previous!==saved||!Number.isFinite(saved.offset))return;
      const el=cards().find(card=>card.dataset.row===saved.id);
      if(el)window.scrollBy({top:el.getBoundingClientRect().top-saved.offset,behavior:'instant'});
    };
    requestAnimationFrame(()=>{
      align();
      const observer=new ResizeObserver(align);
      observer.observe(list);
      const controller=new AbortController();
      const stop=()=>{observer.disconnect();controller.abort();};
      for(const event of ['wheel','keydown','pointerdown','touchstart'])window.addEventListener(event,stop,{once:true,passive:true,signal:controller.signal});
      setTimeout(stop,1200);
    });
    return Math.max(limit,Math.ceil((index+1)/limit)*limit);
  }
  return {begin,checkpoint};
}
