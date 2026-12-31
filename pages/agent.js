import { $, e, t, url, file, page, title, params, stateURL, icon, serviceURL, shareButton, heading, mount, option, pill, external, copy, steps, download } from '../lib/ui.js';
import { products } from '../lib/resets.js';
import { shareData } from '../lib/share.js';
const channels=['featured','all','hot','daily','weekly','monthly'];
const sections={skill:'Skill',mcp:'MCP',rss:'RSS',api:'API',markdown:'Markdown'};
export function agentPage() {
  const section=params.get('section')||params.get('tab');
  let current=Object.hasOwn(sections,section)?section:'skill';
  const skill=file('agent/SKILL.md'),endpoint=serviceURL+'/api/mcp';
  const instructions=t('阅读 '+skill+'，按照说明获取本周最值得关注的 AI 动态，附上每条消息的一手来源和北京时间。',
    'Read '+skill+' and summarize this week’s AI news with original sources and GMT+8 timestamps.');
  const mcpConfig=JSON.stringify({mcpServers:{ainews:{url:endpoint}}},null,2);
  const apiList=[
    ['featured?limit=5',title('featured')],['all?limit=10',title('all')],['hot',title('hot')],
    ...['daily','weekly','monthly'].map(k=>[k+'/latest',title(k)]),
    ['items?mode=selected&window=24h',t('过去 24 小时精选','Last 24h picks')],['selected/snapshot?limit=20',t('精选快照','Selected snapshot')],
    ['topics',title('topics')],['topics/openai',t('OpenAI 时间线','OpenAI timeline')],['sources',title('sources')],['leaderboard',title('leaderboard')],['free-tokens',title('free-tokens')],
    ...products.flatMap(p=>[[p.route+'s/status',p.name+t(' 重置状态',' status')],[p.route+'s',p.name+t(' 历史记录',' history')]])
  ];
  function snippet(value,label) {
    return `<div class="snippet"><pre>${e(value)}</pre><button data-snippet aria-label="${t('复制','Copy')} ${label}">${icon('copy',16)}${t('复制','Copy')}</button></div>`;
  }
  function draw() {
    const common=heading(title(page),t('让你的 Agent 获取动态、热点、报告、模型价格和额度重置状态。','Give your agent access to AI updates, digests, rankings and usage resets.'),shareButton());
    const rss=channels.map(k=>`<li>
      <div><strong>${title(k)}</strong>${snippet(serviceURL+'/rss/'+k+'.xml','RSS')}</div>
      ${external(serviceURL+'/rss/'+k+'.xml',t('打开','Open'))}</li>`).join('');
    const request=`<button class="primary" id="run">${icon('play',14)}${t('发送测试请求','Test request')}</button>
      <div id="api-result" aria-live="polite" hidden><pre></pre><button class="btn" data-save-json>${icon('download',14)} JSON</button></div>`;
    const bodies={
      skill:`<div class="integration-layout"><section><h2>${t('让 Agent 按说明读取','Use the agent instructions')}</h2>
        <p>${t('将下面这句话交给支持读取网页的 Agent，或者下载文件放入你自己的 Skill 目录。','Give this instruction to an agent with web access, or download the file for your skills directory.')}</p>
        ${snippet(instructions,'Skill')}
        <div class="flex"><a class="primary" href="${skill}" download="SKILL.md">${icon('download',16)} SKILL.md</a>
        <a class="btn" href="${skill}" target="_blank" rel="noopener">${t('查看说明','Open file')}${icon('external',14)}</a></div>
        </section><section><h3>${t('还可以问','Try asking')}</h3>
        ${snippet(t('最近一次 Codex 自动重置和发卡分别在什么时候？下一轮有公开预告吗？','When were the most recent Codex reset and banked credit? Is another reset scheduled?'),'Codex')}
        ${snippet(t('按北京时间，找出过去 48 小时报道最多的三件事，分别列出相关来源和时间线。','Find three widely covered stories from the last 48 hours and include sources and timelines.'),'News')}
        </section></div>`,
      mcp:`<div class="integration-layout"><section><h2>Streamable HTTP</h2><p>${t('公开端点提供 12 个只读工具，无需登录。可以用支持远程 MCP 的客户端接入。','Twelve public read-only tools, no account required. Connect with a remote MCP client.')}</p>
        ${snippet(endpoint,'MCP')}
        </section><section><h3>${t('通用配置','Client configuration')}</h3>${snippet(mcpConfig,'JSON')}
        <p>${t('点击下方按钮发送 tools/list，核对实际工具和参数。','Request tools/list below to inspect the available actions and parameters.')}</p>${request}
        </section></div>`,
      markdown:`<h2>${t('给 Agent 直接阅读','Read as Markdown')}</h2>
        <p>${t('复制地址，直接读取带来源链接的 Markdown。重置记录采用北京时间。','Copy a Markdown URL with source links. Reset times use GMT+8.')}</p>
        <p>${external(serviceURL+'/llms.txt','llms.txt')} · ${external(serviceURL+'/api/v1/agent',t('使用说明','Agent guide'))}</p>
        <ul class="feed-urls">${[['latest',title('featured')],['search?q=Codex','Codex'],['hot',title('hot')],['daily',title('daily')],['weekly',title('weekly')],['monthly',title('monthly')],['topic?id=openai','OpenAI'],['leaderboard',title('leaderboard')],['free-tokens',title('free-tokens')],...products.map(p=>[p.route+'s',p.name])].map(([path,label])=>{
          const link=serviceURL+'/api/v1/agent/'+path;
          return `<li><div><strong>${label}</strong>${snippet(link,'Markdown')}</div>${external(link,t('打开','Open'))}</li>`;
        }).join('')}</ul>`,
      rss:`<h2>${t('添加到阅读器','Subscribe in a feed reader')}</h2><p>${t('复制地址到 RSS 阅读器即可订阅。日报、周报和月报各期使用独立标识。','Copy a feed URL to your RSS reader. Each digest has a stable identifier.')}</p><ul class="feed-urls">${rss}</ul>
        <h3>${t('按分类订阅精选','Subscribe by category')}</h3>
        <div class="flex">${[['ai-models',t('模型','Models')],['ai-products',t('产品','Products')],['industry',t('行业','Industry')],['paper',t('论文','Papers')],['tip',t('教程','Guides')],['opinion',t('观点','Ideas')]].map(([slug,label])=>external(serviceURL+'/feed/category/'+slug+'.xml',label)).join('')}</div>
        <p>${external(serviceURL+'/feed/full.xml',t('精选扩展版','Extended picks'))} · ${t('附分类、标签、摘要与原文链接','Categories, tags, excerpts and sources')}</p>`,
      api:`<div class="integration-layout"><section><h2>JSON API · v1</h2><p>${t('GET 请求，无需密钥。选择资源，即可查看对应的请求地址和响应。','GET without an API key. Select a resource for a live sample.')}</p>
        <p>${external(serviceURL+'/openapi-v1.json','OpenAPI 3.1')} · ${external(serviceURL+'/api/v1/agent',t('接入文档','Guide'))}</p>
        <div class="form"><label>${t('资源','Resource')}<select id="resource">${apiList.map(([path,label])=>option(path,label,'')).join('')}</select></label>
        <label id="api-query">${t('关键词，可选','Keyword (optional)')}<input id="api-q" type="text" maxlength="100" placeholder="Codex"></label></div>
        <div id="endpoint"></div>${request}
        </section><section><h3>${t('增量同步','Incremental sync')}</h3>
        <p>${t('首次读取 selected/snapshot，按 page.nextCursor 翻页。保存末页 cursor，之后传给 selected/changes 获取增改和撤回。遇到 410 时重新取快照。支持 ETag 条件请求。','Page through selected/snapshot using page.nextCursor. Save the last cursor for selected/changes. Restart after a 410. Conditional requests support ETags.')}</p>
        <h3>${t('可用参数','Parameters')}</h3>
        <p>${t('资讯列表支持 q、source、category、tag、min、date、since、until、limit 和 offset。limit 最大为 100。日期用北京时间 YYYY-MM-DD。','News queries accept q, source, category, tag, min, date, since, until, limit and offset. Limit is capped at 100. Use YYYY-MM-DD in GMT+8.')}</p>
        <p>${t('用列表里的 id 读取单条内容。常用路径如下。','Look up individual items by returning IDs.')}</p>
        ${snippet('/api/v1/items/{id}\n/api/v1/topics/{id}\n/api/v1/stories/{id}\n/api/v1/daily/{YYYY-MM-DD}\n/api/v1/weekly/{YYYY-MM-DD}\n/api/v1/monthly/{YYYY-MM}\n/api/v1/codex-resets/recent','API')}
        </section></div>`
    };
    mount(`<div class="agent-page">${common}<nav class="pills">${Object.entries(sections).map(([k,label])=>pill('section',k,label,current===k)).join('')}</nav>
      <article class="paper prose">${bodies[current]}</article>
      <footer class="foot"><span>${external(serviceURL+'/health',t('服务状态','Service status'))}</span><a href="${url('sources')}">${title('sources')}</a></footer></div>`);
    if(current==='api') {
      $('#resource').onchange=endpointURL;$('#api-q').oninput=endpointURL;endpointURL();
    }
    if($('#run'))$('#run').onclick=run;
  }
  function endpointURL() {
    const target=new URL(serviceURL+'/api/v1/'+$('#resource').value);
    const keyword=/\/(featured|all)$/.test(target.pathname);
    $('#api-query').hidden=!keyword;
    if(keyword&&$('#api-q').value.trim())target.searchParams.set('q',$('#api-q').value.trim());
    $('#endpoint').innerHTML=snippet(target.href,'API');
    $('#api-result').hidden=true;return target.href;
  }
  let lastResult='';
  async function run() {
    const button=$('#run'),box=$('#api-result'),out=$('pre',box);
    const mcp=current==='mcp';
    const target=mcp?endpoint:endpointURL();
    button.disabled=true;box.hidden=false;out.textContent=t('正在请求…','Loading…');
    $('[data-save-json]',box).hidden=true;
    try {
      const res=await fetch(target,{signal:AbortSignal.timeout(18000),credentials:'omit',...(mcp?{method:'POST',
        headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}:{})});
      if(!res.ok)throw Error('HTTP '+res.status);
      lastResult=JSON.stringify(await res.json(),null,2);
      out.textContent=lastResult.length>16000?lastResult.slice(0,16000)+'\n… '+t('下载完整 JSON','Download the full JSON'):lastResult;
      $('[data-save-json]',box).hidden=false;
    } catch(err){out.textContent=t('请求失败，请重试。','Request failed. ')+err.message;}
    finally {button.disabled=false;}
  }
  steps('[data-section]',b=>{current=b.dataset.section;stateURL({section:current});draw();});
  steps('[data-snippet]',b=>copy(b.previousElementSibling.textContent));
  steps('[data-save-json]',()=>download('ainews.json',lastResult,'application/json'));
  shareData(()=>({title:title(page),text:instructions}));draw();
}
