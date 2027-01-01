import { $, $$, e, t, english, page, title, params, url, mount, modal, steps, tabbar, icon, copy, download, shareButton, groupLabel, toast, empty, option } from '../lib/ui.js';
import { shareData } from '../lib/share.js';
import { periodOf, weekday } from '../lib/time.js';
import { contextFor } from '../lib/context.js';
import { issueMetrics } from '../lib/issue.js';
import { digest } from '../lib/news.js';
import { itemURL, rowActions, publisher, markdown, feedState, dateText, segment } from './articles.js';

function cover(top,picks){
  const {minutes,primary,publishers,categories}=issueMetrics(picks);
  const keyPoint=contextFor(top,english).why;
  return `<section class="issue-cover">
    <div><div class="cover-line"><b>${t('本期头条','Lead story')}</b><span>${e(publisher(top))}</span></div>
      <h3><a data-localize data-open="${e(top.id)}" href="${itemURL(top)}">${e(top.title)}</a></h3>
      ${top.summary?`<p data-localize>${e(top.summary)}</p>`:''}
      <p class="cover-insight"><strong>${t('阅读提示','Reading note')}</strong> ${e(keyPoint)}</p>
    </div>
    <aside>
      <div class="cover-time">${icon('clock',16)}${t('约 '+minutes+' 分钟读完','About '+minutes+' min read')}</div>
      <dl>${[[picks.length,t('入选','Picks')],[publishers,t('入选来源','Publishers')],[primary,t('一手报道','First party')]]
        .map(([value,label])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <div class="issue-mix">${categories.map(({name,n})=>`<span>${groupLabel(name)}</span><meter min="0" max="${picks.length}" value="${n}" aria-label="${groupLabel(name)}"></meter><b>${n}</b>`).join('')}</div>
    </aside>
  </section>`;
}

function periodLabel(key) {
  if(english)return key;
  const [year,month,day]=key.split('-').map(Number);
  if(page==='monthly')return year+' 年 '+month+' 月';
  return month+' 月 '+day+' 日'+(page==='weekly'?' 起':' · 周'+weekday(key));
}
const entries=(rows,type)=>Object.entries(Object.groupBy(rows,r=>periodOf(r.day,type))).sort(([a],[b])=>b.localeCompare(a));
export function reports(data) {
  const tabs=tabbar(['daily','weekly','monthly'].map(k=>[k,title(k)]),page);
  const periods=entries(data.items,page);
  const dates=data.issue?.available||periods.map(([k])=>k);
  if(!dates.length)return mount(`<h1>${title(page)}</h1>${tabs}`+empty(t('暂无内容','No reports')));
  const selected=params.get('date');
  const key=data.issue?.key||(dates.includes(selected)?selected:dates[0]);
  const index=dates.indexOf(key);
  const result=data.issue||digest(data.items,page,key);
  const label=title(page)+' · '+periodLabel(key);
  const highlights=result.picks.slice(1,4);
  const issue=url(page,{date:key});
  const meta=t('从 '+result.sources+' 个来源的 '+result.total+' 条动态中选出 '+result.picks.length+' 条',
    result.picks.length+' picks from '+result.total+' items across '+result.sources+' sources');
  const archive=data.issue?.archive.map(row=>[row.key,row])||periods.map(([d,rows])=>[d,rows.reduce((best,row)=>best.score<row.score?row:best,rows[0])]);
  const periodLink=(d,row)=>`<a href="${url(page,{date:d})}" ${d===key?'aria-current="page"':''}><time>${e(periodLabel(d))}</time>
    <span>${e(segment(row.title,58))}</span></a>`;
  const dateButton=(d,dir)=>d?`<a class="round" aria-label="${dir==='left'?t('上一期','Previous'):t('下一期','Next')}" href="${url(page,{date:d})}">${icon(dir,16)}</a>`:
    `<button class="round" disabled>${icon(dir,16)}</button>`;
  function archiveList(year='') {return archive.filter(([d])=>d.startsWith(year)).map(([d,row])=>periodLink(d,row)).join('');}
  const markdownText='# '+label+'\n\n'+meta+'\n\n'+Object.entries(result.sections).map(([k,rows])=>'## '+groupLabel(k)+'\n\n'+markdown(rows)).join('\n\n')+'\n\n[AINEWS]('+issue+')\n';
  const speak=!!window.speechSynthesis&&!!window.SpeechSynthesisUtterance;
  const top=result.picks[0];
  mount(`<div class="reports-page">
    <div class="report-header between"><h1>${title(page)}</h1>${shareButton()}</div>
    <div class="between report-tabs">${tabs}<button class="btn" data-archive>${icon('note',16)}${t('往期','Archive')}</button></div>
    <div class="report-layout">
      <aside class="paper periods"><div class="between"><h2>${t('往期','Archive')}</h2><button data-archive>${icon('note',16)}</button></div>
        <div class="periods-list">${archiveList()}</div></aside>
      <article class="paper issue">
        <div class="issue-header">
          <div class="between"><div class="issue-title"><span>${key.slice(0,4)}</span><h2>${e(periodLabel(key))}</h2></div>
            <div class="flex">${dateButton(dates[index+1],'left')}${dateButton(dates[index-1],'right')}</div>
          </div>
          <p class="meta">${meta} · GMT+8</p>
          <div class="flex issue-controls">
            ${speak?`<button class="btn" data-speak aria-pressed="false">${icon('play',14)}${t('朗读','Listen')}</button>`:''}
            <button class="btn" data-copy-md>${icon('copy',14)}${t('复制 Markdown','Copy Markdown')}</button>
            <button class="btn" data-save-md>${icon('download',15)}${t('下载','Download')}</button></div>
        </div>
        ${top?cover(top,result.picks):''}
        <section class="issue-highlights" ${highlights.length?'':'hidden'}><h3>${t('本期要点','Highlights')}</h3>
          <ol>${highlights.map((row,i)=>`<li><b>${String(i+1).padStart(2,'0')}</b><a href="${itemURL(row)}" data-open="${row.id}">${e(row.title)}</a></li>`).join('')}</ol>
        </section>
        <nav class="contents">${Object.keys(result.sections).map((name,i)=>`<a href="#part-${i}">${groupLabel(name)}</a>`).join('')}</nav>
        ${Object.entries(result.sections).map(([name,rows],i)=>`<section class="issue-section" id="part-${i}"><h3>${groupLabel(name)}</h3>
          ${rows.map(row=>`<div class="issue-item">
            <div class="issue-text">
              <h4><a href="${itemURL(row)}" data-open="${row.id}">${e(row.title)}</a></h4>
              ${row.summary?`<p>${e(row.summary)}</p>`:''}
            </div>
            <div class="between"><span class="meta">${e(publisher(row))} · ${row.day}</span>${rowActions(row)}</div>
          </div>`).join('')}</section>`).join('')}
        <div class="between"><span class="meta">AINEWS · ${key}</span>${shareButton()}</div>
      </article>
    </div>${feedState(data)}</div>`);
  document.title=label+' · AINEWS';
  const active=$('.periods-list [aria-current]');
  if(active)active.parentElement.scrollTop=Math.max(0,active.offsetTop-active.parentElement.offsetTop-100);
  steps('[data-archive]',()=>{
    const years=[...new Set(dates.map(d=>d.slice(0,4)))];
    modal(t('往期','Archive'),`<div class="form"><select aria-label="${t('年份','Year')}" id="year-pick">${years.map(y=>option(y,y,key.slice(0,4))).join('')}</select></div>
      <div class="periods-list">${archiveList(key.slice(0,4))}</div>`,'archive-modal');
    $('#year-pick').onchange=ev=>$('#modal .periods-list').innerHTML=archiveList(ev.target.value);
  });
  steps('[data-copy-md]',()=>copy(markdownText));
  steps('[data-save-md]',()=>download('ainews-'+page+'-'+key+'.md',markdownText,'text/markdown;charset=utf-8'));
  if(speak) {
    const button=$('[data-speak]');
    const idle=button.innerHTML;
    let playing=false;
    const stop=()=>{playing=false;button.innerHTML=idle;button.setAttribute('aria-pressed','false');};
    const play=()=>{
      if(playing){stop();speechSynthesis.cancel();return;}
      playing=true;button.innerHTML=icon('stop',14)+t('停止','Stop');button.setAttribute('aria-pressed','true');
      const parts=[label,meta,...$$('.issue-item').map(node=>[$('h4 a',node)?.textContent,$('p',node)?.textContent].filter(Boolean).join('。'))];
      function next(){
        if(!playing||!parts.length){stop();return;}
        const sentence=new SpeechSynthesisUtterance(parts.shift());
        sentence.lang=/[\u4e00-\u9fff]/.test(sentence.text)?'zh-CN':'en-US';
        sentence.onend=next;sentence.onerror=()=>{if(playing)toast(t('此设备暂不支持朗读。','Speech is unavailable.'));stop();};
        speechSynthesis.speak(sentence);
      }
      next();
    };
    button.onclick=play;
    window.addEventListener('pagehide',()=>{if(playing){stop();speechSynthesis.cancel();}});
  }
  shareData(()=>({title:label,url:issue,text:meta+'\n\n'+result.picks.slice(0,3).map((r,i)=>(i+1)+'. '+r.title).join('\n')}));
}
