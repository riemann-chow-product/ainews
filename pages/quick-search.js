import { $, $$, e, t, title, url, icon, get, put, has, modal, seed, api } from '../lib/ui.js';
import { nav } from '../lib/routes.js';
import { topics } from '../lib/catalog.js';
import { promptCatalog } from '../lib/prompts.js';
import { products } from '../lib/resets.js';
import { itemKey } from '../lib/news.js';
import { getFeed, itemURL, withSaved, publisher } from './articles.js';

const label=t('全站搜索','Quick search');
const history=t('最近搜索','Recent searches');
const pages=t('页面与工具','Pages and tools');
const article=t('资讯','News');
const model=t('模型','Models');
const row=(group,text,href,terms='')=>({group,text,href,terms});
function sections(){
  const recent=get('history',[]);
  return [
    ...(Array.isArray(recent)?recent:[]).filter(s=>typeof s==='string').slice(0,8).map(s=>row(history,s,url('search',{q:s}))),
    ...nav.map(([route,,zh,en])=>row(pages,title(route),url(route),zh+' '+en+' '+route)),
    ...['weekly','monthly','stories','sources','search'].map(id=>row(pages,title(id),url(id),id)),
    ...products.map(p=>row(pages,title(p.route),url(p.route),p.name+' reset')),
    ...topics.map(k=>row(title('topics'),k.name,url('topic',{id:k.id}),k.id)),
    ...promptCatalog.map(k=>row(title('prompts'),k.name,url('prompt',{id:k.id}),k.id))
  ];
}

let catalog;
async function collect(){
  const [news,rank,offers,zh]=await Promise.all([
    getFeed().catch(()=>null),
    api('/api/v1/leaderboard',3200).catch(()=>seed('leaderboard')).catch(()=>null),
    seed('offers').catch(()=>[]),seed('news-zh').catch(()=>({}))
  ]);
  const list=withSaved(news?.items||[]);
  return [
    ...(rank?.models||[]).map(m=>row(model,m.name,url('leaderboard',{axis:Object.keys(m.scores)[0],q:m.name}),m.company+' '+(m.modelId||''))),
    ...offers.map(o=>row(title('free-tokens'),o.name,url('free-tokens',{id:o.id}),o.category)),
    ...list.map(r=>{
      const prefix=has('saved',r.id)?t('收藏','Saved'):has('read',r.id)?t('已读','Read'):article;
      const translation=zh[itemKey(r.title)];
      return row(prefix+' · '+publisher(r),get('translate-zh',true)?t(translation||r.title,r.title):r.title,
        itemURL(r),[r.title,translation,r.summary,zh[itemKey(r.summary||'')],...r.tags].join(' '));
    })
  ];
}
const normalize=s=>s.normalize('NFKC').toLowerCase().trim();

export function quickSearch(){
  if($('dialog[open]'))return;
  const dlg=modal(label,`<label class="search-box">${icon('search',19)}
    <input role="combobox" autocomplete="off" aria-autocomplete="list" aria-label="${label}" aria-controls="matches" aria-expanded="true"
     id="jump-query" maxlength="120" placeholder="${t('搜索资讯、模型、工具或历史记录','Find news, models, tools and history')}"></label>
    <div id="matches" role="listbox" aria-label="${label}"></div>
    <div class="jump-hint meta" role="status"></div>`,'jump-search');
  const input=$('#jump-query'),matches=$('#matches'),hint=$('.jump-hint');
  input.focus();
  let extra=[],items=[],position=0;
  const links=sections();
  function highlight(next){
    if(!items.length)return;
    const options=$$('[role=option]',matches);
    position=(next+items.length)%items.length;
    options.forEach((el,i)=>el.setAttribute('aria-selected',String(i===position)));
    input.setAttribute('aria-activedescendant',options[position].id);
    options[position].scrollIntoView({block:'nearest'});
  }
  function render(){
    const query=normalize(input.value),tokens=query.split(/\s+/);
    const all=[...links,...extra];
    const score=r=>{const label=normalize(r.text);return label===query?4:label.startsWith(query)?3:label.includes(query)?2:1;};
    const found=query?all.filter(r=>{
      const text=normalize([r.text,r.group,r.terms].join(' '));
      return tokens.every(s=>text.includes(s));
    }).sort((a,b)=>score(b)-score(a)):links.filter(r=>r.group===history||r.group===pages);
    // Keep each destination once, even when a shortcut also matches the full page title.
    items=[...new Map(found.map(r=>[r.href,r])).values()].slice(0,25);
    if(query)items.push(row(article,t('搜索全部资讯','Search all news')+' “'+input.value.trim()+'”',url('search',{q:input.value.trim()})));
    matches.innerHTML=items.map((r,i)=>`<a href="${e(r.href)}" role="option" id="match-${i}" tabindex="-1">
      <span>${e(r.text)}</span><small>${e(r.group)}</small></a>`).join('');
    hint.textContent=extra.length?t('↑ ↓ 选择　Enter 打开　Esc 关闭','↑ ↓ Select　Enter Open　Esc Close'):t('正在载入资讯和模型…','Loading news and models…');
    highlight(0);
  }
  input.oninput=render;
  input.onkeydown=ev=>{
    if(ev.isComposing)return;
    if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();highlight(position+(ev.key==='ArrowDown'?1:-1));}
    if(ev.key==='Enter'&&items[position]){ev.preventDefault();$('#match-'+position).click();}
  };
  matches.onclick=event=>{
    const q=input.value.trim(),past=get('history',[]);
    if(event.target.closest('a')&&q)put('history',[q,...(Array.isArray(past)?past:[]).filter(x=>x!==q)].slice(0,8));
  };
  render();
  catalog??=collect();
  catalog.then(rows=>{
    if(!input.isConnected)return;
    const current=position>0?items[position]?.href:null;
    extra=rows;render();
    if(current)highlight(Math.max(0,items.findIndex(r=>r.href===current)));
  }).catch(()=>{catalog=null;hint.textContent=t('暂时只能搜索页面','Only page search is available');});
}
