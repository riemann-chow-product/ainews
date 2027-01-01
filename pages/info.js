import { $, $$, e, t, english, page, title, url, params, mount, icon, option, heading, steps, get, put, modal, toast, external, download, serviceURL, copy } from '../lib/ui.js';
import { nav, homePages, repository } from '../lib/routes.js';
import { clearDevice, historyRows, selection, merge } from '../lib/state.js';
import { validUpdate } from '../lib/sync.js';
import { stamp, dayOf, beijing } from '../lib/time.js';
import { agentPage } from './agent.js';

export function preferences(content=false) {
  const modes=[['dark',t('深色','Dark')],['auto',t('跟随系统','System')],['light',t('浅色','Light')]];
  const fonts=[['small',t('小','Small')],['normal',t('标准','Default')],['large',t('大','Large')],['xl',t('特大','Extra large')],['serif',t('宋体','Serif')]];
  return `<div class="prefs">
    <div class="pref-line"><span>${t('外观','Appearance')}</span>
      <div ${content?'':'id="theme"'} class="segment">${modes.map(([key,label])=>`<button data-mode="${key}">${label}</button>`).join('')}</div>
    </div>
    <label class="pref-line"><span>${t('默认首页','Home page')}</span>
      <select data-home-page>${homePages.map(key=>option(key,key==='codex-reset'?t('重置监控','Quota resets'):title(key),get('home','codex-reset'))).join('')}</select></label>
    <label class="pref-line"><span>Aa　${t('字体','Font')}</span>
      <select data-font>${fonts.map(([key,label])=>option(key,label,get('font','normal'))).join('')}</select></label>
    <label class="pref-line"><span>${t('资讯语言','Reading language')}</span>
      <select data-news-lang>${option('auto',t('优先中文','Prefer English'),get(english?'translate-en':'translate-zh',!english)?'auto':'source')}${option('source',t('保留原文','Original'),get(english?'translate-en':'translate-zh',!english)?'auto':'source')}</select></label>
    <div class="pref-line"><span>${t('语言','Language')}</span><div class="segment">
      <button data-language="zh" aria-pressed="${!english}">中文</button>
      <button data-language="en" aria-pressed="${english}">English</button></div></div>
  </div>`;
}
const entry=(route,symbol,label,detail='')=>`<a href="${url(route)}"><span class="flex">${icon(symbol,17)}${e(label)}</span><span class="flex meta">${e(detail)}${icon('right',14)}</span></a>`;
const byIndex=i=>{const [key,shape,zh,en]=nav[i];return entry(key,shape,t(zh,en),key==='agent'?'Skill · MCP · RSS':'');};
function more() {
  const idLabels={saved:t('已收藏','saved'),read:t('已读','read'),follows:t('已关注','following'),prompts:t('常用','prompts'),models:t('模型','models'),claims:t('打卡','claims')};
  mount(`<div class="account-page">
    ${heading(title(page),'','')}
    <div class="account-grid">
      <div>
        <h2 class="preferences-heading">${t('账户与偏好','Account and preferences')}</h2>
        <section class="paper account-card">
          <button class="login-row" data-login><span class="account-icon">${icon('user',24)}</span>
            <span><strong>${t('登录与同步','Sign in and sync')}</strong><small id="sync-state"></small></span>${icon('right',16)}</button>
          <div class="linked-list">${entry('starred','bookmark',title('starred'))}</div>
          ${preferences(true)}
        </section>
      </div>
      <div>
        <h2>${t('工具','Tools')}</h2>
        <section class="linked-list paper"><button class="btn wide" data-jump>${icon('search',16)}${t('全站搜索','Quick search')}</button>${[16,15,7,17,19,18,8,9,4,10].map(byIndex).join('')}${entry('search','search',t('搜索全部动态','Search all news'))}</section>
      </div>
      <div class="device">
        <h2>${t('本机记录','This device')}</h2>
        <section class="paper data-box"><p id="counts"></p>
          <div class="flex"><button class="btn" id="export-data">${icon('download',15)}${t('导出','Export')}</button>
            <button class="btn" id="import-data">${icon('up',15)}${t('导入','Import')}</button>
            <input type="file" id="import-file" accept="application/json,.json" hidden>
            <button class="muted-link" id="clear-device">${t('清除本机记录','Clear device')}</button></div>
          <p class="meta">${t('导出文件包括收藏、已读、关注、常用提示词、模型和额度记录。导入时同一条记录保留最新一次修改。','Exports include saved items, reading progress, follows, prompts, models and claims. Imports merge by last edit.')}</p></section>
      </div>
      <div>
        <h2>${t('关于','About')}</h2>
        <section class="linked-list paper">${[11,12,13].map(byIndex).join('')}${entry('sources','rss',title('sources'))}
          ${entry('privacy','user',title('privacy'))}${entry('terms','daily',title('terms'))}</section>
      </div>
    </div>
    <p class="credits">${external(repository,'GitHub')} · AINEWS</p>
  </div>`);
  function state() {
    const last=get('lastSync');
    $('#sync-state').textContent=last?t('上次同步 ','Last sync ')+beijing(last):t('在不同设备间合并阅读记录','Merge reading data across devices');
    $('#counts').textContent=Object.keys(idLabels).map(k=>selection(k).size+' '+idLabels[k]).join(' · ');
  }
  window.addEventListener('reading-change',state);window.addEventListener('sync-complete',state);state();
  $('#export-data').onclick=()=>download('ainews-'+dayOf()+'.json',JSON.stringify({app:'AINEWS',version:1,exportedAt:Date.now(),updates:historyRows()},null,2),'application/json');
  $('#import-data').onclick=()=>$('#import-file').click();
  $('#import-file').onchange=async ev=>{
    try {
      const file=ev.target.files[0];if(!file)return;
      if(file.size>2e6)throw Error();
      const input=JSON.parse(await file.text());
      if(input.app!=='AINEWS'||input.version!==1||!Array.isArray(input.updates)||input.updates.length>4000||!input.updates.every(r=>validUpdate(r)))throw Error();
      merge(input.updates);toast(t('已合并记录','Records merged'));
    } catch {toast(t('请选择有效的 AINEWS 导出文件。','Choose a valid AINEWS export.'));}
    finally{ev.target.value='';}
  };
  $('#clear-device').onclick=()=>{
    modal(t('清除本机记录？','Clear this device?'),`<p>${t('将删除这台设备上的阅读记录、收藏、打卡、搜索、反馈回执和本地文章副本。已同步的云端数据不会被删除。','Remove local history, bookmarks, claims, receipts and saved articles. Synced server records are unaffected.')}</p>
    <div class="between"><button data-close class="btn">${t('取消','Cancel')}</button><button id="clear-confirm" class="primary">${t('确认清除','Clear')}</button></div>`);
    $('#clear-confirm').onclick=()=>{clearDevice();$('#modal').close();state();};
  };
}
function feedback() {
  const kinds={suggestion:t('功能建议','Suggestion'),bug:t('使用问题','Bug'),correction:t('内容纠错','Correction'),offer:t('提报免费额度','Free offer'),source:t('推荐来源','Suggest a source'),other:t('其他','Other')};
  const context=(params.get('product')||'').slice(0,90);
  const selected=Object.hasOwn(kinds,params.get('kind'))?params.get('kind'):'suggestion';
  mount(`<div class="account-page">${heading(title(page),t('说明你遇到的问题，或告诉我们你希望看到什么。','Report an issue or suggest an improvement.'),'')}
    <section class="paper feedback-box">
      <form class="form" id="feedback-form">
        <label>${t('反馈类型','Category')}<select name="kind">${Object.entries(kinds).map(([key,name])=>option(key,name,selected)).join('')}</select></label>
        <label class="message-field">${t('具体内容','Details')}<textarea name="message" required rows="8" minlength="5" maxlength="2000" placeholder="${t('请至少输入 5 个字，尽量提供来源链接或复现步骤。','Use 5–2000 characters. Include a source or steps to reproduce.')}">${e(context?context+' · ':'')}</textarea></label>
        <small class="meta" id="remaining"></small>
        <label>${t('联系方式（可选）','Contact (optional)')}<input name="contact" maxlength="180" placeholder="${t('邮箱或其他联系方式','Email or preferred contact')}"></label>
        <label hidden>Website<input name="website" tabindex="-1" autocomplete="off"></label>
        <p class="meta">${t('内容会私下提交给 AINEWS 维护者。请勿填写密码、密钥或账户凭据。','Sent privately to the maintainer. Do not include passwords or access keys.')} <a class="accent" href="${url('privacy')}">${title('privacy')}</a></p>
        <div class="between"><span id="feedback-status" role="status"></span><button class="primary" type="submit">${t('提交反馈','Send feedback')}</button></div>
      </form>
    </section>
    <div id="receipts"></div></div>`);
  const form=$('#feedback-form'),message=form.elements.message;
  const counter=()=>{$('#remaining').textContent=message.value.length+' / 2000';message.setCustomValidity('');};
  message.oninput=counter;counter();
  function list() {
    const receipts=get('receipts',[]);
    $('#receipts').innerHTML=!receipts.length?'':`<h2>${t('本机回执','Receipts on this device')}</h2><div class="paper claim-history">
      ${receipts.map(item=>`<div class="between"><span>${e(kinds[item.kind])} · ${stamp(item.created)}
        <small>${e(item.id)}</small></span><button data-receipt="${e(item.id)}" aria-label="${t('复制回执','Copy receipt')}">${icon('copy',16)}</button></div>`).join('')}</div>`;
  }
  list();
  steps('[data-receipt]',b=>copy(b.dataset.receipt));
  form.onsubmit=async ev=>{
    ev.preventDefault();
    const btn=$('button[type=submit]',form),status=$('#feedback-status');
    const body=Object.fromEntries(new FormData(form));
    if(body.message.trim().length<5||body.message.trim()===context+' ·'){
      message.setCustomValidity(t('请补充具体内容。','Please add details.'));form.reportValidity();return;
    }
    if(btn.disabled)return;
    btn.disabled=true;status.textContent=t('提交中…','Sending…');
    try {
      const res=await fetch(serviceURL+'/api/feedback',{method:'POST',credentials:'omit',headers:{'content-type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.timeout(18000)});
      if(!res.ok)throw Error(String(res.status));
      const receipt=await res.json();
      if(!receipt.id||!Number.isFinite(receipt.created))throw Error('Receipt missing');
      put('receipts',[{...receipt,kind:body.kind},...get('receipts',[])].slice(0,30));
      status.textContent=t('已提交，回执已保存在本机。','Sent. Receipt saved.');form.reset();message.value='';counter();list();
    } catch(err) {
      status.textContent=err.message==='429'?t('提交过于频繁，请稍后重试。','Too many submissions. Try later.'):
        t('未收到回执，请检查网络后重试。','No receipt received. Check your connection and retry.');
    } finally {btn.disabled=false;}
  };
}
function prose() {
  const entries={
    about:[
      [t('从动态到原文','From news to sources'),t('AINEWS 将科技媒体、研究机构、产品团队和开源项目的公开动态整理到一个阅读界面。首页保留 Codex 额度监控，点击标志可进入精选。','AINEWS combines public updates from technology media, research groups, product teams and open-source projects. The root page tracks Codex resets. Select the logo for featured news.')],
      [t('怎样选出精选','How recommendations work'),t('按来源类型、主题匹配、发布信号和可获取的公开互动计算推荐分。分数达到 68 即进入精选。一手栏目收录官方博客和项目发布。动态按北京时间分组，标题与短摘保留来源语言。','Source type, topic matches, release cues and public reactions contribute to a score. Scores from 68 appear in Featured. Primary includes official blogs and project releases. Titles and excerpts retain the source language.')],
      [t('热点与报告','Stories and digests'),t('相近报道按标题与主题合并后排序。日报、周报、月报按时间范围聚合，优先覆盖不同来源。数据源会变化，历史期数取决于已收录内容。','Related titles and subjects form stories. Digests prioritize distinct sources in each period. Archive coverage depends on the available data.')],
      [t('项目与数据','Project and data'),t('AINEWS 独立运行，界面参考 AIHOT，数据来自公开来源及带出处的历史记录。服务商、作者及平台均未对本项目作官方背书。','AINEWS is independently operated. AIHOT informed the interface. Data comes from public feeds and attributed historical records. No provider endorsement is implied.')]
    ],
    privacy:[
      [t('本机数据','On this device'),t('浏览偏好、收藏、已读、关注、模型星标、提示词常用、领取记录和回执保存在浏览器中。提示词里填入的文字不上传。分享链接可能包含你正在使用的搜索词和筛选条件。','Preferences, bookmarks, reading state, follows, models, prompts, claim dates and receipts are stored in the browser. Prompt inputs stay in the current page. Shared URLs may contain active filters and search terms.')],
      [t('登录同步','Account sync'),t('点击登录同步后，在独立窗口使用 ChatGPT 登录。确认同步会将条目标识、修改时间和状态与服务端合并，每个账户保留最近 4,000 条变更。同步服务按站点用户标识隔离数据。清除本机记录不会删除云端记录。','Confirm sync in a ChatGPT sign-in window to merge item identifiers, timestamps and status. Up to 4,000 changes are stored under the Site-specific user ID. Clearing this device leaves cloud data intact.')],
      [t('反馈','Feedback'),t('反馈内容和自选联系方式由本站后端私下保存，用于核查问题。浏览器只保存回执。服务采用短期轮换的请求标识控制提交频率。需要删除反馈时请提供回执编号。','Messages and optional contact details are stored privately to investigate reports. Only receipts are kept in the browser. Short-lived request identifiers limit submissions. Include the receipt when requesting removal.')],
      [t('资讯翻译','Reading translations'),t('中文界面优先采用站内中文译文和设备已安装的翻译语言包。可随时切回原文。未覆盖的内容保留原文，浏览器可能提示下载语言包。译文可能有误，请以发布者原文为准。','Published translations and installed language packs run alongside original text. You can switch back at any time. Some languages may require a download. Verify translations with the publisher.')],
      [t('外部请求','Network requests'),t('页面由 GitHub Pages 提供，数据和同步由 Sites 后端提供。监控页可能读取 X 头像，后端故障时可直接查询 Tooloy。恢复旧收藏时，浏览器按文章编号向公开存档查询摘要。访问发布者或服务商网站受其隐私政策约束。','GitHub Pages hosts the site. Sites handles data and sync. Trackers can load a public X avatar and use Tooloy as an outage fallback. Older bookmarks are retrieved by their public article IDs. Publisher and provider links are subject to their own policies.')]
    ],
    terms:[
      [t('公开记录','Public information'),t('来源标题、摘要、引文、商标和图像的权利归各自权利人。本站提供检索及出处链接，引用时请核对原文，遵守对应许可。','Headlines, excerpts, quotes, marks and images remain with their respective owners. Check the source and its terms before reuse.')],
      [t('数据更新','Data updates'),t('访问页面时检查数据，单个来源有独立缓存。重置预告可能调整，服务商可能改变免费额度、价格和适用地区。请以官方公布和个人账户实际显示为准。','Data is checked on demand with per-source caches. Forecasts, allowances, prices and region restrictions may change. Check the original terms and your account.')],
      [t('使用接口','API usage'),t('可通过公开只读 API 和 RSS 查询信息。请合理缓存响应，遵守上游许可。反馈和个人同步仅用于提交自己的意见和管理自己的记录。','Cache read-only API and feed responses reasonably and respect upstream licenses. Use private endpoints only for your own feedback and records.')]
    ]
  };
  const changelog=[
    [t('独立的资讯与工具站','Independent news and tools'),t('增加站内动态、热点、主题、日周月报、收藏、模型对比、免费额度卡册和可填写提示词。所有栏目支持直接访问。','Added local news, stories, topics, digests, bookmarks, model comparisons, free credit tracking and editable prompts.')],
    [t('五个产品的重置记录','Five product calendars'),t('重置日历增加 Antigravity、Claude、Grok Bot 和 MiniMax，支持查询历史日期、查看来源和分享海报。','Added Antigravity, Claude, Grok Bot and MiniMax, historical date links, source posts and posters.')],
    [t('公开数据接口与个人同步','Public access and sync'),t('提供 JSON API、RSS、MCP 和 Skill 接入。登录后可以合并阅读记录，还可以导入导出备份。','Added JSON API, RSS, MCP, Skill, signed-in sync and local data import and export.')],
    [t('首版 Codex 日历','Initial Codex calendar'),t('上线重置日历、重置卡统计、帖子详情和深色模式。','Introduced the calendar, reset credits, source details and dark mode.')]
  ];
  const rows=page==='changelog'?changelog:entries[page];
  mount(`<div class="reading-page">${heading(title(page),page==='changelog'?'2026 年 12 月 30 日':'','')}
    <article class="paper prose"><div class="doc-sections">${rows.map(([name,body])=>`<section><h2>${e(name)}</h2><p>${e(body)}</p></section>`).join('')}</div>
      <div class="flex doc-links">${['sources','feedback','privacy','terms','about'].filter(k=>k!==page).map(k=>`<a href="${url(k)}">${title(k)}</a>`).join('')}${external(repository,'GitHub')}</div>
    </article></div>`);
}
export function infoPage() {
  if(page==='agent')return agentPage();
  if(page==='more')return more();
  if(page==='feedback')return feedback();
  prose();
}
