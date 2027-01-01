import { $, $$, e, t, english, page, title, url, params, stateURL, icon, option, pill, has, toggle, get, put, mount, heading, tabbar, empty, steps, shareButton, external, seed, api, modal, toast, download } from '../lib/ui.js';
import { priceDialog, drawPricePanel, managePriceAlerts } from './prices.js';
import { rateKey } from '../lib/rates.js';
import { shareData } from '../lib/share.js';
import { itemKey } from '../lib/news.js';
import { modelCost, domestic, frontier, price, csv } from '../lib/cost.js';
import { searchBox } from './articles.js';
const axisNames={overall:'Overall',coding:'Coding',science:'Science',office:'Office',qa:'Knowledge',chinese:'Chinese',webdev:'Web design',vision:'Vision'};
const axisLabel=a=>t(a.label,axisNames[a.id]);
const compactAxis={office:'办公',qa:'问答',webdev:'网页'};
const views={rank:t('榜单','Rank'),price:t('价格','Price'),frontier:t('斩杀线','Frontier')};
const finite=(v,fallback)=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1e10?Number(v):fallback;
const context=n=>n>=1e6?(n/1e6).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')+'M':n?Math.round(n/1000)+'K':'—';
const field=(id,label,value,step='1')=>`<label>${label}<input id="${id}" type="number" min="0" step="${step}" max="10000000000" value="${value}"></label>`;
const moneyLabel=t('美元 / 百万 Token','USD / million tokens');
const labels={
  rank:t('名次','Rank'),name:t('模型','Model'),score:t('Arena 评分','Arena score'),votes:t('对战票数','Votes'),
  input:t('输入','Input'),output:t('输出','Output'),cost:t('估算费用','Est. cost'),context:t('上下文','Context'),
  license:t('许可','License'),advantage:t('同价或更低价的更强模型','Better at the same or lower cost')
};
function credit(data){
  return `<div class="credits">${external(data.source,'© LMArena',12)} · ${external(data.license,'CC BY 4.0',12)} · ${t('已筛选、合并并四舍五入。','Filtered, joined and rounded.')}
    ${external(data.pricingSource,'Models.dev',12)} · ${external(data.pricingLicense,'MIT',12)}
    <p>${t('空白项表示未找到可核对的价格或上下文。报价与实际账单可能因服务商、缓存和阶梯计价而不同。','Missing values are unavailable. Provider, cache and usage tiers can affect invoices.')}</p></div>`;
}
function makeGraph(rows,modelPrice) {
  const valid=rows.filter(r=>Number.isFinite(r.cost));
  if(!valid.length)return empty(t('暂时没有可比较的报价。','No priced models.'));
  const {leaders,better}=frontier(valid);
  const min=Math.floor(Math.min(...valid.map(r=>r.score))/10)*10-5;
  const max=Math.ceil(Math.max(...valid.map(r=>r.score))/10)*10+5;
  const limit=Math.max(0.001,...valid.map(r=>r.cost))*1.09;
  const log=Math.log1p(limit*100);
  const x=v=>82+Math.log1p(v*100)/log*810;
  const y=v=>323-(v-min)/(max-min)*282;
  const points=leaders.map(r=>x(r.cost)+','+y(r.score)).join(' ');
  const ticks=Array.from({length:6},(_,i)=>i/5);
  return `<section class="paper frontier">
    <div class="between"><h3>${t('同等预算下的最高评分','Best score within each budget')}</h3>
      <span class="meta">${leaders.length} ${t('款入选','on the frontier')}</span></div>
    <div class="graph-viewport"><svg class="graph" viewBox="0 0 940 380" role="img" aria-label="${t('评分与费用对比','Score versus cost')}">
      ${ticks.map(f=>`<path d="M82 ${y(min+(max-min)*f)}H892" class="gridline"/><text text-anchor="end" x="68" y="${y(min+(max-min)*f)+4}">${Math.round(min+(max-min)*f)}</text>
        <text text-anchor="middle" x="${82+810*f}" y="350">${modelPrice(Math.expm1(f*log)/100)}</text>`).join('')}
      <polyline points="${points}" fill="none" stroke="var(--accent)" stroke-width="2.4"/>
      ${[...valid].sort((a,b)=>Number(leaders.includes(a))-Number(leaders.includes(b))).map(r=>`<circle tabindex="0" role="button" data-choice="${r.key}" aria-label="${e(r.name)}" class="${leaders.includes(r)?'leader':''}" cx="${x(r.cost)}" cy="${y(r.score)}" r="${leaders.includes(r)?6:5}"><title>${e(r.name)} · ${r.score} · ${modelPrice(r.cost)}</title></circle>`).join('')}
    </svg></div>
    <p class="meta">${t('横轴为估算费用，采用对数刻度。纵轴为 Arena 评分。点选模型可查看替代方案。','Estimated cost on a log scale versus Arena score. Select a model to compare.')}</p>
    <div class="pills">${leaders.map(r=>`<button class="pill" data-choice="${r.key}">${e(r.name)} · ${modelPrice(r.cost)}</button>`).join('')}</div>
    <div class="graph-detail" aria-live="polite"></div></section>`;
}

export async function rankingPage() {
  let data;
  const fallback=seed('leaderboard').catch(()=>null);
  try {data=await api('/api/v1/leaderboard',6500);if(!data.models?.length)throw Error();}catch{data=await fallback;}
  document.body.dataset.source=data.checkedAt&&!data.stale?'online':'archive';
  const axis=data.axes.find(a=>a.id===params.get('axis'))||data.axes[0];
  const models=data.models.map(m=>({...m,key:itemKey(m.name+'-'+m.company)}));
  const ranked=models.filter(m=>m.scores[axis.id]).map(m=>({...m,...m.scores[axis.id]})).sort((a,b)=>a.rank-b.rank).slice(0,50);
  const domesticTop=ranked.find(r=>domestic.has(r.company));
  const lead=axis.date+' · '+ranked[0].name+t(' 位列'+axis.label+'第一',' leads in '+axisLabel(axis))+(domesticTop?t('，国产模型中 '+domesticTop.name+' 排第 '+domesticTop.rank,' · '+domesticTop.name+' ranks #'+domesticTop.rank+' among all entries'):'')+'。';
  let mode=Object.hasOwn(views,params.get('view'))?params.get('view'):'rank';
  let dir=1,sort='rank',q=params.get('q')?.slice(0,120)||'',company=params.get('company')||'';
  let filter=['cn','weights','priced','saved'].includes(params.get('filter'))?params.get('filter'):'';
  let input=finite(params.get('input'),axis.id==='coding'?5000000:1000000);
  let output=finite(params.get('output'),axis.id==='coding'?500000:250000);
  let rate=finite(get('rate'),0);
  let visible=[],columns=[],sorted=[];
  const priceOf=usd=>price(usd,rate);
  const cost=m=>modelCost(m,input,output);
  const compare=new Set((params.get('compare')||'').split(',').filter(id=>models.some(m=>m.key===id)).slice(0,4));
  const tabs=data.axes.map(a=>[a.id,axisLabel(a),url(page,{axis:a.id,view:mode,compare:[...compare].join(',')})]);
  const vendors=[...new Set(ranked.map(r=>r.company))].sort();
  if(!vendors.includes(company))company='';
  const filters=[['',t('全部','All')],['cn',t('国产','China')],['weights',t('开放权重','Open weights')],['priced',t('有价格','Priced')],['saved',t('已收藏','Saved')]];
  mount(heading(title(page),'',`<div class="flex"><button class="muted-link" data-method>${icon('info',14)}${t('排序怎么算','Method')}</button>${shareButton()}</div>`)+
  tabbar(tabs,axis.id,t('评测维度','Benchmark'))+
  `<div class="finder-intro"><p class="rank-lead">${e(lead)}</p>
    <a class="muted-link finder-link" href="${url('advisor',{task:axis.id==='coding'?'coding':null})}">${icon('spark',15)}${t('按预算选模型','Find a model')}${icon('right',14)}</a></div>
  <p class="meta">${data.axes.length} ${t('项评测','benchmarks')} · ${vendors.length} ${t('家机构','organizations')} · ${e(data.asOf)} ${data.checkedAt&&!data.stale?t('更新','updated'):t('存档','archive')}</p>
  <div class="between block-head rank-title"><h2>${e(axisLabel(axis))}${t('榜',' rankings')} <small>${ranked.length} ${t('个模型','models')}</small></h2>
    <div id="modes" class="pills"></div></div>
  <div class="between rank-toolbar">${searchBox(t('搜索模型','Search models'),q)}
    <div class="flex">
      <select id="company" aria-label="${t('机构','Organization')}">${option('',t('全部机构','All providers'),company)}${vendors.map(v=>option(v,v,company)).join('')}</select>
      <select id="filter" aria-label="${t('筛选','Filter')}">${filters.map(([v,label])=>option(v,label,filter)).join('')}</select>
      <button class="btn" id="rank-export" aria-label="${t('导出 CSV','Export CSV')}">${icon('download',15)} CSV</button>
    </div>
  </div>
  <section class="paper calculator form" id="calculator" hidden>
    <div class="between"><h3>${t('按实际用量估价','Estimate by usage')}</h3>
      <button class="muted-link" data-defaults>${t('恢复默认','Reset')}</button></div>
    <div class="calc-fields">${field('input',t('输入 Token','Input tokens'),input)}${field('output',t('输出 Token','Output tokens'),output)}
    ${field('rate',t('每美元折合人民币，0 表示用美元','CNY per USD, 0 for USD'),rate,'0.001')}</div>
    <p class="meta" id="unit"></p>
    <button class="muted-link" data-manage-rates>${icon('bell',15)}${t('管理价格提醒','Manage price alerts')}</button>
  </section>
  <div id="graph"></div><div id="compare-bar"></div>
  <div class="between rank-hint"><span class="meta" id="rank-size"></span><button class="muted-link" id="clear-rank">${t('清除筛选','Clear filters')}</button></div>
  <div class="paper scroll-table ranking" id="rank-table"></div>
  ${credit(data)}`);
  if(!english)for(const [axis,label] of Object.entries(compactAxis)){
    const tab=$(`[data-tab="${axis}"]`);
    if(tab){
      const full=tab.textContent;
      tab.setAttribute('aria-label',full);
      tab.innerHTML=`<span class="rank-wide">${e(full)}</span><span class="rank-swipe">${label}</span>`;
    }
  }
  function write() {
    stateURL({axis:axis.id==='overall'?null:axis.id,view:mode==='rank'?null:mode,q,company,filter,
      compare:[...compare].join(','),input:mode!=='rank'?input:null,output:mode!=='rank'?output:null});
    $$('.tabs [data-tab]').forEach(a=>{a.href=url(page,{axis:a.dataset.tab,view:mode,compare:[...compare].join(','),q,filter,company});});
  }
  function showChoice(key) {
    const row=visible.find(r=>r.key===key);if(!row)return;
    const other=frontier(visible).better.get(key);
    $('.graph-detail').innerHTML=`<strong>${e(row.name)}</strong> · ${row.score} · ${priceOf(row.cost)}<br>
      ${other?e(other.name)+' · '+other.score+' · '+priceOf(other.cost)+' · '+t('可节省 ','Save ')+priceOf(row.cost-other.cost):t('此价位没有评分更高且更便宜的模型。','On the current frontier.') }`;
    $$('circle[data-choice]').forEach(dot=>dot.classList.toggle('picked',dot.dataset.choice===key));
  }
  function compareBar() {
    const chosen=models.filter(r=>compare.has(r.key));
    $('#compare-bar').innerHTML=chosen.length?`<div class="compare-bar">
      <div class="pills">${chosen.map(r=>`<button class="pill" data-compare="${r.key}">${e(r.name)} ${icon('close',12)}</button>`).join('')}</div>
      <button class="primary" data-compare-now ${compare.size<2?'disabled':''}>${t('对比','Compare')} (${compare.size}/4)</button>
      <button class="muted-link" data-clear-compare>${t('清空','Clear')}</button></div>`:'';
  }
  function cell(r,key) {
    switch(key) {
      case 'name':return `<div class="model-name"><button class="round save-model" aria-label="${t('收藏模型','Save model')}" aria-pressed="${has('models',r.key)}" data-model-save="${r.key}">${icon('star',15)}</button>
          <button class="model-detail" data-model="${r.key}">${e(r.name)}<small>${e(r.company)}</small></button></div>`;
      case 'input':return rateKey(r)?`<button class="mini-rate" data-prices="${r.key}" title="${t('历史价格','Price history')}" aria-label="${e(r.name)} · ${priceOf(r.input)} · ${t('历史价格','Price history')}">${priceOf(r.input)} ${icon('stats',15)}</button>`:priceOf(r.input);
      case 'rank':return `<span class="rank-place ${r.rank<=3?'top':''}">${r.rank}</span>`;
      case 'score':return `<strong class="accent" title="${e(r.low)}–${e(r.high)}">${r.score.toFixed(1)}</strong>`;
      case 'votes':return r.votes.toLocaleString('en-US');
      case 'context':return context(r.context);
      case 'license':return e(r.license);
      case 'advantage':return r.advantage?`<button class="accent" data-model="${r.advantage.key}">${e(r.advantage.name)}</button>`:`<span class="positive">${t('同价最优','Frontier')}</span>`;
      default:return priceOf(r[key]);
    }
  }
  function draw() {
    $('#modes').innerHTML=Object.entries(views).map(([key,label])=>pill('view',key,label,key===mode)).join('');
    $('#calculator').hidden=mode==='rank';
    $('#unit').textContent=(rate?t('人民币 / 百万 Token','CNY / million tokens'):moneyLabel)+' · '+t('费用使用输入和输出单价分别计算，不含缓存折扣。','Input and output billed separately. Excludes cache discounts.');
    visible=ranked.map(row=>({...row,cost:cost(row)})).filter(row=>
      (!company||row.company===company)&&(!q||(row.name+' '+row.company+' '+row.license).toLowerCase().includes(q.toLowerCase().trim()))&&
      (!filter||filter==='cn'&&domestic.has(row.company)||filter==='weights'&&row.license&&row.license!=='Proprietary'||filter==='priced'&&row.cost!=null||filter==='saved'&&has('models',row.key))&&
      (mode!=='frontier'||row.cost!=null));
    const {better}=frontier(visible);
    for(const r of visible)r.advantage=better.get(r.key);
    columns=mode==='rank'?['rank','name','score','votes','context','license']:mode==='price'?['rank','name','input','output','cost','score','context']:['rank','name','score','cost','advantage'];
    if(!columns.includes(sort))sort='rank';
    sorted=[...visible].sort((a,b)=>{
      const x=a[sort],y=b[sort];
      if(x==null||y==null)return x==null&&y==null?0:x==null?1:-1;
      return dir*(typeof x==='number'?x-y:String(x).localeCompare(y));
    });
    $('#rank-size').innerHTML=`${sorted.length} ${t('个模型','models')} · <span class="rank-wide">${t('点击表头排序，名次来自原榜','Select a column to sort by it')}</span><span class="rank-swipe">${t('左右滑动查看更多指标','Swipe for more columns')}</span>`;
    $('#graph').innerHTML=mode==='frontier'?makeGraph(visible,priceOf):'';
    if(mode==='frontier'&&visible.length)showChoice(visible[0].key);
    compareBar();
    $('#rank-table').innerHTML=sorted.length?`<table><thead><tr>
      <th>${t('对比','Compare')}</th>${columns.map(k=>`<th aria-sort="${k!==sort?'none':dir===1?'ascending':'descending'}">${k==='advantage'?labels[k]:`<button data-sort="${k}">${labels[k]} ${sort===k?dir===1?'↑':'↓':''}</button>`}</th>`).join('')}</tr></thead>
      <tbody>${sorted.map(r=>`<tr><td><input type="checkbox" data-compare="${r.key}" aria-label="${t('对比','Compare')} ${e(r.name)}" ${compare.has(r.key)?'checked':''}></td>${columns.map(k=>`<td>${cell(r,k)}</td>`).join('')}</tr>`).join('')}</tbody></table>`:
      empty(t('没有符合这些条件的模型','No matching models'));
    write();
  }
  function details(rows) {
    const names=rows.map(r=>r.name);
    const sections=[[t('机构','Provider'),r=>r.company],[labels.license,r=>r.license],[t('价格来源','Price provider'),r=>r.provider||'—'],['Model ID',r=>r.modelId||'—'],
      [labels.input+' / 1M',r=>priceOf(r.input)],[labels.output+' / 1M',r=>priceOf(r.output)],
      [labels.cost,r=>priceOf(cost(r))],[labels.context,r=>context(r.context)],
      ...data.axes.map(a=>[axisLabel(a),r=>{const s=r.scores[a.id];return s?'#'+s.rank+' · '+s.score:'—';}]),
      [t('当前维度评分区间','Score interval'),r=>{const s=r.scores[axis.id];return s?s.low+'–'+s.high:'—';}]];
    modal(rows.length>1?t('模型对比','Model comparison'):rows[0].name,`${rows.length===1&&rateKey(rows[0])?'<section class="rate-panel"></section>':''}<div class="scroll-table"><table class="model-comparison">
      <thead><tr><th>${t('指标','Metric')}</th>${names.map(n=>'<th>'+e(n)+'</th>').join('')}</tr></thead>
      <tbody>${sections.map(([name,fn])=>`<tr><th>${e(name)}</th>${rows.map(r=>`<td>${e(fn(r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p>${t('估算用量','Estimate')} · ${input.toLocaleString('en-US')} + ${output.toLocaleString('en-US')} tokens</p>
      ${rows.length===1?`<a class="accent" href="${url('all',{q:rows[0].company})}">${t('查看相关动态','Related news')} ${icon('right',14)}</a>`:''}
      ${credit(data)}`,'model-modal');
    if(rows.length===1&&rateKey(rows[0]))void drawPricePanel($('#modal .rate-panel'),rows[0],data);
  }
  steps('[data-prices]',b=>priceDialog(models.find(r=>r.key===b.dataset.prices),data));
  steps('[data-manage-rates]',managePriceAlerts);
  steps('[data-method]',()=>modal(t('排序与价格','Ranking and prices'),`<p>${t('各维度选取 LMArena 对应评测排名前 50 的配置。同一模型的不同推理档位可能分别入榜。名次以该维度发布值为准，筛选或排序不会改写名次。','The top 50 configurations per LMArena category are included. Multiple reasoning settings may appear. Original ranks stay fixed while sorting.')}</p>
    <p>${t('价格按 Models.dev 可对应的模型和提供方匹配。输入和输出分别乘以每百万 Token 单价后相加。切换到价格页可按自己的用量和汇率计算。','Public provider prices from Models.dev are multiplied by input and output usage. Edit usage and exchange rate on the pricing tab.')}</p>
    <p>${t('斩杀线连接每个预算下评分最高的模型。缺少报价的配置不参与。相近分数可能处于同一置信区间。','The frontier joins the highest scoring model at each price. Unpriced configurations are excluded. Score intervals may overlap.')}</p>${credit(data)}`));
  steps('[data-view]',b=>{mode=b.dataset.view;sort=mode==='rank'?'rank':'cost';dir=1;draw();});
  steps('[data-sort]',b=>{const key=b.dataset.sort;dir=key===sort?-dir:['score','votes','context'].includes(key)?-1:1;sort=key;draw();});
  steps('[data-model]',b=>details(models.filter(r=>r.key===b.dataset.model)));
  steps('[data-model-save]',b=>{const saved=toggle('models',b.dataset.modelSave);b.setAttribute('aria-pressed',String(saved));if(filter==='saved')draw();});
  steps('[data-choice]',b=>showChoice(b.dataset.choice));
  $('#graph').onkeydown=ev=>{if(ev.target.matches('circle')&&['Enter',' '].includes(ev.key)){ev.preventDefault();showChoice(ev.target.dataset.choice);}};
  steps('[data-compare]',b=>{
    const key=b.dataset.compare;
    if(compare.has(key))compare.delete(key);
    else if(compare.size===4){b.checked=false;return toast(t('最多对比 4 个模型','Choose up to 4 models'));}
    else compare.add(key);
    const box=$('input[data-compare="'+key+'"]');if(box)box.checked=compare.has(key);
    compareBar();write();
  });
  steps('[data-compare-now]',()=>details(models.filter(r=>compare.has(r.key))));
  steps('[data-clear-compare]',()=>{compare.clear();draw();});
  steps('[data-defaults]',()=>{
    $('#input').value=axis.id==='coding'?5000000:1000000;$('#output').value=axis.id==='coding'?500000:250000;
    $('#rate').value='0';recalc();
  });
  const recalc=()=>{
    input=finite($('#input').value,0);output=finite($('#output').value,0);rate=finite($('#rate').value,0);
    put('rate',rate);draw();
  };
  $('#calculator').oninput=recalc;
  $('#query').oninput=ev=>{q=ev.target.value;draw();};
  $('#company').onchange=ev=>{company=ev.target.value;draw();};
  $('#filter').onchange=ev=>{filter=ev.target.value;draw();};
  $('#clear-rank').onclick=()=>{q=filter=company='';$('#query').value=$('#filter').value=$('#company').value='';draw();};
  $('#rank-export').onclick=()=>{
    const header=['Axis','Date','Rank','Name','Company','Score','Votes','Context','Input USD/M','Output USD/M','Cost USD','Input tokens','Output tokens','Source','Credit','License'];
    download('ainews-'+axis.id+'.csv',csv([header,...sorted.map(r=>[axis.id,axis.date,r.rank,r.name,r.company,r.score,r.votes,r.context,r.input,r.output,r.cost,input,output,data.source,data.credit,data.license])]),'text/csv;charset=utf-8');
  };
  shareData(()=>({title:axisLabel(axis)+' · '+title(page),text:sorted.slice(0,5).map(r=>'#'+r.rank+' '+r.name+' · '+r.score).join('\n')+'\n'+data.credit}));
  draw();
  const target=params.get('prices');
  if(target){
    const match=models.find(m=>rateKey(m)===target);
    if(match)priceDialog(match,data);
    else managePriceAlerts();
  }
}
