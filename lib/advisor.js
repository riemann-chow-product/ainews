import { rateKey, validPair } from './rates.js';
import { modelCost } from './cost.js';

export const taskAxes={coding:['coding'],writing:['creative_writing'],reasoning:['math','hard_prompts']};
export const auxiliaryAxes=[...new Set(Object.values(taskAxes).flat())].filter(a=>a!=='coding');
export const entryKey=m=>JSON.stringify([m.organization,m.name]);

export function recommend(models,{task,input,output,budget,priority='quality'}){
  const axes=Object.hasOwn(taskAxes,task)?taskAxes[task]:null;
  if(!axes||![input,output,budget].every(n=>Number.isFinite(n)&&n>=0)||input+output===0)return [];
  const unique=new Map();
  for(const model of models){
    const id=rateKey(model);
    if(!id||!validPair([model.input,model.output]))continue;
    const ranks=axes.map(axis=>axis==='coding'?model.scores?.coding?.rank:model.taskRanks?.[axis]);
    if(!ranks.every(rank=>Number.isInteger(rank)&&rank>0))continue;
    const cost=modelCost(model,input,output);
    if(cost===null||cost>budget+1e-9)continue;
    const rank=ranks.reduce((a,b)=>a+b,0)/ranks.length;
    const choice={...model,id,ranks,rank,cost};
    const prior=unique.get(id);
    if(!prior||prior.rank>rank||rank===prior.rank&&cost<prior.cost)unique.set(id,choice);
  }
  const compare=priority==='cost'?(a,b)=>a.cost-b.cost||a.rank-b.rank:(a,b)=>a.rank-b.rank||a.cost-b.cost;
  return [...unique.values()].sort((a,b)=>compare(a,b)||a.id.localeCompare(b.id));
}
