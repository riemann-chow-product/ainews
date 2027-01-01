import { roundup } from './context.js';
import { topics, sourcesById } from './catalog.js';
import { dayOf, periodOf, DAY } from './time.js';

export const isOfficial = item => ['official','release'].includes(sourcesById[item.source]?.type);
const tagTest = /(?:人工智慧|機器學習|大語言模型|機器人|輝達|晶片|\bai\b|AI[技术工具大模信助应时驱产视芯生图算系服发创编代公产业功机软硬研平]|\bLLMs?\b|智能体|人工智能|大模型|语言模型|推理模型|机器学习|智驾|具身|自动驾驶|神经网络|生成式|文生图|深度学习|算力|大语言|多模态|人形机器人|智能眼镜|数字人|深度伪造|训练数据|神经科学|人工通用智能|AGI\b|OpenAI|Anthropic|Codex|ChatGPT|Claude|Gemini|DeepMind|DeepSeek|Kimi|Grok|Minimax|Qwen|豆包|千问|通义|腾讯混元|百度文心|智谱|英伟达|NVIDIA|模型训练|图像生成|视频生成)/i;
const categoryRules = [
  ['论文', /研究表明|研究论文|论文|预印本|arxiv|research paper|dataset|benchmark|学术|实验表明|评测/i],
  ['教程',/方法|指南|实战|工作流|搭建|教程|上手|入门|经验|[从如何]零|how (to|we|i)|tutorial|guide|build (with|an?)|hands.on|walkthrough|getting started/i],
  ['观点',/访谈|圆桌|观点|评论|观察|为什么|深度丨|我的|谈论|我为什么|启示|答记者|问答|opinion|why |lessons|thoughts|interview/i],
  ['行业',/融资|芯片|估值|收入|人事|辞职|离职|裁员|合作|收购|战略|产业|监管|投资|商业|财报|政策|安全|法律|法案|股价|企业|公司|披露|收盘|funding|raised? |billion|partners|safety|policy|privacy|invest|valuation|indepe[n]dent|data center|lawsuit/i],
  ['模型',/LLM|模型|开源|权重|扩散|训练|推理|model[s]?\b|reasoning|GPT[- ]?\d|Claude \d|Gemini \d|Qwen|GLM-|Llama|DeepSeek|Mistral|fine.tuning|Transformer/i]
];

export function cleanURL(value) {
  try {
    const url = new URL(String(value));
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.href.length > 1800) return '';
    for (const k of [...url.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/i.test(k)) url.searchParams.delete(k);
    return url.href;
  } catch { return ''; }
}

export function itemKey(str) {
  let a = 0, b = 5381;
  for (const c of str) {
    a = (Math.imul(31, a) + c.codePointAt(0)) >>> 0;
    b = (Math.imul(33, b) ^ c.codePointAt(0)) >>> 0;
  }
  return a.toString(36) + '-' + b.toString(36);
}

export function tidySummary(value) {
  const text=String(value||'').replace(/<\/?[a-z][\w:.-]*(?:\s[^>]*)?(?:>|$)/gi,' ')
    .replace(/(?:&lt;|<)(?:span|img|div|a|p)\b.*$/i,'')
    .replace(/^(?:本文来自微信公众号|本文来源)[：:][^。]*?(?:。|$)/,'')
    .replace(/^arXiv:\S+\s+Announce Type:.+?Abstract:\s*/i,'')
    .replace(/^(?:【[^】]{1,12}】\s*)?(?:阅读全文|read more|continue reading)\s*$/i,'')
    .replace(/\s+/g,' ').trim();
  return text.length<6?'':text;
}

export function tagsFor(source,title) {
  const main=['official','release'].includes(source?.type);
  const text=(main?source.name+' ':'')+title;
  return topics.filter(t=>t.pattern.test(text)).map(t=>t.id);
}
export function classify(source, input, now = Date.now()) {
  const title = input.title?.trim()?.replace(/\s+/g, ' ')?.slice(0,260);
  const url = cleanURL(input.url);
  const time = Date.parse(input.published);
  if (!title || !url || !Number.isFinite(time) || time > now + 3_600_000 || time < Date.UTC(2015,0)) return null;
  if (/gpkpriv_|内部测试|勿发|测试数据专用|^placeholder$/i.test(title)) return null;
  const { type, id } = source;
  if (type === 'zh' && !tagTest.test(title)) return null;
  if (type === 'community' && !tagTest.test(title)) return null;
  const scoreBase = {preprint:51,paper:59,official:76,release:68,zh:55,community:34,media:59,developer:44}[type] ?? 45;
  const tags = tagsFor(source,title);
  const category = ['paper','preprint'].includes(type) ? '论文' : type === 'release' ? '产品'
    : categoryRules.find(([,re])=>re.test(title))?.[0] || (type === 'developer' ? '教程' : '产品');
  const votes = Math.max(0, Math.trunc(Number(input.votes) || 0));
  const comments = Math.max(0, Math.trunc(Number(input.comments) || 0));
  const score = Math.min(99, scoreBase + Math.min(10, tags.length * 2)
    + (/发布|首发|开源|推出|上线|宣布|开放|release|launch|introducing|open.source|\d+\.\d+/i.test(title) ? 8 : 0)
    + Math.min(26, Math.round(Math.log2(1+votes+comments)*3)));
  const summary=tidySummary(input.summary);
  return {id:itemKey(url),source:id,title,url,time,day:dayOf(time),tags,category,score,
    ...(summary && summary!==title ? {summary} : {}),
    ...(votes ? {votes} : {}), ...(comments ? {comments} : {})};
}

export function deduplicate(rows) {
  const fresh = new Map();
  for (const item of rows) {
    if (!item?.id) continue;
    const prior = fresh.get(item.id);
    if (!prior || prior.score < item.score) fresh.set(item.id,item);
  }
  return Array.from(fresh.values()).sort((a,b)=>b.time-a.time || b.score-a.score);
}

export function filterNews(rows, filters = {}) {
  const words = (filters.q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(item => {
    if (filters.pick && item.score < 68) return false;
    if (filters.first && !isOfficial(item)) return false;
    if (filters.min && item.score < filters.min) return false;
    if (filters.category && item.category !== filters.category) return false;
    if (filters.source && item.source !== filters.source) return false;
    if (filters.date && item.day !== filters.date) return false;
    if (filters.since && item.day < filters.since) return false;
    if (filters.until && item.day > filters.until) return false;
    if (filters.tags?.length && !filters.tags.some(k=>item.tags.includes(k))) return false;
    if (!words.length) return true;
    const text = [item.title, item.summary, sourcesById[item.source]?.name, item.category, ...item.tags].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
}

const concepts = [
  ['release',/发布|推出|上线|首发|更新|launch|introducing|release|introduces?|rolls? out/i],
  ['funding',/融资|估值|投资|raises? |funding|valuation/i], ['partnership',/合作|联手|partnership|partners with/i],
  ['policy',/政策|监管|regulat|法案|版权|copyright|隐私|privacy|法律|法院|起诉|lawsuit/i],
  ['incident',/失窃|盗取|盗窃|被盗|入侵|调查|窃取|窃密|stolen|breach|theft|leak|attacker|hackers/i],
  ['adoption',/用户数|下载量|DAU|MAU|增长|monthly active|growth/i],
  ['open',/开源|open.source|open.weights/i], ['change',/取消|下线|移除|道歉|remove|stopping|apolog/i]
];
const signals=[
  ['training',/训练|train(?:ed|ing)?\b/i],['price',/价格|降价|涨价|pric(?:e|ing)/i],
  ['privacy',/隐私|privacy/i],['law',/起诉|诉讼|sues?\b|lawsuit/i],
  ['suspend',/暂停|中止|suspend/i],['theft',/盗|窃|stole|theft/i],
  ['code',/代码|\bcode\b/i],['inference',/推理|inference/i],
  ['acquire',/收购|acquir|acquisition/i],['data',/数据|\bdata\b/i]
];
const aliases=[[/谷歌/g,'google'],[/英伟达|辉达/g,'nvidia'],[/亚马逊/g,'amazon'],[/马斯克/g,'musk'],[/微软/g,'microsoft'],[/阿里巴巴/g,'alibaba'],[/字节跳动/g,'bytedance']];
const products=/openai|anthropic|spacex|claude|chatgpt|gemini|deepseek|grok|qwen|google|nvidia|microsoft|amazon|bedrock|musk|codex|meta\b|alibaba|bytedance|gpt(?=[- .0-9])/gi;
const noise=new Set(['the','for','from','and','with','into','its','new','this','how','about','using','your','now','模型','发布','人工','智能','大模','正式']);
function signature(item) {
  const title=aliases.reduce((text,[re,value])=>text.replace(re,' '+value+' '),item.title.normalize('NFKC').toLowerCase());
  const words=title.match(/[a-z][a-z0-9+.-]{2,}|[\u4e00-\u9fff]+|\b\d{1,3}\.\d+\b/g)||[];
  const pairs=words.flatMap(w=>/^[\u4e00-\u9fff]/.test(w)?Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2)):[w.replace(/\.$/,'')]).filter(w=>!noise.has(w));
  return {
    roundup:roundup(item.title),
    key:title.replace(/[^\p{L}\p{N}]+/gu,''),
    terms:new Set(pairs),names:new Set(title.match(products)||[]),
    versions:new Set(title.match(/\b\d+\.\d+\b/g)||[]),
    events:new Set([...concepts,...signals].filter(([,re])=>re.test(title)).map(([name])=>name))
  };
}
function shared(a,b){
  let n=0;
  for(const key of a)if(b.has(key))n++;
  return n;
}
function overlap(a,b) {
  if(a.key===b.key&&a.key.length>=6)return true;
  if(a.roundup||b.roundup)return false;
  const names=shared(a.names,b.names),version=shared(a.versions,b.versions);
  if(a.versions.size&&b.versions.size&&!version)return false;
  if(a.names.size&&b.names.size&&!names)return false;
  const event=shared(a.events,b.events);
  if(names&&version&&event)return true;
  if(names>=2&&event&&names>=Math.min(a.names.size,b.names.size))return true;
  if(names&&event>=2&&names===Math.max(a.names.size,b.names.size))return true;
  const common=shared(a.terms,b.terms);
  return common>=3&&common/Math.max(4,Math.min(a.terms.size,b.terms.size))>=.6;
}

// Compare only likely neighbours and always compare with the lead. An
// incidental overlap in a secondary story cannot chain unrelated events.
export function groupCoverage(rows){
  const groups=[],index=new Map();
  for(const item of rows){
    const sig=signature(item);
    const keys=[...sig.names,...sig.terms,'='+sig.key];
    const nearby=new Set();
    for(const key of keys)for(const group of index.get(key)||[]){
      if(Math.abs(group.items[0].time-item.time)<=3*DAY)nearby.add(group);
    }
    const match=[...nearby].find(g=>overlap(sig,g.sig));
    if(match){match.items.push(item);continue;}
    const group={sig,items:[item]};
    groups.push(group);
    for(const key of new Set(keys)){
      if(!index.has(key))index.set(key,[]);
      index.get(key).push(group);
    }
  }
  return groups.map(g=>g.items);
}

// Rank clusters from independent coverage, public reactions, source quality and age.
export function stories(rows, now = Date.now(), hours = 48, cap = 380) {
  const pool = rows.filter(row=>row.time<=now && now-row.time<=hours*3600000).slice(0,cap);
  return groupCoverage(pool).map(items=>{
    const main = [...items].sort((a,b)=>b.score-a.score)[0];
    const latest = new Map();
    for(const row of items)if(!latest.has(row.source))latest.set(row.source,row);
    const providers=latest.size;
    const heat=Math.max(1,Math.round([...latest.values()].reduce((sum,row)=>{
      const engagement=Math.min(25,3*Math.log2(1+(row.votes||0)+(row.comments||0)));
      return sum+(row.score+engagement)*Math.pow(.5,Math.max(0,now-row.time)/DAY);
    },0)));
    return {id:main.id,main,items,providers,heat};
  }).sort((a,b)=>b.heat-a.heat);
}

export function storyArchive(rows,now=Date.now()){
  return stories(rows,now,Infinity,rows.length).filter(g=>g.providers>1)
    .sort((a,b)=>b.items[0].time-a.items[0].time);
}

export function digest(rows, period, key) {
  const inRange = rows.filter(item=>periodOf(item.day,period)===key);
  const ordered = inRange.slice().sort((a,b)=>b.score-a.score || b.time-a.time);
  const sources = new Set();
  const top = ordered.filter(item=>{
    if (sources.has(item.source)) return false;
    sources.add(item.source);
    return true;
  });
  const picks = [...top.slice(0,6), ...ordered.filter(item=>!top.slice(0,6).includes(item))].slice(0,period==='daily'?12:24);
  const sections = Object.groupBy(picks,item=>item.category);
  return {period,key,total:inRange.length,sources:sources.size,top:picks[0],sections,picks};
}
