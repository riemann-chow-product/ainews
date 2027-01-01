const { chromium }=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const home=process.env.SITE_URL||'http://127.0.0.1:48081/ainews/';
const base=new URL(home);
const options={headless:true};
const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if(fs.existsSync(chrome))options.executablePath=chrome;
if(process.env.HTTPS_PROXY)options.proxy={server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'};
const online=process.env.FALLBACK!=='1';
const mock=process.env.MOCK==='1';
const failures=[];
let passed=0;
const pass=name=>{passed++;console.log('PASS',name);};
async function exercise(browser,phone){
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:960},
    hasTouch:phone,isMobile:phone,colorScheme:'light',locale:'zh-CN',timezoneId:'Asia/Shanghai',
    reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write'],acceptDownloads:true});
  const { serviceURL }=await import('../lib/routes.js');
  let local;
  if(mock) {
    assert.ok(['localhost','127.0.0.1'].includes(base.hostname),'Keep mocked identities on the local test server');
    const {localDB}=await import('./db.mjs');
    const {default:worker}=await import('../service/index.js');
    const {pagesOrigin}=await import('../service/reader.js');
    const DB=localDB();
    const {storeArchive}=await import('../service/archive.js');
    const sample={...require('../data/news.json').items[0],id:'old-story',title:'Archived public bookmark'};
    await storeArchive(DB,[sample]);
    await DB.prepare('INSERT INTO reader_items(reader,category,item,changed,value) VALUES(?,?,?,?,?)')
      .bind('test-reader','saved',sample.id,Date.now(),'1').run();
    local={DB};
    // Fulfill these private requests in a disposable local DB. They never leave this process.
    await context.route(serviceURL+'/**',async route=>{
      const from=route.request(),u=new URL(from.url());
      if(!['/account','/api/sync','/api/feedback','/api/v1/items'].includes(u.pathname))return route.abort();
      const headers=new Headers(from.headers());
      if(headers.get('origin')===base.origin)headers.set('origin',pagesOrigin);
      if(u.pathname!=='/api/feedback'){
        headers.set('oai-authenticated-user-id','test-reader');headers.set('oai-authenticated-user-email','example@example.test');
      }
      const req=new Request(from.url(),{headers,method:from.method(),body:from.postData()||undefined});
      const resp=await worker.fetch(req,{DB},{waitUntil(){}});
      const h=Object.fromEntries(resp.headers);h['access-control-allow-origin']=base.origin;
      const body=(await resp.text()).replaceAll(pagesOrigin,base.origin);
      return route.fulfill({status:resp.status,headers:h,body});
    });
    await context.route('https://tooloy.com/**',r=>r.abort());
    await context.route('https://pbs.twimg.com/**',r=>r.abort());
  } else if(!online)await context.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  context.on('request',r=>{
    if(/(^|\.)aihot\.news$/i.test(new URL(r.url()).hostname))failures.push(r.url());
    if(!mock&&r.url().includes('/api/feedback')&&r.method()==='POST')failures.push('unexpected feedback');
  });
  if(mock)await context.addInitScript(()=>{
    Object.defineProperty(window,'Translator',{configurable:true,value:{
      availability:async()=>'downloadable',
      create:async()=>({translate:async text=>'模拟翻译 '+text,destroy(){}})
    }});
  });
  const p=await context.newPage();
  p.on('pageerror',err=>failures.push(err.message));
  p.setDefaultTimeout(12000);
  const q=selector=>p.locator(selector).first();
  const click=selector=>q(selector).click();
  const attr=(selector,name)=>q(selector).getAttribute(name);
  const text=selector=>q(selector).innerText();
  const ready=async()=>{
    await p.locator('body[data-ready=true]').waitFor({state:'attached',timeout:37000});
    assert(!await q('#retry').count(),'page error '+p.url());
    assert(p.url().startsWith(home),p.url());
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),p.viewportSize().width,p.url());
  };
  const goto=async path=>{
    const response=await p.goto(home+path,{waitUntil:'domcontentloaded',timeout:65000});
    assert(response.ok(),p.url());await ready();
  };
  const follow=async(selector,slug)=>{
    const href=await attr(selector,'href');assert(href.startsWith(home+slug),href);
    await Promise.all([p.waitForURL(u=>u.href===href,{timeout:50000}),click(selector)]);
    await ready();
  };
  const download=async selector=>{
    const [file]=await Promise.all([p.waitForEvent('download'),click(selector)]);
    assert.equal(await file.failure(),null);
    const data=fs.readFileSync(await file.path());assert(data.length>50);return data;
  };
  const close=()=>click('dialog[open] [data-close]');
  try {
    await goto('?date=2026-12-30');
    await p.waitForFunction(()=>!!document.body.dataset.source,{},{timeout:30000});
    assert.equal(await attr('#days [aria-selected=true]','data-day'),'2026-12-30');
    await click('.original > summary');
    // The overview follows the latest public event, which can be newer
    // than the historical date selected through this URL.
    // The native toggle event updates the separate panel after the click.
    await q('#original .post').waitFor({state:'visible'});
    await click('.original > summary');
    await q('#original').waitFor({state:'hidden'});
    assert.equal(await attr('#days [aria-selected=true]','data-day'),'2026-12-30');
    await click('#detail .english summary');assert(await q('#detail [lang=en]').isVisible());
    await click('#detail .english summary');
    await click('#detail .related summary');assert(await q('#detail .related article').isVisible());
    await click('#prev');await click('[data-day="2026-11-26"]');
    assert.match(await text('#detail'),/重置卡发放/);
    await click('#detail .share');
    const link=await q('#sharing input').inputValue();
    assert.equal(new URL(link).searchParams.get('date'),'2026-11-26');
    assert.equal(new URL(link).origin,base.origin);
    await click('#copy');
    await p.waitForFunction(()=>document.querySelector('#copy').textContent==='已复制');
    const copied=await p.evaluate(()=>navigator.clipboard.readText());assert.equal(copied,link);
    await click('#poster');
    const png=await download('#poster-save');assert.equal(png.readUInt32BE(16),1080);
    await close();
    await q('[data-day="2026-11-26"]').focus();await p.keyboard.press('ArrowRight');
    assert.equal(await attr('[aria-selected=true]','data-day'),'2026-11-27');
    await click('.return:visible');
    assert.equal(await attr('[aria-selected=true]','aria-current'),'date');
    pass('calendar, sources, arrows, clipboard, PNG poster');
    for(const slug of ['antigravity-reset','claude-reset','grok-bot-reset','minimax-reset','codex-reset']){
      await follow('[data-tab="'+slug+'"]',slug+'/');
      assert((await p.locator('#days button').count())>=28);
      assert.equal(await p.locator('#stats dd').count(),4);
      if(slug==='minimax-reset'){
        await goto('minimax-reset/?date=2026-12-04');
        assert.equal(await p.locator('#detail .credit').count(),2);
        assert.match(await text('[data-day="2026-12-04"]'),/发卡×2/);
        await click('[data-day="2026-12-29"]');assert.match(await text('#detail'),/正在发放/);
        await click('[data-day="2026-12-30"]');assert.match(await text('#detail'),/重置卡/);
      }
      await click('.original > summary');
      await q('#original .post').waitFor({state:'visible'});
    }
    pass('all five product tabs stay within Pages');
    if(phone)await follow('.dock a[href*="/featured/"]','featured/');
    else await follow('.wide-links a[href*="/featured/"]','featured/');
    await follow(phone?'.topbar a[data-tab=all]':'.wide-links a[href*="/all/"]','all/');
    await click('[data-filter]:visible');
    await q('#filter-form select[name=channel]').selectOption('first');
    await q('#filter-form input[name=min]').fill('68');
    await click('#filter-form button.primary');
    assert((await p.locator('[data-row]').count())>0);
    assert.equal(await p.locator('[data-row]').count(),await p.locator('[data-row] .verified').count());
    await click('#result-actions [data-clear]');
    if(phone)await follow('.mobile-actions a','search/');
    else await p.keyboard.press('/');
    await q('#query').fill('OpenAI');await q('#query').press('Enter');
    await p.waitForFunction(()=>new URL(location.href).searchParams.get('q')==='OpenAI');
    assert((await p.locator('[data-row]').count())>0);
    const first=await attr('[data-row]','data-row');
    await click('[data-bookmark]');assert.equal(await attr('[data-bookmark]','aria-pressed'),'true');
    await follow('[data-open]','items/');
    assert.match(await text('#view'),/阅读原文/);
    await click('[data-read]');assert.match(await text('[data-read]'),/标为已读/);
    await goto('starred/');assert.equal(await attr('[data-row]','data-row'),first);
    const saved=await download('[data-export]');assert(saved.toString().includes('http'));
    await click('[data-bookmark]');await q('.nothing').waitFor();
    pass('filter, search, article details, reading state, bookmark, Markdown export');
    if(mock){
      // Exercise the download-required path even when a translation has since been published.
      await context.route('**/data/news-zh.json',r=>r.fulfill({json:{}}));
      const source=require('../data/news.json').items.find(row=>/^[a-zA-Z]+ [A-Za-z]/.test(row.title)&&!/[\u4e00-\u9fff]/.test(row.title));
      await goto('items/?id='+source.id);await click('[data-translate]');
      await p.waitForFunction(()=>document.querySelector('h1').textContent.startsWith('模拟翻译 '));
      await click('[data-translate]');assert.equal(await text('h1'),source.title);
      await context.unroute('**/data/news-zh.json');
      pass('local browser translator adapter and restore original');
    }
    await goto('hot/');assert((await p.locator('.hot-card').count())>0);
    await follow('.hot-content h2 a','story/');await click('[data-order]');
    assert.match(await text('[data-order]'),/最早/);
    await click('[data-share]');await click('#poster');assert(await q('#posterview canvas').isVisible());await close();
    await goto('hot/');
    await follow('a[href*="/stories/"]','stories/');
    const archived=await p.locator('.archive-story').count();
    if(archived){
      await q('#query').fill('no-such-publisher-123456');assert.equal(await p.locator('.archive-story').count(),0);
      await q('#query').fill('');await follow('.archive-story h3 a','story/');
      assert((await p.locator('.timeline-list [data-row]').count())>=2);
      assert.match(await attr('.return-row a','href'),/stories/);
      pass('multi-publisher story archive, search and original timeline');
    }
    await goto('topics/');await q('#query').fill('OpenAI');
    await click('[data-follow="openai"]');await follow('a[href*="id=openai"]','topic/');
    assert.equal(await attr('[data-follow]','aria-pressed'),'true');
    await click('[data-order]');assert.match(await text('[data-order]'),/最早/);
    await click('.milestones-only');
    assert.equal(await p.locator('.timeline-list [data-row]').count(),0);
    const yr=await attr('.timeline-list time','datetime')||await text('.timeline-list time');
    await click('[data-year="'+yr.slice(0,4)+'"]');
    assert((await p.locator('.timeline-list .historical time').allTextContents()).every(d=>d.startsWith(yr.slice(0,4))));
    pass('hot story, timeline order, historical milestones, year filter and follow state');
    await goto('daily/');
    await click('button[data-archive]');assert((await p.locator('#modal [aria-current]').count())>0);
    await close();
    for(const tab of ['weekly','monthly','daily']){
      await follow('[data-tab="'+tab+'"]',tab+'/');
      const report=await download('[data-save-md]');assert.match(report.toString(),/# AI/);
      assert((await p.locator('.issue-item').count())>0);
    }
    pass('daily, weekly and monthly issue archive and downloads');
    await goto('leaderboard/');
    await follow('[data-tab=coding]','leaderboard/');
    await click('[data-view=price]');await q('#input').fill('1000000');await q('#output').fill('0');
    await q('#filter').selectOption('priced');await click('[data-sort=cost]');
    assert((await p.locator('.ranking tbody tr').count())>1);
    await click('[data-model-save]');assert.equal(await attr('[data-model-save]','aria-pressed'),'true');
    await p.locator('input[data-compare]').nth(0).check();await p.locator('input[data-compare]').nth(1).check();
    await click('[data-compare-now]');assert.equal(await p.locator('.model-comparison thead th').count(),3);await close();
    await click('[data-view=frontier]');
    assert((await p.locator('#graph circle.leader').count())>0);
    await click('.frontier .pill');assert((await text('.graph-detail')).length>5);
    assert.match((await download('#rank-export')).toString(),/LMArena/);
    pass('rank axes, price estimate, model comparison, frontier and CSV');
    await goto('free-tokens/');await click('[data-cycle=daily]');await click('[data-offer=workers-ai]');
    await click('#modal [data-record]');assert.equal(await attr('[data-record=workers-ai]','aria-pressed'),'true');
    await goto('free-tokens/');assert.equal(await attr('[data-record=workers-ai]','aria-pressed'),'true');
    await click('[data-claims]');await click('[data-undo]');
    assert.equal(await attr('[data-record=workers-ai]','aria-pressed'),'false');
    await click('[data-cycle=weekly]');
    await click('[data-record=napkin]');assert.equal(await attr('[data-record=napkin]','aria-pressed'),'true');
    await click('[data-record=napkin]');
    await click('[data-conversion]');await q('#currency input').fill('0');await click('#currency .primary');
    assert.match(await text('#rate-summary'),/美元/);
    await click('[data-conversion]');await click('#auto-rate');assert.match(await text('#rate-summary'),/ECB/);
    pass('credit collection, weekly claims, reload, history, undo and currency settings');
    await goto('prompts/');await click('[data-kind=learn]');await click('[data-pin=plain]');
    await click('[data-kind=saved]');assert.equal(await p.locator('.prompt-card').count(),1);
    await follow('.prompt-card h3 a','prompt/');
    await q('[data-field="0"]').fill('private draft <b>example</b>');assert.match(await text('#prompt-preview'),/private draft/);
    assert.equal(await p.locator('#prompt-preview b').count(),0);
    await click('[data-share]');assert(!(await text('#sharing')).includes('private draft'));await close();
    await click('[data-prompt-copy]');assert.match(await p.evaluate(()=>navigator.clipboard.readText()),/private draft/);
    pass('prompt search, favorites, placeholders and local input isolation');
    await goto('agent/');const file=await download('[download="SKILL.md"]');assert.match(file.toString(),/ainews-riemann-service/);
    await click('[data-section=rss]');assert.equal(await p.locator('.feed-urls li').count(),6);
    assert.equal(await p.locator('a[href*="/feed/category/"]').count(),6);
    await click('[data-section=markdown]');assert.equal(await p.locator('.feed-urls li').count(),14);
    assert((await attr('a[href*="/llms.txt"]','href')).startsWith(serviceURL));
    if(online&&!mock){
      for(const tab of ['api','mcp']){
        await click('[data-section="'+tab+'"]');await click('#run');await q('#api-result [data-save-json]').waitFor({timeout:23000});
        const result=JSON.parse((await download('[data-save-json]')).toString());
        if(tab==='api')assert(result.items.length);else assert.equal(result.result.tools.length,12);
      }
    }
    pass('local Skill and six RSS links'+(online&&!mock?', public API and MCP':''));
    await goto('feedback/?kind=offer');assert.equal(await q('select[name=kind]').inputValue(),'offer');
    assert(await q('textarea').evaluate(n=>!n.checkValidity()));
    if(mock){
      await q('textarea').fill('Test submission to local, disposable DB');await click('#feedback-form button[type=submit]');
      await q('[data-receipt]').waitFor();
      assert.equal((await local.DB.prepare('SELECT count(*) AS n FROM feedback').first()).n,1);
      pass('feedback confirmation into disposable local database');
    }
    await goto('more/');
    const json=await download('#export-data');assert(JSON.parse(json).updates.length>2);
    await click('#clear-device');await click('#clear-confirm');
    await q('#import-file').setInputFiles({name:'reading.json',mimeType:'application/json',buffer:json});
    await p.waitForFunction(()=>document.querySelector('#counts').textContent.includes('1 常用'));
    await click('.account-page [data-mode=dark]');assert.equal(await attr('html','data-theme'),'dark');
    await q('.account-page [data-font]').selectOption('large');assert.equal(await attr('html','data-font'),'large');
    if(online||mock){
      const [popup]=await Promise.all([context.waitForEvent('page',{timeout:35000}),click('.account-page [data-login]')]);
      await popup.waitForLoadState('domcontentloaded');
      if(mock){
        await popup.locator('#start').click();
        await p.waitForFunction(()=>document.querySelector('#sync-state').textContent.includes('上次同步'));
        const {n}=await local.DB.prepare('SELECT count(*) AS n FROM reader_items').first();assert(n>2);
        pass('local signed-in account popup and cross-origin data merge');
      } else {
        const signin=popup.locator('a[href*="/signin-with-chatgpt"]');await signin.waitFor({timeout:25000});
        assert(popup.url().startsWith(serviceURL+'/account'));assert.equal(await signin.getAttribute('target'),'_top');
        pass('production anonymous account popup with platform sign-in URL');
      }
      await popup.close();
    }
    if(mock){
      await goto('starred/');
      assert.match(await text('[data-row=old-story]'),/Archived public bookmark/);
      await follow('[data-open=old-story]','items/');
      assert.equal(await text('h1'),'Archived public bookmark');
      await goto('more/');
      pass('saved article recovered from the archive after sync on another device');
    }
    await Promise.all([p.waitForNavigation({timeout:45000}),click('.account-page [data-language=en]')]);
    await ready();assert.equal(await attr('html','lang'),'en');
    pass('data export, local clear and import, theme, type and language');
    assert.deepEqual(failures,[]);
  } catch(err) {
    console.error('FAILED',phone?'phone':'desktop',p.url(),failures);
    if(process.env.CAPTURE_DIR)await p.screenshot({path:process.env.CAPTURE_DIR+'/failure.png'});
    throw err;
  } finally {await context.close();local?.DB.close();}
}
(async()=>{
  const browser=await chromium.launch(options);
  try{
    for(const phone of process.env.PHONE==='1'?[true]:process.env.PHONE==='0'?[false]:[false,true])await exercise(browser,phone);
    console.log('PASS',passed,'workflows. No links to the reference host.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
