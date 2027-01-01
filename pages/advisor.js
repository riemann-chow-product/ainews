import { $, $$, e, t, title, page, url, params, stateURL, icon, seed, api, mount, heading, pill, option, empty, external } from '../lib/ui.js';
import { price } from '../lib/cost.js';
import { entryKey, taskAxes, recommend } from '../lib/advisor.js';
import { shareData } from '../lib/share.js';
import { priceDialog } from './prices.js';

const names={coding:t('编程','Coding'),writing:t('写作','Writing'),reasoning:t('推理','Reasoning')};
const labels={coding:t('编程','Coding'),creative_writing:t('创意写作','Creative writing'),math:t('数学','Math'),hard_prompts:t('高难度问题','Hard prompts')};
const input=(key,label,defaultValue,step=1)=>{
  const value=params.get(key);
  const count=value&&Number.isFinite(+value)&&+value>=0&&+value<=1e10?+value:defaultValue;
  return `<label>${label}<input type="number" required min="0" max="10000000000" step="${step}" value="${count}" name="${key}"></label>`;
};

export async function advisorPage(){
  const saved=seed('leaderboard');
  const ranks=seed('task-ranks');
  const [data,extra]=await Promise.all([
    api('/api/v1/leaderboard',6000).then(x=>x.models?.length?x:saved).catch(()=>saved),ranks,saved
  ]);
  const models=data.models.map(m=>({...m,taskRanks:data.taskDate?m.taskRanks:extra.tasks[entryKey(m)]}));
  const codingDate=data.axes.find(a=>a.id==='coding')?.date;
  let task=Object.hasOwn(names,params.get('task'))?params.get('task'):'coding';
  mount(heading(title(page),t('按任务、预计用量和预算筛选有公开报价的模型。','Find priced models for your task, usage and budget.'))+
    `<div class="advisor-layout">
      <form class="form paper advisor-form">
        <h2>${t('使用场景','Your task')}</h2>
        <div class="pills">${Object.entries(names).map(([id,name])=>pill('task',id,name,id===task)).join('')}</div>
        ${input('budget',t('总预算（美元）','Total budget (USD)'),10,'any')}
        <div class="fields">${input('input',t('输入 Token','Input tokens'),1000000)}${input('output',t('输出 Token','Output tokens'),250000)}</div>
        <label>${t('排序偏好','Order by')}<select name="priority">
          ${option('quality',t('任务排名优先','Task rank'),params.get('priority'))}
          ${option('cost',t('费用最低优先','Lowest cost'),params.get('priority'))}
        </select></label>
        <p class="meta">${t('估算按基础输入和输出价计算，不含缓存折扣、工具费或长上下文溢价。请填同一周期的总预算与用量。','Enter budget and volume for the same period. Base input and output rates only, before caching, tools or long-context fees.')}</p>
        <a href="${url('leaderboard',{view:'price'})}" class="muted-link">${icon('ranking',16)}${t('查看完整模型榜','View model leaderboard')}${icon('right',14)}</a>
      </form>
      <section class="paper advisor-results" aria-live="polite"></section>
    </div><div class="credits">${external(data.source,'© LMArena')} · ${external(data.license,'CC BY 4.0')} · ${t('按任务筛选、去重和排序','Filtered, deduplicated and ranked')} · ${external(data.pricingSource,'Models.dev')} · ${external(data.pricingLicense,'MIT')}</div>`);
  const form=$('.advisor-form'),results=$('.advisor-results');
  let list=[];
  function draw(){
    const {input,output,budget,priority}=Object.fromEntries(new FormData(form));
    if(!form.checkValidity()||+input+ +output===0){
      results.innerHTML=empty(t('请填写有效预算，输入和输出用量至少一项大于 0。','Enter a valid budget and a positive token volume.'));
      return;
    }
    const options={task,input:+input,output:+output,budget:+budget,priority};
    stateURL(options);
    list=recommend(models,options);
    const dates=task==='coding'?codingDate:data.taskDate||extra.date;
    const context=task==='reasoning'?t('以数学和高难度问题两项排名的平均值衡量推理表现。','Reasoning uses the mean of math and hard-prompt ranks.'):
      t('依据 LMArena 的'+labels[taskAxes[task][0]]+'排名。','Based on the LMArena '+labels[taskAxes[task][0]]+' rankings.');
    const top=list.slice(0,5);
    const cheapest=!list.length?recommend(models,{...options,budget:1e12,priority:'cost'})[0]:null;
    const none=cheapest?t('预算内暂无匹配。当前用量最低约需 ','No results. This workload starts at ')+price(cheapest.cost):t('暂无同时具备报价和评测的模型。','No models with both pricing and ratings.');
    results.innerHTML=`<header><h2>${names[task]} · ${list.length} ${t('个模型符合预算','models within budget')}</h2>
      <p class="meta">${context} ${t('同模型只保留排名最高的配置。','Best configuration per model.')} ${e(dates)}</p></header>
      ${top.length?top.map((row,i)=>`<article class="advisor-row">
        <span class="advisor-place">${String(i+1).padStart(2,'0')}</span>
        <div><h3><button data-result="${i}">${e(row.name)}</button></h3>
          <p>${e(row.company)} · ${taskAxes[task].map((axis,j)=>labels[axis]+' #'+row.ranks[j]).join(' · ')}</p>
          <p class="meta">${t('每百万 Token 输入 / 输出','Per 1M input / output')} · ${price(row.input)} / ${price(row.output)}</p></div>
        <div class="advisor-cost"><strong>${price(row.cost)}</strong><span>${t('预计余额 ','Remaining ')}${price(Math.max(0,+budget-row.cost))}</span>
          <button class="muted-link" data-result="${i}">${t('历史价格','History')}${icon('right',14)}</button></div>
      </article>`).join(''):empty(none)}
      <footer class="meta">${t('仅纳入有可靠报价与所选分项排名的配置。预算筛选不代表服务可用或保证实际效果。','Only priced models with the required ratings are eligible. Availability and actual results may differ.')}
      ${t('报价日期','Rates as of')} ${e(data.asOf)}</footer>`;
    shareData(()=>({title:title(page)+' · '+names[task],text:top.map(r=>r.name+' · '+price(r.cost)).join('\n')||none}));
  }
  for(const b of $$('[data-task]',form)){
    b.type='button';
    b.onclick=()=>{
      task=b.dataset.task;
      for(const other of $$('[data-task]',form))other.setAttribute('aria-pressed',String(other===b));
      draw();
    };
  }
  form.oninput=draw;
  form.onsubmit=ev=>{ev.preventDefault();draw();};
  results.onclick=ev=>{
    const b=ev.target.closest('[data-result]');
    if(b)priceDialog(list[Number(b.dataset.result)],data);
  };
  draw();
}
