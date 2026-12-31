import { $, $$, e, t, english, page, title, params, url, mount, modal, steps, tabbar, icon, copy, download, shareButton, groupLabel, toast, empty, option } from '../lib/ui.js';
import { shareData } from '../lib/share.js';
import { periodOf, weekday } from '../lib/time.js';
import { digest } from '../lib/news.js';
import { itemURL, rowActions, publisher, markdown, feedState, dateText, segment } from './articles.js';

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
  const highlights=result.picks.slice(0,3);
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
  const top=highlights[0];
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
        <section class="issue-highlights"><h3>${t('本期要点','Highlights')}</h3>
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
      const parts=[label,meta,...result.picks.map(row=>[row.title,row.summary].filter(Boolean).join('。'))];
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
  shareData(()=>({title:label,url:issue,text:meta+'\n\n'+highlights.map((r,i)=>(i+1)+'. '+r.title).join('\n')}));
}
