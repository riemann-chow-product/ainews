import { api } from './api.js';
import { agentGuide } from './discovery.js';
import { sourcesById } from '../lib/catalog.js';
import { products } from '../lib/resets.js';
import { beijing } from '../lib/time.js';

const clean=value=>String(value??'').replace(/\s+/g,' ').replace(/([\\\x60*_{}[\]()#+!|<>])/g,'\\$1').trim();
const url=value=>encodeURI(value).replaceAll('(','%28').replaceAll(')','%29').replaceAll('%25','%');
const link=(label,href)=>'['+clean(label)+']('+url(href)+')';
const news=row=>[
  '## '+link(row.title,row.url),
  (row.day||'')+' · '+clean(row.publisher||sourcesById[row.source]?.name),
  clean(row.summary)
].filter(Boolean).join('\n\n');
const label={latest:'最新精选',search:'搜索',hot:'热点榜',daily:'日报',weekly:'周报',monthly:'月报',
  topic:'主题',story:'事件',item:'文章',leaderboard:'模型榜','free-tokens':'免费额度'};
const resources={latest:'featured',search:'all',hot:'hot','hot-topics':'hot',daily:'daily',weekly:'weekly',monthly:'monthly',
  topic:'topics',story:'stories',item:'items',leaderboard:'leaderboard','free-tokens':'free-tokens'};
for(const p of products){
  resources[p.route+'s']=p.route+'s';
  label[p.route+'s']=p.name+' 额度重置记录';
}

export async function markdown(name, input, env, ctx) {
  if(!name)return agentGuide;
  if(!Object.hasOwn(resources,name))return null;
  const params=new URLSearchParams(input);
  if(!params.has('limit'))params.set('limit','10');
  const id=params.get('id');
  if(['topic','item','story'].includes(name)&&!/^[a-z0-9-]{1,80}$/.test(id||''))return null;
  const path=resources[name]+(name==='topic'?'/'+id:'');
  const data=await api(path,params,env,ctx);
  if(!data)return null;
  const lines=['# AINEWS · '+(label[name]||label.hot)];
  if(data.checkedAt)lines.push('核对时间 '+beijing(data.checkedAt)+' GMT+8');
  if(data.stale)lines.push('上游暂时不可用，以下为缓存数据。');
  if(data.events){
    const kinds={credit:'发放重置卡',reset:'自动重置',forecast:'预告',unknown:'方式待确认',boost:'额度提升',change:'限额调整'};
    const n=Math.min(100,Math.max(1,Number(params.get('limit'))||10));
    for(const row of data.events.slice(0,n)){
      lines.push('## '+row.date+' '+(row.time||'')+' · '+(kinds[row.kind]||'变更'));
      lines.push(clean(row.note||row.scope||row.sources[0]?.excerpt));
      lines.push(row.sources.map(s=>link(s.author,s.url)).join(' · '));
    }
  }else if(data.axes){
    const axis=data.axes.find(a=>a.id===params.get('axis'))||data.axes[0];
    lines.push('Arena · '+clean(axis.name||axis.id)+' · 每百万 Token 的美元价格');
    for(const m of data.models.filter(m=>m.scores[axis.id]).sort((a,b)=>a.scores[axis.id].rank-b.scores[axis.id].rank).slice(0,50)){
      const score=m.scores[axis.id];
      lines.push('- '+score.rank+' · '+clean(m.name)+' · '+score.score+' · 输入 '+(m.input??'—')+' / 输出 '+(m.output??'—'));
    }
    lines.push('来源 [LMArena](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · 经筛选与排序 · [Models.dev](https://models.dev/)');
  }else if(data.offers){
    for(const o of data.offers)lines.push('- '+link(o.name,o.url)+' · '+clean(o.amount)+' · '+clean(o.description));
  }else if(data.stories){
    for(const s of data.stories)lines.push(news(s.main)+'\n\n'+s.providers+' 个来源 · '+s.items.length+' 篇报道');
  }else{
    if(data.key)lines.push(data.key+' · '+data.total+' 条动态 · '+data.sources+' 个来源');
    if(data.name)lines.push(clean(data.name));
    const rows=data.picks||data.entries||data.items||(data.title?[data]:[]);
    lines.push(...rows.map(news));
    if(!rows.length)lines.push('没有符合条件的记录。');
  }
  return lines.filter(Boolean).join('\n\n')+'\n';
}
