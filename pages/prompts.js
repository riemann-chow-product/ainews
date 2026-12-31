import { $, $$, e, t, page, title, params, url, stateURL, icon, setTitle, mount, has, toggle, heading, modal, pill, copy, download, empty, steps, shareButton, toast } from '../lib/ui.js';
import { shareData } from '../lib/share.js';
import { promptCatalog, promptFields, fillPrompt } from '../lib/prompts.js';
import { searchBox } from './articles.js';
const catalog=new Map(promptCatalog.map(p=>[p.id,p]));
const channels={all:t('全部','All'),saved:t('常用','Favorites'),learn:t('学习','Learning'),think:t('思辨','Reasoning'),self:t('认识自己','Self-reflection'),code:'Coding'};
const star=p=>`<button class="round prompt-save" data-pin="${p.id}" aria-pressed="${has('prompts',p.id)}" title="${t('常用','Favorite')}" aria-label="${t('常用','Favorite')} ${e(p.name)}">${icon('star',18)}</button>`;
const promptURL=p=>url('prompt',{id:p.id});
function promptDetail(p) {
  if(!p)return mount(heading(title('prompts'))+empty(t('找不到这个模板。','Template unavailable.'),`<a class="btn" href="${url('prompts')}">${title('prompts')}</a>`));
  const fields=promptFields(p.body);
  const input=fields.map((name,index)=>`<label>${e(name)}<textarea name="${e(name)}" data-field="${index}" rows="${fields.length>1?3:5}" maxlength="16000" placeholder="${t('填写','Enter ')}${e(name)}"></textarea></label>`).join('');
  setTitle(p.name);
  mount(`<div class="prompt-detail reading-page">
    <div class="between return-row"><a class="muted-link" href="${url('prompts',{category:p.category})}">${icon('left',16)}${title('prompts')}</a><div class="flex">${star(p)}${shareButton()}</div></div>
    <span class="kicker">${channels[p.category]}</span><h1>${e(p.name)}</h1>
    <p class="meta">${e(p.description)}</p>
    <div class="prompt-workspace">
      <div class="paper prompt-body"><p id="prompt-preview"></p>
      <div class="between"><button class="btn" data-save-prompt>${icon('download',15)}${t('下载','Download')}</button>
        <button data-prompt-copy class="primary">${icon('copy',15)}${t('复制 Prompt','Copy prompt')}</button></div></div>
      <section>
        <div class="between block-head"><h2>${t('填入你的内容','Fill in the template')}</h2><button class="muted-link" data-reset-prompt>${t('清空','Clear')}</button></div>
        <p class="meta">${t('只在本页预览，分享链接和海报只带原始模板。','Entries stay on this page. Shared links and posters use the blank template.')}</p>
        <form class="form" id="prompt-form">${input}</form>
      </section>
    </div>
    <h2 class="block-head">${t('相关提示词','Related templates')}</h2>
    <div class="paper linked-list">${promptCatalog.filter(r=>r.category===p.category&&r!==p).slice(0,4).map(r=>`<a href="${promptURL(r)}">${e(r.name)}${icon('right',15)}</a>`).join('')}</div></div>`);
  const form=$('#prompt-form');
  const draw=()=>$('#prompt-preview').textContent=fillPrompt(p.body,Object.fromEntries(new FormData(form)));
  form.oninput=draw;
  form.onsubmit=ev=>ev.preventDefault();
  steps('[data-pin]',b=>{b.setAttribute('aria-pressed',String(toggle('prompts',p.id)));});
  steps('[data-reset-prompt]',()=>{form.reset();draw();});
  steps('[data-prompt-copy]',()=>copy($('#prompt-preview').textContent));
  steps('[data-save-prompt]',()=>download('ainews-'+p.id+'.txt',$('#prompt-preview').textContent));
  draw();
  shareData(()=>({title:p.name,text:p.body,url:promptURL(p)}));
}
export function promptsPage() {
  if(page==='prompt')return promptDetail(catalog.get(params.get('id')));
  let kind=Object.hasOwn(channels,params.get('category'))?params.get('category'):'all';
  let q=params.get('q')?.slice(0,140)||'';
  mount(heading(title(page),t('为学习、思考和写代码准备的 '+catalog.size+' 个模板。展开后可以填写自己的材料。',catalog.size+' editable templates for learning, reasoning and coding.'))+
    `<div class="catalog-tools"><div class="prompts-search">${searchBox(t('搜想做的事，比如做决定','Find a task or topic'),q)}</div>
    <div class="pills" id="prompt-choices"></div></div><div id="library"></div>`);
  function draw() {
    $('#prompt-choices').innerHTML=Object.entries(channels).map(([k,name])=>pill('kind',k,name,kind===k)).join('');
    const filtered=promptCatalog.filter(p=>(kind===p.category||kind==='all'||kind==='saved'&&has('prompts',p.id))&&
      [p.name,p.body,p.description,p.category,channels[p.category]].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
    $('#library').innerHTML=Object.entries(Object.groupBy(filtered,p=>p.category)).map(([key,rows])=>`<section class="prompt-group">
      <h2>${channels[key]} <small>${rows.length}</small></h2>
      <div class="tile-grid">${rows.map(p=>`<article class="paper prompt-card">
        <div class="between"><h3><a href="${promptURL(p)}">${e(p.name)}</a></h3>${star(p)}</div>
        <p>${e(p.description)}</p>
        <div class="between"><button data-quick="${p.id}" class="muted-link">${icon('copy',14)}${t('复制','Copy')}</button><a class="accent" href="${promptURL(p)}">${t('看全文','Open')}${icon('right',13)}</a></div>
      </article>`).join('')}</div></section>`).join('')||empty(kind==='saved'?t('点击提示词右上角的星标，即可在这里快速找到它。','Star a prompt to find it here.'):t('没有匹配的提示词。','No matching prompts.'));
    stateURL({q,category:kind==='all'?'':kind});
  }
  steps('[data-kind]',b=>{kind=b.dataset.kind;draw();});
  steps('[data-quick]',b=>copy(catalog.get(b.dataset.quick).body));
  steps('[data-pin]',b=>{const saved=toggle('prompts',b.dataset.pin);toast(saved?t('已加入常用','Added to favorites'):t('已移出常用','Removed from favorites'));draw();});
  $('#query').oninput=ev=>{q=ev.target.value;draw();};
  window.addEventListener('sync-complete',draw);
  window.addEventListener('pageshow',ev=>{if(ev.persisted)draw();});
  shareData(()=>({title:title(page),text:$('.intro p').textContent,url:url('prompts')}));
  draw();
}
