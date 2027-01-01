import { parquetReadObjects } from 'hyparquet';
import { decompress } from 'fzstd';
import initial from '../data/leaderboard.json' with { type:'json' };

import { auxiliaryAxes } from '../lib/advisor.js';

export const axes = initial.axes;
const configs = [...new Set(axes.map(a=>a.config))];
const names = Object.fromEntries(initial.models.map(m=>[m.organization,m.company]));
const money = s => typeof s==='number' && Number.isFinite(s) && s>=0;
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g,'');
const round = n=>Math.round(Number(n)*10)/10;

export function price(name, org, providers) {
  const provider = {moonshot:'moonshotai',zhipu:'zai'}[org] ?? org;
  const clean = norm(name.replace(/\s*\((?:high|xhigh|max|medium|minimal|low|thinking|reasoning|high, 32k)(?:, \d{8})?\)$/i,''));
  const matches = Object.values(providers[provider]?.models || {}).filter(m=>
    [norm(m.id),norm(m.name)].includes(clean) && m.status!=='deprecated' && money(m.cost?.input) && money(m.cost?.output));
  if (matches.length!==1) return {provider:null,modelId:null,input:null,output:null,context:null};
  const m=matches[0];
  return {provider,modelId:m.id,input:m.cost.input,output:m.cost.output,context:m.limit?.context ?? null};
}

export async function readRanks(file, config) {
  const selected=axes.filter(a=>a.config===config);
  if(config==='text_style_control')selected.push(...auxiliaryAxes.map(id=>({id,category:id})));
  if(!selected.length || file.byteLength>4_000_000) throw Error('Invalid ranking dataset');
  const rows = await parquetReadObjects({file,compressors:{ZSTD:decompress},
    columns:['model_name','organization','license','category','rank','rating','rating_lower','rating_upper','vote_count','leaderboard_publish_date']});
  const result=[];
  for(const axis of selected) {
    const subset=rows.filter(row=>row.category===axis.category && row.rank<=70 && row.rank>0);
    if (subset.length<10) throw Error('Not enough rows for '+axis.id);
    for(const r of subset) result.push({id:axis.id,date:String(r.leaderboard_publish_date),name:r.model_name,org:r.organization,
      license:r.license,score:{rank:Number(r.rank),score:round(r.rating),votes:Number(r.vote_count),low:round(r.rating_lower),high:round(r.rating_upper)}});
  }
  return result;
}

export async function refreshRanking(fetcher=fetch) {
  const rows=[], models=new Map();
  const dates={},tasks=new Map();
  for (const config of configs) {
    const res=await fetcher(initial.source+'/resolve/main/'+config+'/latest-00000-of-00001.parquet',{signal:AbortSignal.timeout(12000)});
    if (!res.ok) throw Error('Arena HTTP '+res.status);
    rows.push(...await readRanks(await res.arrayBuffer(),config));
  }
  const prices=await fetcher(initial.pricingSource,{signal:AbortSignal.timeout(15000)});
  if (!prices.ok) throw Error('Price HTTP '+prices.status);
  const providers=await prices.json();
  for(const row of rows) {
    const key=row.name+':'+row.org;
    if(auxiliaryAxes.includes(row.id)){
      if(!tasks.has(key))tasks.set(key,{});
      const ranks=tasks.get(key);
      ranks[row.id]=Math.min(ranks[row.id]||Infinity,row.score.rank);
      dates[row.id]=row.date;
      continue;
    }
    if (!models.has(key)) models.set(key,{name:row.name,organization:row.org,license:row.license,company:names[row.org]||row.org,
      scores:{},...price(row.name,row.org,providers)});
    const scores=models.get(key).scores;
    if(!scores[row.id] || scores[row.id].votes<row.score.votes) scores[row.id]=row.score;
    dates[row.id]=row.date;
  }
  for(const [key,model] of models)model.taskRanks=tasks.get(key)||{};
  return {...initial,taskDate:dates.creative_writing,axes:axes.map(axis=>({...axis,date:dates[axis.id]})),asOf:new Date().toISOString().slice(0,10),models:[...models.values()]};
}
