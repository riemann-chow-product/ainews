import { $, $$, t, english, toast, icon } from '../lib/ui.js';

// Use a browser-supplied language pack only after the reader explicitly requests it.
// Do not send any article, query, draft or account data to a translation service.
const languages = english ? {sourceLanguage:'zh',targetLanguage:'en'} : {sourceLanguage:'en',targetLanguage:'zh'};
const selectors = [
  '.news-card h3 a', '.news-card .summary', '.hot-content h2 a', '.reading-page h1',
  '.article-summary:not(.quiet)', '.lead-story p', '.item-line a', '.issue-item h4 a',
  '.issue-item p', '.issue-highlights a', '.historical h3'
].join(',');
const isSource = text => english ? /[\u4e00-\u9fff]/.test(text)
  : /[A-Za-z]{3,}\s+[A-Za-z]/.test(text)&&!/[\u4e00-\u9fff]/.test(text);
const offered = t('翻译成中文','Translate to English');
const restored = t('查看原文','Show original');

export async function offerTranslations() {
  if(!globalThis.Translator?.availability||!globalThis.Translator?.create)return;
  const anchor=$('.reading-page .meta, .issue .meta, #view > .heading, .feed-tools');
  if(!anchor)return;
  const view=$('#view');
  let status;
  try {status=await Translator.availability(languages);}catch{return;}
  if(!['available','downloadable','downloading'].includes(status))return;
  const box=document.createElement('div');
  box.className='translate-controls';
  const button=document.createElement('button');
  button.className='muted-link';
  button.dataset.translate='';
  const label=document.createElement('span');
  label.textContent=offered;
  button.innerHTML=icon('translate',17);
  button.append(label);
  button.setAttribute('aria-pressed','false');
  const hint=document.createElement('small');
  hint.className='meta';
  hint.setAttribute('role','status');
  const explanation=status==='available'?t('使用浏览器本机翻译','On-device translation'):
    t('首次使用可能需要下载语言包','A language pack may download on first use');
  hint.textContent=explanation;
  button.title=explanation;
  hint.classList.add('sr-only');
  box.append(button,hint);
  const tools=$('.reading-tools');
  if(tools)tools.append(box);
  else anchor.after(box);
  let active=false, translator, run=0;
  const originals=new WeakMap(),dictionary=new Map();
  const pending=()=> $$(selectors,view).filter(node=>node.childElementCount===0&&!originals.has(node)&&isSource(node.textContent));
  function reset() {
    run++;active=false;label.textContent=offered;hint.classList.add('sr-only');button.title=explanation;button.setAttribute('aria-pressed','false');
    for(const node of $$(selectors,view))if(originals.has(node)){
      node.textContent=originals.get(node);originals.delete(node);
    }
    hint.textContent=explanation;
  }
  let busy=false;
  async function translate() {
    if(busy||!active||!translator)return;
    const generation=run;
    busy=true;
    try{
      let nodes=pending();
      while(nodes.length&&active&&generation===run) {
        for(const node of nodes){
          if(!active||generation!==run)return;
          if(!node.isConnected)continue;
          const original=node.textContent;
          hint.textContent=t('正在本机翻译…','Translating on this device…');
          const output=dictionary.get(original)||await translator.translate(original);
          if(!active||generation!==run)return;
          if(!node.isConnected||node.textContent!==original)continue;
          if(dictionary.size<600)dictionary.set(original,output);
          originals.set(node,original);node.textContent=output;
        }
        nodes=pending();
      }
      if(active)hint.textContent=t('本机翻译 · 请以原文为准','On-device translation · Check the source');
    }catch{
      reset();
      toast(t('此设备暂时无法翻译，已恢复原文。','Translation unavailable. Original text restored.'));
    }finally{
      busy=false;
      if(active&&generation!==run)void translate();
    }
  }
  const refresh=()=>{box.hidden=!active&&!button.disabled&&!pending().length;if(active)void translate();};
  const observer=new MutationObserver(records=>{
    if(records.some(r=>!box.contains(r.target)&&r.addedNodes.length&&[...r.addedNodes].some(n=>n.nodeType===1)))refresh();
  });
  observer.observe(view,{childList:true,subtree:true});
  button.onclick=async()=>{
    if(active){reset();refresh();return;}
    button.disabled=true;hint.classList.remove('sr-only');
    try {
      hint.textContent=t('准备语言包…','Preparing language pack…');
      translator??=await Translator.create({...languages,monitor(monitor){
        monitor.addEventListener('downloadprogress',e=>{
          hint.textContent=t('下载语言包 ','Language pack ')+Math.round(e.loaded*100)+'%';
        });
      }});
      active=true;run++;label.textContent=restored;button.title=restored;hint.classList.add('sr-only');button.setAttribute('aria-pressed','true');
      void translate();
    }catch{
      hint.textContent=t('语言包不可用，稍后可重试','Language pack unavailable. Try again later.');
    }finally{button.disabled=false;}
  };
  refresh();
  window.addEventListener('pagehide',event=>{
    if(!event.persisted){observer.disconnect();translator?.destroy?.();}
  });
}
