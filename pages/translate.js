import { $, $$, t, english, get, put, icon, seed } from '../lib/ui.js';
import { itemKey } from '../lib/news.js';

// Only translate publisher text. Keep original records intact for attribution,
// exports, bookmark resolution and switching back without another fetch.
const pair=english?{sourceLanguage:'zh',targetLanguage:'en'}:{sourceLanguage:'en',targetLanguage:'zh'};
const preference='translate-'+pair.targetLanguage;
const selectors=[
  '.news-card h3 a','.news-card .summary','.hot-content h2 a','.reading-page h1',
  '.article-summary:not(.quiet)','.lead-story p','.item-line a','.issue-item h4 a',
  '.issue-item p','.issue-highlights a','.historical h3','.mini-hot strong',
  '.periods-list a > span','[data-localize]'
].join(',');
const isSource=text=>english?/[\u4e00-\u9fff]/.test(text):
  /[a-z]{2,}/i.test(text)&&!/[\u4e00-\u9fff]/.test(text);
async function availability(){
  try{return await globalThis.Translator?.availability(pair);}catch{return null;}
}
export async function offerTranslations(){
  const view=$('#view');
  const anchor=$('.reading-page .meta, .issue .meta, #view > .heading, .feed-tools, .reading-tools');
  if(!anchor||(!view.querySelector(selectors)&&!$('#feed-list,#personal-feed')))return;
  const [published,status]=await Promise.all([english?{}:seed('news-zh').catch(()=>({})),availability()]);
  const native=['available','downloadable','downloading'].includes(status)&&globalThis.Translator?.create;
  const local=new Map(),originals=new WeakMap(),failed=new Set();
  let active=get(preference,!english)===true,translator,working=false,version=0,loading=false,opening;
  const box=document.createElement('div');
  box.className='translate-controls';
  box.innerHTML='<button class="muted-link" data-translate>'+icon('translate',16)+'<span></span></button>'+
    '<button class="muted-link" data-pack>'+icon('download',15)+t('语言包','Language pack')+'</button>'+
    '<small class="meta sr-only" role="status"></small>';
  const button=$('[data-translate]',box),pack=$('[data-pack]',box),hint=$('small',box);
  const tools=$('.reading-tools');
  if(tools)tools.append(box);else anchor.after(box);
  const nodes=()=> $$(selectors,view).filter(el=>!el.childElementCount&&(originals.has(el)||isSource(el.textContent)));
  const lookup=src=>local.get(src)||published[itemKey(src)];
  function show(el,source,text){
    if(!el.isConnected||!text||el.textContent!==source)return;
    originals.set(el,source);el.textContent=text;
    el.dataset.translated=pair.targetLanguage;
  }
  function preferenceChanged(value){
    put(preference,value);
    $$('[data-news-lang]').forEach(el=>el.value=value?'auto':'source');
  }
  function original(){
    version++;active=false;opening?.abort();
    for(const el of nodes())if(originals.has(el)){
      el.textContent=originals.get(el);originals.delete(el);delete el.dataset.translated;
    }
    preferenceChanged(false);refresh();
  }
  async function fill(list){
    if(working||!translator)return;
    const generation=version;
    working=true;
    try{
      for(const el of list){
        if(!active||generation!==version)return;
        if(!el.isConnected||originals.has(el))continue;
        const source=el.textContent;
        if(failed.has(source)||!isSource(source))continue;
        try{
          const text=lookup(source)||await translator.translate(source);
          if(!text||text===source){failed.add(source);continue;}
          local.set(source,text);
          if(active&&generation===version)show(el,source,text);
        }catch{failed.add(source);}
      }
    }finally{
      working=false;
      if(active)refresh();
    }
  }
  function refresh(){
    const all=nodes(),pending=[];
    let any=false;
    for(const el of all){
      if(originals.has(el)){any=true;continue;}
      const source=el.textContent,value=lookup(source);
      if(value){any=true;if(active)show(el,source,value);}
      else if(!failed.has(source))pending.push(el);
    }
    const translating=active&&(any||!!translator);
    box.hidden=!all.length||(!any&&!native);
    button.disabled=false;
    button.setAttribute('aria-pressed',String(translating));
    $('span',button).textContent=loading&&!any?t('取消下载','Cancel download'):translating?t('查看原文','Show original'):t('翻译成中文','Translate to English');
    button.title=translating?t('译文仅供参考，未译内容保留原文','Translations may be incomplete. Check the original.'):
      t('优先使用站内译文或本机翻译','Use available translations or translate on device');
    pack.hidden=!native||!!translator||!pending.length||!any||!active;
    pack.title=t('下载本机语言包，翻译其余内容','Download the device language pack for remaining stories');
    pack.disabled=false;
    pack.innerHTML=loading?icon('close',15)+t('取消下载','Cancel download'):icon('download',15)+t('语言包','Language pack');
    if(active&&translator&&pending.length)void fill(pending);
  }
  async function enable(explicit){
    active=true;version++;
    if(explicit)preferenceChanged(true);
    if(native&&!translator&&!loading&&(explicit||status==='available')){
      loading=true;
      const controller=new AbortController();
      const {signal}=controller;
      opening=controller;
      let timer,timedOut=false;
      const extend=()=>{
        clearTimeout(timer);
        timer=setTimeout(()=>{timedOut=true;controller.abort();},75000);
      };
      try{
        refresh();
        extend();
        hint.classList.toggle('sr-only',!explicit);
        hint.textContent=t('准备翻译…','Preparing translation…');
        const cancelled=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
        const pending=Promise.resolve(Translator.create({...pair,signal,monitor(m){
          m.addEventListener('downloadprogress',ev=>{
            if(signal.aborted||opening!==controller)return;
            extend();
            hint.textContent=t('下载语言包 ','Language pack ')+Math.round(ev.loaded*100)+'%';
          });
        }}));
        // A browser may ignore cancellation until the download completes.
        // Release late handles and always give control back to the reader.
        pending.then(handle=>{if(signal.aborted)handle?.destroy?.();}).catch(()=>{});
        translator=await Promise.race([pending,cancelled]);
        hint.classList.add('sr-only');
      }catch{
        hint.textContent=timedOut?t('下载超时，请重试。','Download timed out. Retry.'):
          signal.aborted?t('已取消下载','Download cancelled'):
          t('语言包暂不可用，未译内容保留原文','Language pack unavailable. Untranslated text stays original.');
        hint.classList.toggle('sr-only',!explicit||!active);
      }finally{clearTimeout(timer);loading=false;opening=null;}
    }
    refresh();
  }
  const requestPack=()=>loading?opening?.abort():enable(true);
  button.onclick=()=>button.getAttribute('aria-pressed')==='true'?original():requestPack();
  pack.onclick=requestPack;
  const observer=new MutationObserver(records=>{
    if(records.some(r=>!box.contains(r.target)&&Array.from(r.addedNodes).some(n=>n.nodeType===1)))refresh();
  });
  observer.observe(view,{childList:true,subtree:true});
  refresh();
  if(active&&status==='available')void enable(false);
  window.addEventListener('pagehide',event=>{
    if(!event.persisted){version++;opening?.abort();observer.disconnect();translator?.destroy?.();}
  });
}
