import { $, $$, e, t, page, url, params, title, stateURL, icon, heading, mount, modal, empty, steps, has, toggle, groupLabel, pill, setTitle, external, shareButton, get, toast, copy, api } from '../lib/ui.js';
import { shareData } from '../lib/share.js';
import { topics, topicsById, sources } from '../lib/catalog.js';
import { stories, storyArchive, isOfficial } from '../lib/news.js';
import { selection, setMany } from '../lib/state.js';
import { stamp, beijing, dayOf } from '../lib/time.js';
import { timeline } from '../lib/milestones.js';
import { feed } from './feed.js';
import { offerTranslations } from './translate.js';
import { personalPage } from './personal.js';
import { brief } from './brief.js';
import { reports } from './reports.js';
import { readingContext, getFeed, loadArchive, restoreSaved, withSaved, listenArticles, publisher, topicName, itemCard, itemLine, rowActions, tagLinks, avatar, storyURL, searchBox, feedState, segment, attribution } from './articles.js';

const id=params.get('id');
function unavailable(route) {
  mount(heading(title(page),'','')+empty(t('暂时找不到这一条内容。','This entry is unavailable.'),
    `<a class="btn" href="${url(route)}">${title(route)}</a>`));
}
function latestGroups(data) {
  const ranked=stories(data.items);
  return ranked.slice(0,10);
}
function hot(data) {
  const groups=latestGroups(data);
  const previous=stories(data.items,Date.now()-6*3600000);
  const when=stamp(data.checkedAt);
  const text=t('过去 48 小时，AI 圈关注度最高的 10 件事','10 most active stories in the last 48 hours')+' · '+when+' '+t('更新','GMT+8');
  const button=`<div class="flex"><a class="muted-link" href="${url('stories')}">${icon('note',14)}${t('事件档案','Archive')}</a><button class="muted-link" data-method>${icon('info',14)}${t('怎么算','Method')}</button>${shareButton()}</div>`;
  mount(heading(title(page),text,button)+`<div class="hot-grid">${groups.map((s,i)=>{
    const before=previous.find(group=>group.items.some(row=>s.items.some(current=>current.id===row.id)));
    const change=before?Math.round((s.heat/before.heat-1)*1000)/10:null;
    const latest=s.items[0];
    const subheading=latest.id===s.main.id?latest.summary:latest.title;
    return `<article class="paper hot-card ${i<3?'podium':''}">
      <div class="trend"><b>${String(i+1).padStart(2,'0')}</b><span class="${change>0?'gain':''}">${change===null?t('新上榜','New'):(change>0?'↑ ':change<0?'↓ ':'')+Math.abs(change)+'%'}</span></div>
      <div class="hot-content"><h2><a href="${storyURL(s)}">${e(s.main.title)}</a></h2>
        ${subheading?`<p><span>${t('最新进展','Latest')}</span>${e(subheading)}</p>`:''}
        <footer>${avatar(s.main)}<span>${e(publisher(s.main))}${s.providers>1?t(' 等',' +'):''} · ${s.providers} ${t('个来源','sources')} · ${s.items.length} ${t('条报道','reports')}</span></footer>
      </div>
      <div class="heat-number">${icon('fire',17)}${s.heat}</div>
    </article>`;
  }).join('')}</div>`+(!groups.length?empty(t('过去 48 小时暂无更新。','No activity in the last 48 hours.')):'')+feedState(data));
  steps('[data-method]',()=>modal(t('热点怎么算','Ranking method'),`<p>${t('按标题中的主题、事件和关键词，将过去 48 小时的相近报道合并。每一组取推荐分最高的文章作为标题。','Similar titles, subjects and events in the past 48 hours are grouped. The highest-scoring title represents the group.')}</p>
    <p>${t('每个来源只取最新的一条，综合推荐分、公开点赞与评论，每过 24 小时权重减半。变化值和六小时前同一批报道的热度对比。','Each publisher counts once. Its newest report contributes a score based on relevance and public reactions, halved every 24 hours. The baseline is six hours ago.')}</p>
    <p>${t('同一主题下可能有多件事，自动归类有时会合并错。','Automatic grouping can join unrelated events.')}</p><a href="${url('feedback',{kind:'correction'})}">${t('报告错误','Report a mistake')} ${icon('right',15)}</a>`));
  shareData(()=>({title:title(page),text:groups.slice(0,6).map((s,i)=>(i+1)+'. '+s.main.title).join('\n')}));
}
function archive(data) {
  const groups=storyArchive(data.items);
  let q=params.get('q')?.slice(0,140)||'';
  let n=Math.max(1,Math.floor(Number(params.get('page')))||1);
  const perPage=30;
  mount(heading(title(page),t('多家独立来源报道的事件，按最近进展排列。','Stories reported by multiple publishers, sorted by the latest development.'),
    `<a class="muted-link" href="${url('hot')}">${icon('fire',14)}${title('hot')}</a>`)+
    `<div class="archive-search">${searchBox(t('搜索事件或来源','Find a story or publisher'),q)}</div>
    <div id="archive-list"></div>${feedState(data)}`);
  function draw(){
    const needle=q.toLowerCase().trim();
    const filtered=groups.filter(g=>!needle||g.items.some(r=>(r.title+' '+publisher(r)).toLowerCase().includes(needle)));
    const pages=Math.max(1,Math.ceil(filtered.length/perPage));
    n=Math.min(n,pages);
    const selected=filtered.slice((n-1)*perPage,n*perPage);
    const controls=`<div class="between story-pagination"><span class="meta">${filtered.length} ${t('个事件','stories')} · ${n} / ${pages}</span>
      <div class="flex"><button class="btn" data-shift="-1" ${n===1?'disabled':''}>${t('上一页','Prev')}</button>
      <button class="btn" data-shift="1" ${n===pages?'disabled':''}>${t('下一页','Next')}</button></div></div>`;
    $('#archive-list').innerHTML=controls+(selected.length?selected.map(g=>`<article class="news-card archive-story">
      <div class="meta flex"><span class="stack">${[...new Map(g.items.map(i=>[i.source,i])).values()].slice(0,5).map(avatar).join('')}</span>
      <span>${g.providers} ${t('个来源','sources')} · ${g.items.length} ${t('篇报道','reports')} · ${beijing(g.items[0].time)}</span></div>
      <h3><a href="${storyURL(g)}&amp;from=archive">${e(g.main.title)}</a></h3>
      ${g.main.summary?`<p class="summary">${e(g.main.summary)}</p>`:''}<div class="tags">${tagLinks(g.main)}</div></article>`).join(''):empty(t('没有符合条件的事件','No matching stories')))+(pages>1?controls:'');
    stateURL({q,page:n===1?'':n});
  }
  $('#query').oninput=ev=>{q=ev.target.value;n=1;draw();};
  steps('[data-shift]',b=>{n+=Number(b.dataset.shift);draw();scrollTo({top:0,behavior:'instant'});});
  draw();
}
function story(data) {
  const back=params.get('from')==='archive'?'stories':'hot';
  const groups=storyArchive(data.items);
  const current=groups.find(g=>g.items.some(r=>r.id===id))||latestGroups(data).find(g=>g.items.some(r=>r.id===id));
  const row=current?.main||data.items.find(r=>r.id===id);
  if(!row)return unavailable('hot');
  const rows=current?.items||[row];
  const providers=[...new Set(rows.map(item=>item.source))];
  const latest=rows[0];
  const description=latest.summary||latest.title;
  const related=groups.filter(g=>g.id!==current?.id&&g.main.tags.some(k=>row.tags.includes(k))).slice(0,4);
  setTitle(row.title);
  mount(`<div class="reading-page"><div class="between return-row"><a class="muted-link" href="${url(back)}">${icon('left',17)}${title(back)}</a>${shareButton()}</div>
    <h1>${e(row.title)}</h1>
    <div class="meta flex">${current?`<span class="heat-number">${icon('fire',16)}${current.heat}</span>`:''}${providers.length} ${t('个来源','sources')} · ${rows.length} ${t('篇报道','reports')} · ${stamp(latest.time)} ${t('更新','updated')}</div>
    <div class="story-layout">
      <div class="paper lead-story"><h2>${t('最新进展','Latest update')}</h2><p>${e(description)}</p><div class="tags">${tagLinks(row)}</div></div>
      <section class="coverage">
        <div class="between block-head"><h2>${t('报道时间线','Timeline')}</h2>
        <button class="muted-link" data-order>${t('最新在前','Newest first')} ${icon('down',13)}</button></div>
        <div class="timeline-list"></div>
      </section>
      ${related.length?`<section class="related-stories"><h2 class="block-head">${t('相关事件','Related stories')}</h2><div class="paper">${related.map(s=>`<div class="item-line"><time>${stamp(s.items[0].time)}</time><a href="${storyURL(s)}">${e(s.main.title)}</a></div>`).join('')}</div></section>`:''}
    </div>
    ${feedState(data)}</div>`);
  let reverse=false;
  const draw=()=>$('.timeline-list').innerHTML=(reverse?rows.slice().reverse():rows).map(r=>itemCard(r,'timeline')).join('');
  draw();
  steps('[data-order]',b=>{reverse=!reverse;b.textContent=reverse?t('最早在前','Oldest first'):t('最新在前','Newest first');draw();});
  shareData(()=>({title:row.title,text:[description,...rows.slice(0,4).map(r=>publisher(r)+' · '+stamp(r.time))].join('\n')}));
}
function item(data) {
  const rows=withSaved(data.items),row=rows.find(r=>r.id===id);
  if(!row)return unavailable('all');
  if(!has('read',id))setMany('read',[id]);
  const related=data.items.filter(r=>r.id!==id&&r.tags.some(key=>row.tags.includes(key))).slice(0,7);
  const cluster=latestGroups(data).find(g=>g.items.some(item=>item.id===id));
  setTitle(row.title);
  mount(`<article class="reading-page"><div class="between return-row">
      <a class="muted-link" href="${url('all')}">${icon('left',17)}${title('all')}</a>${rowActions(row)}</div>
      <div class="article-layout">
        <div>
          <div class="kicker">${groupLabel(row.category)} · ${t('推荐分','Score')} ${row.score}${isOfficial(row)?' · '+t('一手消息','First party'):''}</div>
          <h1>${e(row.title)}</h1>
          <div class="between meta">${attribution(row)}<button class="muted-link" data-read>${t('标为未读','Mark unread')}</button></div>
          ${row.score>=68?readingContext(row):row.summary?`<p class="article-summary">${e(row.summary)}</p>`:`<p class="article-summary quiet">${t('该来源只提供标题，全文见发布者原文。','This feed offers a headline only. Read the full article at the source.')}</p>`}
          <div class="tags">${tagLinks(row)}</div>
          <div class="article-actions">${external(row.url,t('阅读原文','Read original'),16)}
            ${cluster?`<a class="btn" href="${storyURL(cluster)}">${icon('fire',15)}${t('追踪热点','Follow story')}</a>`:''}
            <button class="btn" data-copy-item>${icon('copy',14)}${t('复制摘要','Copy summary')}</button></div>
        </div>
        <section>
          <div class="between block-head"><h2>${t('相关动态','Related news')}</h2><a class="muted-link" href="${url('all',{source:row.source})}">${e(publisher(row))} ${icon('right',14)}</a></div>
          <div class="paper">${(related.length?related:data.items.filter(r=>r.source===row.source&&r.id!==id).slice(0,6)).map(itemLine).join('')}</div>
        </section>
      </div>
      ${feedState(data)}</article>`);
  steps('[data-read]',b=>{
    const state=toggle('read',id);
    b.textContent=state?t('标为未读','Mark unread'):t('标为已读','Mark read');
  });
  steps('[data-copy-item]',()=>copy([row.title,row.summary,attributionText(row),row.url].filter(Boolean).join('\n')));
  shareData(()=>({title:row.title,text:row.summary||publisher(row)}));
}
const attributionText=row=>publisher(row)+' · '+beijing(row.time);

function topicBrowser(data) {
  const types=[...new Set(topics.map(k=>k.type))];
  let type=[...types,'following'].includes(params.get('type'))?params.get('type'):'';
  const prepared=topics.map(k=>({...k,rows:timeline(data.items,k.id)}));
  mount(heading(t('你想了解什么的历史？','Explore a timeline'),'','')+
    `<div class="catalog-tools"><div class="topics-search">${searchBox(t('搜索公司、产品、模型或技术协议','Search companies, products, models and protocols'),params.get('q')||'')}</div>
    <div class="between topic-tools"><div class="pills" id="topic-filters"></div><span id="topic-total" class="meta"></span></div></div>
    <div id="topic-cards" class="tile-grid"></div>${feedState(data)}`);
  const draw=()=>{
    const q=$('#query').value.toLowerCase().trim();
    const rows=prepared.filter(k=>(!type||k.type===type||type==='following'&&has('follows',k.id))&&
      (!q||k.name.toLowerCase().includes(q)||k.id.includes(q)||k.pattern.test(q)));
    $('#topic-filters').innerHTML=[['',t('全部','All')],...types.map(ty=>[ty,groupLabel(ty)]),['following',t('已关注','Following')]].map(([key,label])=>pill('kind',key,label,key===type)).join('');
    $('#topic-total').textContent=rows.length+t(' 个主题',' topics');
    $('#topic-cards').innerHTML=rows.map(k=>{
      const first=k.rows.at(-1),last=k.rows[0];
      const line=r=>`<div class="topic-entry"><time>${r.day.replaceAll('-','.')}</time><span>${e(r.title)}</span></div>`;
      return `<article class="paper topic-card">
        <div class="between"><h2><a href="${url('topic',{id:k.id})}">${e(k.name)}</a></h2><span class="tag">${groupLabel(k.type)}</span></div>
        <div class="topic-range">${first?line(first)+(last!==first?line(last):''):`<p class="meta">${t('等待新的公开动态','Awaiting updates')}</p>`}</div>
        <footer class="between"><span class="meta">${k.rows.length} ${t('条记录','items')}</span>${followButton(k.id)}</footer>
      </article>`;
    }).join('')||empty(t('没有符合条件的主题','No matching topics'));
  };
  const filter=()=>{stateURL({type,q:$('#query').value.trim()});draw();};
  $('#query').oninput=filter;
  steps('[data-kind]',b=>{type=b.dataset.kind;filter();});
  steps('[data-follow]',b=>{toggle('follows',b.dataset.follow);draw();});
  window.addEventListener('sync-complete',draw);
  draw();
}
const followButton=key=>`<button class="follow-link" data-follow="${e(key)}" aria-pressed="${has('follows',key)}">${has('follows',key)?icon('check',14)+t('已关注','Following'):icon('plus',14)+t('关注','Follow')}</button>`;
function topic(data) {
  if(!Object.hasOwn(topicsById,id))return unavailable('topics');
  const info=topicsById[id],rows=timeline(data.items,id);
  setTitle(info.name);
  const years=[...new Set(rows.map(r=>r.day.slice(0,4)))];
  let newest=true,year='',limit=30,historyOnly=false;
  mount(`<div class="reading-page">
    <div class="between return-row"><a class="muted-link" href="${url('topics')}">${icon('left',17)}${title('topics')}</a>${shareButton()}</div>
    <div class="between"><h1>${e(info.name)}</h1><div id="follow">${followButton(id)}</div></div>
    <div class="meta">${groupLabel(info.type)} · ${rows.length} ${t('条记录','items')}${rows.length?' · '+rows.at(-1).day+' — '+rows[0].day:''}</div>
    <div class="between block-head"><div class="pills" id="years"></div><button class="muted-link" data-order></button></div>
    ${rows.some(r=>!r.id)?`<button class="btn milestones-only" aria-pressed="false">${icon('note',14)}${t('只看历史节点','Milestones only')}</button>`:''}
    <div class="timeline-list"></div><button class="wide btn" data-more>${t('加载更多','More')}</button>
    ${feedState(data)}</div>`);
  function draw(){
    $('#years').innerHTML=['',...years.filter(y=>!historyOnly||rows.some(r=>!r.id&&r.day.startsWith(y)))].map(y=>pill('year',y,y||t('全部','All'),year===y)).join('');
    $('[data-order]').textContent=newest?t('最新在前 ↓','Newest ↓'):t('最早在前 ↑','Oldest ↑');
    const chosen=rows.filter(r=>r.day.startsWith(year)&&(!historyOnly||!r.id));if(!newest)chosen.reverse();
    $('.timeline-list').innerHTML=chosen.slice(0,limit).map(row=>row.id?itemCard(row,'timeline'):
      `<article class="news-card timeline historical"><div class="meta flex"><time>${row.day}</time><span class="tag">${t('历史节点','Milestone')}</span></div>
        <h3>${e(row.title)}</h3>
        <div class="meta">${external(row.url,row.publisher)} · ${t('按来源标注的日期','Publisher date')}</div>
      </article>`).join('')||empty(t('该主题还没有收录新闻。关注后可从筛选页查看更新。','No items yet. Follow this topic to filter for new stories.'));
    $('[data-more]').hidden=chosen.length<=limit;
  }
  steps('.milestones-only',b=>{historyOnly=!historyOnly;b.setAttribute('aria-pressed',String(historyOnly));year='';limit=30;draw();});
  steps('[data-year]',b=>{year=b.dataset.year;limit=30;draw();});
  steps('[data-order]',()=>{newest=!newest;draw();});
  steps('[data-more]',()=>{limit+=30;draw();});
  steps('[data-follow]',()=>{toggle('follows',id);$('#follow').innerHTML=followButton(id);});
  shareData(()=>({title:info.name+' · '+title('topic'),text:rows.slice(0,5).map(row=>row.day+' '+row.title).join('\n')}));
  draw();
}
function sourceList(data) {
  const status=new Map((data.sources||[]).map(s=>[s.id,s]));
  mount(heading(title(page),t('更新时间按北京时间显示。来源暂时不可用时，保留最近一次成功获取的内容。','All times in GMT+8. Previous records remain available during source outages.'),
    `<a class="btn" href="${url('feedback',{kind:'source'})}">${t('推荐来源','Suggest a source')}</a>`)+
    `<div class="paper scroll-table"><table><thead><tr>${[t('来源','Source'),t('已收录','Items'),t('最近同步','Last sync'),t('状态','State'),t('订阅源','Feed')].map(col=>`<th>${col}</th>`).join('')}</tr></thead>
    <tbody>${sources.map(s=>{
      const item=status.get(s.id);
      return `<tr><td><a class="accent" href="${url('all',{source:s.id})}">${e(s.name)}</a></td><td>${data.items.filter(row=>row.source===s.id).length}</td>
        <td>${item?.checked?beijing(item.checked):'—'}</td><td class="${item?.stale?'warn':'positive'}">${item?.stale?t('等待重试','Retry pending'):!item?.checked?t('存档','Archive'):t('正常','OK')}</td>
        <td>${external(s.url,['release','paper','developer','community'].includes(s.type)?'JSON':'RSS')}</td></tr>`;
    }).join('')}</tbody></table></div>
    <div class="prose"><h2>${t('其他数据','Other data')}</h2>
    <p>${external('https://tooloy.com/docs/mcp','Tooloy MCP')} · ${title('codex-reset')}</p>
    <p>${external('https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset','LMArena')} · ${external('https://models.dev','Models.dev')} · ${title('leaderboard')}</p>
    <p>${t('免费额度按服务商公开文档整理，各卡片附条款和核对日期。','Free offers include original terms and verification dates.')}</p></div>`+feedState(data));
}
export async function newsPage() {
  const data=await getFeed();
  window.dispatchEvent(new CustomEvent('feed-loaded',{detail:data.items}));
  document.body.dataset.source=data.fallback?'archive':'online';
  if(page==='items'||page==='story')await loadArchive(data,[id]);
  if(page==='starred'){
    await restoreSaved(data);
    window.addEventListener('sync-complete',()=>location.reload());
  }
  if(!data.fallback&&['daily','weekly','monthly'].includes(page)) {
    const key=params.get('date');
    try {
      const issue=await api('/api/v1/'+page+'/'+(/^\d{4}-\d{2}(-\d{2})?$/.test(key)?key:'latest'));
      if(issue?.picks?.length&&issue.archive?.length)data.issue=issue;
    }catch{}
  }
  const render=({foryou:personalPage,brief,hot,stories:archive,story,topics:topicBrowser,topic,items:item,daily:reports,weekly:reports,monthly:reports,sources:sourceList})[page]||feed;
  render(data);
  void offerTranslations();
  listenArticles(withSaved(data.issue?[...data.items,...data.issue.picks]:data.items));

}
