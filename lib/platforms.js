// Official public status pages only. Google reports incidents, not an uptime signal.
export const platforms=[
  {id:'openai',name:'OpenAI',url:'https://status.openai.com',scope:'ChatGPT · API · Codex'},
  {id:'claude',name:'Claude',url:'https://status.claude.com',scope:'Claude · Code · API'},
  {id:'google',name:'Google Cloud',url:'https://status.cloud.google.com',scope:'Vertex AI · Gemini'},
  {id:'deepseek',name:'DeepSeek',url:'https://status.deepseek.com',scope:'Chat · API'},
  {id:'github',name:'GitHub Copilot',url:'https://www.githubstatus.com',scope:'Copilot · AI Models'},
  {id:'mistral',name:'Mistral AI',url:'https://status.mistral.ai',scope:'API · Le Chat'}
];

const parseDate=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?Date.parse(s):null;
const title=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,200);
const validID=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
export const isCurrent=item=>!!item?.checkedAt&&!item.stale&&Date.now()-item.checkedAt<=15*60000;
export const closed=record=>record.state==='resolved';

function incident(site,event){
  const google=site.id==='google';
  const name=title(google?event.external_desc:event.name);
  if(!name||!validID(event.id))return null;
  if(google&&!/gemini|vertex ai/i.test([name,event.service_name,...(event.affected_products||[]).map(p=>p.title)].join(' ')))return null;
  if(site.id==='github'&&!/copilot/i.test([name,...(event.components||[]).map(p=>p.name)].join(' ')))return null;
  const stamps=(event.incident_updates||[]).map(r=>parseDate(r.display_at)).filter(Boolean);
  const start=parseDate(event.started_at||event.begin)||(stamps.length?Math.min(...stamps):null);
  const end=parseDate(event.resolved_at||event.end);
  const reported=parseDate(event.created_at||event.created)||start;
  const last=parseDate(event.updated_at||event.modified)||end||reported;
  if(!last)return null;
  const done=!!end||['resolved','postmortem'].includes(event.status);
  return {id:event.id,name,state:done?'resolved':['identified','monitoring','investigating'].includes(event.status)?event.status:'reported',
    start:start&&(!end||start<=end)?start:null,end,reported,last,url:site.url+'/incidents/'+event.id};
}

export function normalizeStatus(site,summary,history){
  const google=site.id==='google';
  const raw=google?history:history?.incidents;
  const hasHistory=Array.isArray(raw);
  const unique=new Map();
  for(const row of [...(hasHistory?raw:[]),...(summary?.incidents||[])]){
    const current=incident(site,row);
    if(current&&(!unique.has(current.id)||unique.get(current.id).last<current.last))unique.set(current.id,current);
  }
  const records=[...unique.values()].sort((a,b)=>Number(closed(a))-Number(closed(b))||b.last-a.last).slice(0,15);
  const active=records.filter(e=>!closed(e));
  let state='unknown';
  if(google&&hasHistory)state=active.length?'disruption':'unreported';
  else if(site.id==='github'){
    const parts=summary?.components?.filter(x=>/copilot/i.test(x.name))||[];
    if(parts.length){
      if(parts.some(x=>x.status==='major_outage'))state='outage';
      else if(parts.some(x=>['partial_outage','degraded_performance'].includes(x.status)))state='disruption';
      else if(parts.some(x=>x.status==='under_maintenance'))state='maintenance';
      else if(parts.every(x=>x.status==='operational'))state='normal';
    }
  }else{
    state=new Map([['none','normal'],['minor','disruption'],['major','disruption'],['critical','outage'],['maintenance','maintenance']]).get(summary?.status?.indicator)||'unknown';
  }
  if(active.length&&(state==='normal'||state==='unknown'))state='disruption';
  if(state==='unknown'&&!hasHistory)throw Error('No status report for '+site.id);
  return {id:site.id,state,records,hasHistory};
}

// Some status providers only publish a human-readable service summary.
export function publicSummary(html){
  const text=html.replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  if(!/deepseek/i.test(text))throw Error('Unexpected status page');
  const healthy=/Everything is running smoothly|All systems are operating as expected|All Systems Operational/i.test(text);
  if(!healthy)throw Error('No explicit all-clear on the public page');
  return {status:{indicator:'none'}};
}

export async function loadPlatform(site,fetcher=fetch){
  const load=async path=>{
    const response=await fetcher(site.url+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(6500)});
    if(!response.ok)throw Error('Status provider HTTP '+response.status);
    return response.json();
  };
  let [summary,history]=site.id==='google'?[null,await load('/incidents.json')]:
    await Promise.all(['/api/v2/summary.json','/api/v2/incidents.json'].map(path=>load(path).catch(()=>null)));
  if(site.id==='deepseek'&&!summary?.status){
    try{
      const response=await fetcher(site.url+'/',{headers:{accept:'text/html'},signal:AbortSignal.timeout(5000)});
      if(response.ok)summary=publicSummary(await response.text());
    }catch{/* No explicit public result. Preserve any history and show unknown. */}
  }
  return normalizeStatus(site,summary,history);
}
