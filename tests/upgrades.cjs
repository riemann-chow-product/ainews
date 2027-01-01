// Run individual browser regressions with node tests/upgrades.cjs 01 02 ...
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const home=process.env.SITE_URL||'http://127.0.0.1:48081/ainews/';
const checks=[];
const test=(number,name,run)=>checks.push({number,name,run});

async function main() {
  const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser=await chromium.launch({executablePath:fs.existsSync(chrome)?chrome:undefined});
  const chosen=process.argv.slice(2);
  try{
    assert(chosen.every(n=>checks.some(test=>test.number===n)),'Unknown test');
    for(const {number,name,run} of checks){
      if(chosen.length&&!chosen.includes(number))continue;
      const c=await browser.newContext({viewport:{width:1440,height:960},colorScheme:'light',reducedMotion:'reduce',timezoneId:'Asia/Shanghai'});
      await c.route('**/*',route=>new URL(route.request().url()).origin===new URL(home).origin?route.continue():route.abort());
      const p=await c.newPage(),errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      p.setDefaultTimeout(7000);
      const get=s=>p.locator(s).first();
      const open=async path=>{
        await p.goto(home+path,{waitUntil:'domcontentloaded'});
        await p.locator('body[data-ready=true]').waitFor({state:'attached'});
        assert.equal(await get('#retry').count(),0,path);
      };
      const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+p.url());
      try {
        await run({p,c,get,open,fits});
        await fits();
        assert.deepEqual(errors,[]);
        console.log('PASS',number,name);
      }catch(error){console.error('FAIL',number,name,errors);throw error;}
      finally{await c.close();}
    }
  }finally{await browser.close();}
}
setImmediate(()=>main().catch(e=>{console.error(e);process.exitCode=1;}));

test('01','Shared identity and downloadable poster',async({get,open})=>{
  await open('daily/');
  assert.equal(await get('.wordmark .initials').evaluate(el=>getComputedStyle(el).fill),'rgb(65, 103, 233)');
  await get('.report-header .share').click();
  await get('#poster').click();
  const colors=await get('#posterview canvas').evaluate(el=>{
    const pixel=(x,y)=>[...el.getContext('2d').getImageData(x,y,1,1).data].slice(0,3);
    return [pixel(130,82),pixel(133,134),pixel(248,99)];
  });
  assert.deepEqual(colors,[[65,103,233],[255,255,255],[65,103,233]]);
});

test('02','Pin, collapse and track unread news',async({p,c,get,open,fits})=>{
  await p.clock.setFixedTime(new Date(require('../data/news.json').items[0].time+60000));
  await open('all/');
  assert(await get('.unread-count').isVisible());
  await get('[data-edit-nav]').click();
  await get('.pin-options [value="leaderboard"]').check();
  await p.keyboard.press('Escape');
  await get('.rail-toggle').click();
  await open('featured/');
  assert.equal(await get('#primary-nav a').getAttribute('data-route'),'leaderboard');
  assert.equal(await get('.rail-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(await get('.wordmark').isVisible(),false);
  await get('.rail-toggle').click();
  assert(await get('.wordmark').isVisible());
  assert.equal(await p.locator('#primary-nav [aria-current]').count(),1);
});

test('03','Remember density and keep headline actions available',async({p,c,get,open,fits})=>{
  await open('all/');
  const story=get('.feed-group .news-card:has(.summary)');
  const height=async()=>(await story.boundingBox()).height;
  const before=await height();
  await get('[data-density]').click();
  assert(await height()<before);
  assert(!await story.locator('.summary').isVisible());
  await open('featured/');
  assert.equal(await get('[data-density]').getAttribute('aria-pressed'),'true');
  for(const width of [320,390,1024,2259]){
    await p.setViewportSize({width,height:844});
    await fits();
    assert(await get('.feed-group [data-bookmark]').isVisible());
    assert(await get('.feed-group .source-action').isVisible());
  }
  await get('[data-density]').click();
  assert(await get('.feed-group .summary').isVisible());
});

test('04','Give at most one strong lead to each day without moving stories',async({p,c,get,open,fits})=>{
  await open('featured/');
  assert(await get('.lead-label').isVisible());
  for(const day of await p.locator('.day-block').all()){
    assert(await day.locator('.lead-label').count()<=1);
    for(const mark of await day.locator('.lead .score').all())assert(Number(await mark.textContent())>=80);
  }
  await get('[data-unread]').click();
  assert.equal(await p.locator('.lead-label').count(),0);
});

test('05','Bookmark and dialog motion respects reduced motion',async({p,c,get,open,fits})=>{
  await open('all/');
  const mark=get('[data-bookmark]');
  await mark.click();
  assert.equal(await mark.evaluate(el=>getComputedStyle(el.querySelector('svg')).animationName),'none');
  await mark.click();
  await p.emulateMedia({reducedMotion:'no-preference'});
  await mark.click();
  assert.equal(await mark.getAttribute('aria-pressed'),'true');
  assert.equal(await mark.evaluate(el=>getComputedStyle(el.querySelector('svg')).animationName),'saved-mark');
  await get('.heading [data-share]').click();
  assert.equal(await get('#sharing').evaluate(el=>getComputedStyle(el).animationName),'open-layer');
});

test('06','Keep night typography legible on surfaces and active states',async({p,c,get,open,fits})=>{
  await p.emulateMedia({colorScheme:'dark'});
  await open('featured/');
  const ratios=await p.evaluate(()=>{
    const vars=getComputedStyle(document.documentElement);
    const rgb=k=>vars.getPropertyValue('--'+k).trim().slice(1).match(/../g).map(c=>parseInt(c,16)/255);
    const l=k=>rgb(k).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],.05);
    return ['ink','secondary','quiet','accent','ok','amber'].map(key=>l(key)/l('surface')).concat(l('accent')/l('active'));
  });
  assert(ratios.every(r=>r>=4.5),JSON.stringify(ratios));
  assert.equal(await get('meta[name=theme-color]').getAttribute('content'),'#10141c');
  await get('.actions [data-switch-theme]').click();
  assert.equal(await get('html').getAttribute('data-theme'),'light');
});

test('07','Bottom sheet, calendar swipes and guarded category gestures',async({p,c,get,open,fits})=>{
  await p.setViewportSize({width:375,height:812});
  const swipe=(selector,x,y,dx,dy)=>get(selector).evaluate((el,[x,y,dx,dy])=>{
    const touch=(clientX,clientY)=>new Touch({identifier:1,target:el,clientX,clientY});
    el.dispatchEvent(new TouchEvent('touchstart',{touches:[touch(x,y)],bubbles:true}));
    el.dispatchEvent(new TouchEvent('touchend',{changedTouches:[touch(x+dx,y+dy)],bubbles:true}));
  },[x,y,dx,dy]);
  await open('all/');
  await get('.mobile-actions [data-filter]').click();
  const sheet=await get('.filter-dialog').boundingBox();
  assert(Math.abs(sheet.y+sheet.height-812)<2);
  await p.keyboard.press('Escape');
  await swipe('#feed-list',10,180,120,0);
  await swipe('#feed-list',245,180,-140,200);
  assert.equal(new URL(p.url()).searchParams.get('channel'),null);
  await swipe('#feed-list',245,180,-140,2);
  assert.equal(new URL(p.url()).searchParams.get('channel'),'first');
  await open('codex-reset/?date=2026-12-30');
  await swipe('.picker',90,450,140,6);
  assert.equal(new URL(p.url()).searchParams.get('date'),'2026-11-30');
  await swipe('.picker',260,450,-130,-8);
  assert.equal(new URL(p.url()).searchParams.get('date'),'2026-12-30');
});

test('08','Chinese by default, immediate originals and local translation',async({p,c,get,open,fits})=>{
  const sample=require('../data/news.json').items.find(r=>r.id==='s1vri5-1qx8q4');
  await c.addInitScript(()=>{
    Object.defineProperty(window,'Translator',{configurable:true,value:{
      availability:async()=>localStorage.nativeTest?'available':'unavailable',
      create:async()=>({translate:async text=>'译文 '+text})
    }});
  });
  const path='items/?id='+sample.id;
  await open(path);
  await get('h1[data-translated]').waitFor();
  assert.match(await get('h1').textContent(),/智能体/);
  assert.match(await get('.article-summary').textContent(),/0.25 美元/);
  await get('[data-translate]').click();
  assert.equal(await get('h1').textContent(),sample.title);
  await open(path);
  await get('[data-translate]').waitFor();
  assert.equal(await get('h1').textContent(),sample.title);
  await get('[data-translate]').click();
  await p.evaluate(()=>localStorage.nativeTest='1');
  await c.route('**/data/news-zh.json',r=>r.fulfill({json:{}}));
  await open(path);
  await get('h1[data-translated]').waitFor();
  assert.match(await get('h1').textContent(),/^译文 /);
  await get('[data-translate]').click();
  assert.equal(await get('h1').textContent(),sample.title);
});

test('09','Daily picks, reading progress and offline issue dates',async({p,c,get,open,fits})=>{
  await open('featured/');
  await get('.brief-link').click();
  await get('.brief-entry').waitFor();
  const count=await p.locator('.brief-entry').count();
  assert(count>=5&&count<=8);
  await get('[data-finish]').click();
  assert.equal(await get('.brief-progress progress').evaluate(el=>el.value),1);
  await open('brief/');
  assert.equal(await get('.brief-progress progress').evaluate(el=>el.value),1);
  await get('[data-finish]').click();
  assert.equal(await get('.brief-progress progress').evaluate(el=>el.value),0);
  await p.setViewportSize({width:320,height:680});
});

test('10','Open individual sources on a bilingual story without losing filters',async({p,c,get,open,fits})=>{
  const feed=require('../data/news.json');
  const items=['Google releases Gemini 4.1','谷歌正式发布 Gemini 4.1 模型','Google releases Gemini 4.2'].map((title,index)=>({
    ...feed.items[index],title,id:'post-'+index,score:84,source:index?'aws':'deepmind'
  }));
  await c.route('**/data/news.json',r=>r.fulfill({json:{...feed,items}}));
  await open('all/');
  assert.equal(await p.locator('.feed-group [data-row]').count(),2);
  await get('.coverage-links summary').click();
  assert.match(await get('.coverage-links a').textContent(),/4.1/);
  await get('[data-unread]').click();
  assert.equal(await p.locator('.feed-group [data-row]').count(),3);
});

test('11','Reading prompts stay distinct from the publication',async({p,c,get,open,fits})=>{
  await open('brief/');
  await get('.brief-context summary').click();
  assert.equal(await get('.brief-context').locator('dt').count(),2);
  await open('items/?id=s1vri5-1qx8q4');
  assert.equal(await p.locator('.insight-panel dt').count(),3);
  assert.match(await get('.insight-note').textContent(),/标题与栏目/);
  await p.setViewportSize({width:320,height:680});
});

test('12','Follow interests, select a home page and preserve deep links',async({p,c,get,open,fits})=>{
  await open('foryou/');
  await get('[data-interest]').click();
  assert(await get('#personal-feed [data-row]').isVisible());
  assert.match(await get('.why-recommended').textContent(),/关注/);
  await get('[data-home]').click();
  await open('');
  await p.waitForURL('**/foryou/');
  await get('#personal-feed [data-row]').waitFor();
  await open('?date=2026-12-30');
  assert.equal(await get('[data-day][aria-selected=true]').getAttribute('data-day'),'2026-12-30');
  await open('more/');
  await get('#view [data-home-page]').selectOption('featured');
  await open('');
  await p.waitForURL('**/featured/');
});

test('13','Resume at the same article after new stories arrive',async({p,c,get,open,fits})=>{
  const feed=require('../data/news.json');
  let changed=false;
  const newer={...feed.items[0],id:'new-a',time:feed.items[0].time+30000,title:'Extra independent report on commodity exchanges'};
  await c.route('**/data/news.json',r=>r.fulfill({json:changed?{...feed,items:[newer,...feed.items]}:feed}));
  await open('all/');
  const anchor=p.locator('#feed-list [data-row]').nth(15);
  await anchor.evaluate(el=>el.scrollIntoView({block:'start'}));
  const id=await anchor.getAttribute('data-row');
  await open('about/');
  changed=true;
  await open('all/');
  await get('.new-arrivals').waitFor();
  await p.waitForFunction(id=>Math.abs(document.querySelector('[data-row="'+id+'"]').getBoundingClientRect().top-20)<36,id);
  assert.match(await get('.new-arrivals').textContent(),/新增 1 条/);
  await get('.new-arrivals').click();
  await p.waitForFunction(()=>scrollY===0);
});

test('14','Search destinations, histories, tools and models by keyboard',async({p,c,get,open,fits})=>{
  await open('about/');
  await p.keyboard.press('Control+k');
  const input=get('#jump-query');
  await input.fill('GPT');
  await get('#matches [href*="/leaderboard/"]').waitFor();
  await input.fill('GitHub');
  await get('#matches [href*="/items/"]').waitFor();
  await input.fill('今日必读');
  await p.keyboard.press('ArrowDown');
  assert.equal(await input.getAttribute('aria-activedescendant'),'match-1');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Enter');
  await p.waitForURL('**/brief/');
  await get('.brief-entry').waitFor();
  await p.keyboard.press('Meta+k');
  await get('#matches [href*="/search/"]').waitFor();
  assert.match(await get('#matches').textContent(),/最近搜索/);
  await p.keyboard.press('Escape');
  assert(!await get('dialog[open]').isVisible());
});

test('15','Lead story, accurate issue metrics and responsive report columns',async({p,c,get,open,fits})=>{
  for(const route of ['daily','weekly','monthly']){
    await p.setViewportSize({width:2259,height:1123});
    await open(route+'/');
    assert.match(await get('.cover-time').textContent(),/分钟/);
    const count=await p.locator('.issue-item').count();
    assert.equal(Number(await get('.issue-cover dd').textContent()),count);
    const mix=await p.locator('.issue-mix meter').evaluateAll(rows=>rows.reduce((n,r)=>n+r.value,0));
    assert.equal(mix,count);
    assert.notEqual(await get('.issue-cover a').getAttribute('href'),await get('.issue-highlights a').getAttribute('href'));
    await p.setViewportSize({width:320,height:700});await fits();
  }
});

test('16','Consent, unsubscribe, RSS and one alert per confirmed event',async({p,c,get,open,fits})=>{
  await c.addInitScript(()=>{
    Object.defineProperty(window,'Notification',{value:{permission:'default',requestPermission:async()=>{
      localStorage.asked='yes';return 'denied';
    }}});
  });
  await open('codex-reset/');
  await get('[data-reset-alerts]').click();
  assert.equal(await p.evaluate(()=>localStorage.asked),undefined);
  assert.match(await get('.subscription-options input').inputValue(),/feed\/resets\/codex\.xml$/);
  assert.match(await get('.subscription-options a').getAttribute('href'),/blogtrottr/);
  await get('[data-alert-toggle]').click();
  await p.waitForFunction(()=>localStorage.asked);
  assert.match(await get('[data-alert-state]').textContent(),/站内/);
  await p.keyboard.press('Escape');
  const events=[{id:'fixture',kind:'reset',date:new Date().toISOString().slice(0,10),time:'12:30'}];
  await c.route('**/api/v1/codex-resets',r=>r.fulfill({json:{product:'codex',events}}));
  await open('about/');
  await get('#toast').waitFor();
  assert.match(await get('#toast').textContent(),/Codex/);
  await open('about/');
  assert(!await get('#toast').isVisible());
  await c.unroute('**/api/v1/codex-resets');
  await open('codex-reset/');
  await get('[data-reset-alerts]').click();
  await get('[data-alert-toggle]').click();
  assert.equal(await get('[data-reset-alerts]').getAttribute('aria-pressed'),'false');
});

test('17','Reset interval and hour distributions across time windows',async({p,c,get,open,fits})=>{
  await open('codex-reset/');
  await get('.trend-open').click();
  assert.equal(await get('#trend-window').inputValue(),'90');
  await get('#trend-window').selectOption('0');
  assert.equal(await p.locator('#trend-results meter').count(),11);
  const n=await get('.trend-deck b').innerText();
  assert(+n>0);
  await p.setViewportSize({width:340,height:780});
  await get('#trend-window').selectOption('30');
  assert(+await get('.trend-deck b').innerText()<=+n);
  await get('.trends summary').click();
  assert.equal(await get('#trend-results').isVisible(),false);
});

test('18','Five-platform dashboard, saved mode and dated calendar links',async({p,c,get,open,fits})=>{
  await open('codex-reset/');
  await get('.all-monitors').click();
  await get('[data-platform=codex]').waitFor();
  assert.equal(await p.locator('[data-platform]').count(),5);
  assert.equal(await p.locator('.activity-strip > *').count(),70);
  await get('#monitor-sync').click();
  await get('#monitor-sync:enabled').waitFor();
  assert.match(await get('#monitor-state').innerText(),/0 \/ 5/);
  await p.setViewportSize({width:320,height:730});
  await fits();
  await get('[data-platform=claude] h2 a').click();
  await get('#days button').waitFor();
  assert.match(p.url(),/claude-reset\//);
});

test('19','Opt-in credit reminders, calendar export, expiry and removal',async({p,c,get,open,fits})=>{
  await c.addInitScript(()=>{Object.defineProperty(window,'Notification',{value:{permission:'denied'}});});
  await open('free-tokens/');
  const bell=get('[data-offer-bell=workers-ai]');
  await bell.click();
  const calendar=p.waitForEvent('download');
  await get('[data-ical]').click();
  assert.equal((await calendar).suggestedFilename(),'ainews-workers-ai.ics');
  await get('#offer-reminder button[type=submit]').click();
  await get('[data-offer-bell=workers-ai][aria-pressed=true]').waitFor();
  await get('#collection-view').selectOption('watch');
  assert.equal(await p.locator('.offer[data-id]').count(),1);
  await p.evaluate(()=>{
    const pref=JSON.parse(localStorage['ainews:offer-alerts']);
    pref['workers-ai'].expiry=Date.now()+600000;
    localStorage['ainews:offer-alerts']=JSON.stringify(pref);
  });
  await open('about/');
  assert.match(await get('#toast').innerText(),/到期/);
  await open('free-tokens/');
  await p.setViewportSize({width:340,height:760});
  await bell.click();await fits();
  await get('[data-unwatch]').click();
  assert.equal(await bell.getAttribute('aria-pressed'),'false');
});

test('20','Dated historical rates, one notification per change and removal',async({p,c,get,open,fits})=>{
  await c.addInitScript(()=>{Object.defineProperty(window,'Notification',{value:{permission:'denied'}});});
  const id='deepseek/deepseek-v4-pro';
  await open('leaderboard/?prices='+encodeURIComponent(id));
  await get('.rate-chart').waitFor();
  assert.equal(await p.locator('.rate-chart svg').count(),2);
  await get('.rate-panel summary').click();
  assert(await p.locator('.rate-log tbody tr').count()>=8);
  assert.match(await get('.rate-log a').getAttribute('href'),/github.com\/anomalyco\/models.dev\/tree\//);
  await get('[data-rate-watch]').click();
  assert.equal(await get('[data-rate-watch]').getAttribute('aria-pressed'),'true');
  const newer={checkedAt:Date.now()+100000,rates:{[id]:[.22,.88]}};
  await c.route('**/api/v1/price-history',r=>r.fulfill({json:newer}));
  await open('about/');
  await get('#toast').waitFor();
  assert.match(await get('#toast').innerText(),/价格变动/);
  await open('about/');
  assert(!await get('#toast').isVisible());
  await open('leaderboard/?view=price');
  await get('[data-manage-rates]').click();
  await get('[data-remove-rate]').click();
  assert.equal(await p.locator('[data-remove-rate]').count(),0);
  await p.keyboard.press('Escape');
  await get('[data-prices]').click();
  await get('.rate-chart').waitFor();
  await p.setViewportSize({width:320,height:700});
  assert(await get('#modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
});

test('21','Task profiles, cost limits, rankings and price details',async({p,c,get,open,fits})=>{
  await open('leaderboard/');
  await get('.finder-link').click();
  await get('.advisor-row').waitFor();
  await get('[data-task=writing]').click();
  assert.match(await get('.advisor-row').innerText(),/创意写作 #/);
  await get('[data-task=reasoning]').click();
  assert.match(await get('.advisor-row').innerText(),/数学 #.*高难度问题 #/);
  await get('input[name=budget]').fill('0.000001');
  assert.equal(await p.locator('.advisor-row').count(),0);
  assert.match(await get('.advisor-results').innerText(),/最低/);
  await get('input[name=budget]').fill('25');
  await get('select[name=priority]').selectOption('cost');
  const costs=await p.locator('.advisor-cost strong').evaluateAll(nodes=>nodes.map(x=>Number(x.innerText.slice(1))));
  assert(costs.length>1&&costs.every((x,i)=>x<=25&&(!i||x>=costs[i-1])));
  assert.match(p.url(),/task=reasoning/);
  await p.reload();await get('.advisor-row').waitFor();
  assert.equal(await get('[data-task=reasoning]').getAttribute('aria-pressed'),'true');
  await p.setViewportSize({width:320,height:720});await fits();
  await get('[data-result]').click();await get('.rate-chart').waitFor();
});

test('22','Official platform states, incidents and stale fallback',async({p,c,get,open,fits})=>{
  await open('status/');
  assert.equal(await p.locator('.platform-card').count(),6);
  assert.equal(await p.locator('.platform-card [data-health=unknown]').count(),6);
  await get('#platform-filter').selectOption('openai');
  assert.match(await get('.service-event').textContent(),/OpenAI/);
  await get('[data-status-filter=resolved]').click();
  assert.match(await get('.service-event').textContent(),/恢复/);
  await c.route('**/api/v1/platform-status',r=>r.fulfill({json:{services:[
    {id:'openai',state:'disruption',checkedAt:Date.now(),records:[{id:'test',name:'API delay',state:'monitoring',
      url:'https://status.openai.com/',last:Date.now(),reported:Date.now()}]},
    {id:'claude',state:'normal',checkedAt:Date.now()-2*3600000,records:[]}
  ]}}));
  await get('[data-status-refresh]').click();
  await get('[data-provider=openai] [data-health=disruption]').waitFor();
  assert.equal(await p.locator('[data-provider=claude] [data-health=unknown]').count(),1);
  await get('[data-status-filter=active]').click();
  assert.match(await get('.service-event').innerText(),/API delay/);
  await p.setViewportSize({width:320,height:680});await fits();
  await get('[data-choose-service=github]').click();
  assert.equal(await get('#platform-filter').inputValue(),'github');
});

test('23','Keep historical sources independent and recover from interrupted translation downloads',async({p,c,get,open,fits})=>{
  await p.clock.install({time:new Date('2027-01-01T04:15:00Z')});
  const latest={id:'2138805081932001443',kind:'reset',date:'2027-01-01',time:'09:10',precision:'minute',
    sources:[{author:'thsottiaux',posted:'2027-01-01 09:10',url:'https://x.com/thsottiaux/status/2138805081932001443',excerpt:'New year message'}]};
  const seed=require('../data/resets.json').entries.codex;
  await c.route('**/api/v1/codex-resets',r=>r.fulfill({json:{product:'codex',checkedAt:Date.now(),events:[latest,...seed]}}));
  await open('?date=2026-12-30');
  await p.waitForFunction(()=>document.body.dataset.source==='online');
  assert.equal(await get('#day-title time').getAttribute('datetime'),'2026-12-30');
  await get('.original > summary').click();
  await get('#original blockquote').waitFor({state:'visible'});
  assert.match(await get('#original blockquote').innerText(),/全量重置/);
  await get('#original .english summary').click();
  assert.equal(await get('#original [lang=en]').innerText(),'New year message');
  await get('.original > summary').click();
  await get('#original').waitFor({state:'hidden'});
  assert.equal(await get('#day-title time').getAttribute('datetime'),'2026-12-30');
  await get('#detail .english summary').click();
  assert.notEqual(await get('#detail [lang=en]').innerText(),'New year message');
  const sample=require('../data/news.json').items.find(r=>r.id==='s1vri5-1qx8q4');
  await c.route('**/data/news-zh.json',r=>r.fulfill({json:{}}));
  await c.addInitScript(()=>{
    let attempts=0;
    Object.defineProperty(window,'Translator',{configurable:true,value:{
      availability:async()=> 'downloadable',
      create:({signal})=>{
        signal.addEventListener('abort',()=>localStorage.aborts=String(+(localStorage.aborts||0)+1));
        return ++attempts<3?new Promise(()=>{}):Promise.resolve({translate:async()=> '重试成功'});
      }
    }});
  });
  await open('items/?id='+sample.id);
  await get('[data-translate]').click();
  assert.match(await get('[data-translate]').innerText(),/取消/);
  await get('[data-translate]').click();
  await p.waitForFunction(()=>localStorage.aborts==='1');
  assert.equal(await get('h1').innerText(),sample.title);
  await get('[data-translate]').click();
  await p.clock.fastForward(76000);
  assert.match(await get('.translate-controls [role=status]').textContent(),/超时/);
  assert.equal(await p.evaluate(()=>localStorage.aborts),'2');
  await get('[data-translate]').click();
  await get('h1[data-translated]').waitFor();
  assert.equal(await get('h1').innerText(),'重试成功');
});

test('24','Preserve earlier observations when the leaderboard refreshed more recently',async({p,c,get,open,fits})=>{
  const data=require('../data/leaderboard.json');
  const id='deepseek/deepseek-v4-pro';
  const stamp=Date.parse('2027-01-01T10:30:00Z');
  const quote=data.models.find(m=>m.provider+'/'+m.modelId===id);
  let checkedAt=stamp-22*60000;
  const observed=[{day:'2026-12-30',input:0.33,output:1.45},{day:'2027-01-01',input:0.22,output:0.88}];
  await c.route('**/api/v1/leaderboard',r=>r.fulfill({json:{...data,asOf:'2027-01-01',checkedAt:stamp,stale:false}}));
  await c.route('**/api/v1/price-history?*',r=>r.fulfill({json:{checkedAt,history:observed,model:id,stale:false}}));
  const path='leaderboard/?prices='+encodeURIComponent(id);
  await open(path);
  await p.waitForFunction(()=>document.querySelector('.rate-log')?.textContent.includes('2026-12-30'));
  const cells=p.locator('.rate-log tr td:first-child');
  const days=await cells.allTextContents();
  assert.equal(days[0],'2027-01-01');
  assert.equal(days[1],'2026-12-30');
  assert.equal(new Set(days).size,days.length);
  assert.equal(await p.locator('.rate-chart').first().locator('circle').count(),days.length);
  await get('[data-rate-series] summary').click();
  assert.equal(await get('.rate-log tbody td:nth-child(2)').innerText(),'$'+quote.input);
  checkedAt=stamp+60000;
  await open(path);
  await p.waitForFunction(()=>document.querySelector('.rate-log tbody td:nth-child(2)')?.textContent==='$0.22');
  await get('[data-rate-series] summary').click();
  assert.equal(await get('.rate-log tbody td:nth-child(2)').innerText(),'$0.22');
  assert.equal(await cells.count(),days.length);
});
