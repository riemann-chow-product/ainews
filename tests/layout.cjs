const assert=require('node:assert/strict');
const fs=require('node:fs');
const { chromium }=require('playwright');

// Use the bundled snapshot so typography, dates and hit targets are reproducible.
const root=process.env.SITE_URL||'http://127.0.0.1:48081/ainews/';
const host=new URL(root).origin;
const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const options={headless:true};
if(fs.existsSync(chrome))options.executablePath=chrome;
if(process.env.HTTPS_PROXY)options.proxy={server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'};
const presets=[
  [320,680,'light','en','large'],[375,812,'dark','zh','normal'],[390,844,'light','zh','normal'],
  [430,900,'dark','en','xl'],[768,1024,'light','zh','normal'],[860,900,'dark','zh','large'],
  [1024,768,'light','en','normal'],[1280,800,'dark','zh','normal'],[1440,960,'light','zh','normal'],
  [1920,1080,'light','zh','xl'],[2259,1123,'light','zh','normal'],[3440,1440,'dark','en','normal']
];

async function check(browser,[width,height,theme,lang,font]) {
  const phone=width<700;
  const c=await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:phone,isMobile:phone,
    locale:lang==='en'?'en-US':'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  try {
    await c.route('**/*',route=>new URL(route.request().url()).origin===host?route.continue():route.abort());
    await c.addInitScript(({lang,font})=>{
      localStorage.setItem('ainews:language',JSON.stringify(lang));
      localStorage.setItem('ainews:font',JSON.stringify(font));
    },{lang,font});
    const p=await c.newPage();
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(10000);
    await p.clock.setFixedTime(new Date('2026-12-31T01:00:00+08:00'));
    const get=selector=>p.locator(selector).first();
    async function open(path) {
      await p.goto(root+path,{waitUntil:'domcontentloaded'});
      await p.locator('body[data-ready=true]').waitFor({state:'attached'});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,width+'px at '+path);
      assert.equal(await get('#retry').count(),0);
      assert.equal(await get('html').getAttribute('data-theme'),theme);
      assert.deepEqual(errors,[]);
    }
    const fits=selector=>get(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1);
    const box=async selector=>{const b=await get(selector).boundingBox();assert.ok(b,selector+' must be visible');return b;};
    // Measure actual content relative to the end of the navigation rail, not the viewport center.
    async function fillsMain(selector) {
      if(width<1200)return;
      const main=await box('main'), content=await box(selector);
      const left=content.x-main.x,right=main.x+main.width-(content.x+content.width);
      assert(left>=16&&left<=41&&Math.abs(left-right)<=1,
        width+'px '+selector+' has '+left+'px and '+right+'px side gutters');
    }
    await open('?date=2026-12-30');
    await p.waitForFunction(()=>document.body.dataset.source);
    await p.evaluate(()=>Promise.all([...document.querySelectorAll('.product-tabs img')].map(i=>i.decode())));
    assert.equal(await p.locator('.product-tabs img').count(),5);
    assert(await fits('.product-tabs .tabs'));
    assert.equal(await get('[aria-selected=true]').getAttribute('data-day'),'2026-12-30');
    assert.equal(await get('[aria-current=date]').getAttribute('data-day'),'2026-12-31');
    if(lang==='en')assert.doesNotMatch(await get('#stats').innerText(),/次|天/);
    await fillsMain('.overview');
    await fillsMain('.panel');
    const cal=await box('.picker'), detail=await box('#detail');
    if(width>=860){
      assert(cal.x+cal.width<=detail.x);
      const panel=await box('.panel');
      assert(Math.abs(cal.x-panel.x)<1&&Math.abs(detail.x+detail.width-panel.x-panel.width)<1);
    }
    else assert(cal.y+cal.height<=detail.y+1);
    const nav=phone?'.dock':width>=1024?'.wide-links':'.rail-links';
    assert.match(await get(nav+' a[aria-current]').getAttribute('href'),/codex-reset/);
    if(phone&&lang==='zh') {
      const dock=await box('.dock');
      assert(cal.y+cal.height<=dock.y,'Keep the complete December calendar above the dock');
    }
    const brand=get('.logo .wordmark');
    assert.equal(await brand.isVisible(),width>=1024);
    assert.equal(await get('.logo').getAttribute('aria-label'),'AINEWS');
    if(width>=1024){
      const mark=await box('.logo img'), type=await box('.logo .wordmark'), side=await box('.sidebar');
      assert(mark.x+mark.width<type.x&&type.x+type.width<=side.x+side.width-12,'Keep the wordmark inside the sidebar');
      assert(Math.abs(mark.y+mark.height/2-type.y-type.height/2)<1,'Center the icon and wordmark together');
      const colors=()=>brand.evaluate(el=>[...el.querySelectorAll('path')].map(path=>getComputedStyle(path).fill));
      const original=await colors();
      await get('.actions [data-switch-theme]').click();
      assert.notEqual(await get('html').getAttribute('data-theme'),theme);
      assert.notDeepEqual(await colors(),original,'Adapt the wordmark to the selected theme');
      await get('.actions [data-switch-theme]').click();
    }
    await open('minimax-reset/?date=2026-12-04');
    assert.equal(await p.locator('[aria-selected=true] .dot.credit').count(),2);
    await open('featured/');
    if(phone)assert(await get('.mobile-brand img').isVisible());
    if(lang==='zh'&&phone)assert(await fits('#channels .tabs'));
    await fillsMain('.feed-layout');
    const cards=p.locator('.news-card');
    const first=await cards.nth(0).boundingBox(),second=await cards.nth(1).boundingBox();
    assert(first.y+first.height<=second.y+1,'Stories should stack vertically');
    if(await get('.peek-hot').isVisible()){
      assert.equal(await p.locator('.mini-hot li:visible').count(),2);
      await get('.peek-hot').click();
      assert(await p.locator('.mini-hot li:visible').count()>2);
      await get('.peek-hot').click();
    }
    if(phone){await get('.mobile-actions .share').click();await get('#sharing [data-close]').click();}
    await open('daily/');
    await fillsMain('.report-layout');
    if(width>=1200){
      const history=await box('.periods'), issue=await box('.issue'), reports=await box('.report-layout');
      assert(history.x+history.width<issue.x&&Math.abs(issue.x+issue.width-reports.x-reports.width)<1);
      if(width>=1920){
        const headlines=p.locator('.issue-highlights li');
        const a=await headlines.nth(0).boundingBox(),b=await headlines.nth(1).boundingBox();
        assert(a.x+a.width<=b.x+1&&Math.abs(a.y-b.y)<1,'Wide digest highlights should sit side by side');
        const pair=p.locator('.issue-section:has(.issue-item + .issue-item) .issue-item');
        const one=await pair.nth(0).boundingBox(),two=await pair.nth(1).boundingBox();
        assert(one.x+one.width<two.x&&Math.abs(one.y-two.y)<1,'Place digest entries side by side when space permits');
      }
    }
    assert(await get('.issue-highlights').evaluate(el=>[...el.querySelectorAll('b')].every(n=>
      n.offsetHeight<=parseFloat(getComputedStyle(n).lineHeight)+1)),'Keep each highlight number on one line');
    await open('status/');
    await fillsMain('.platform-cards');
    if(width>=1024){
      const nav=await box('.wide-links'),current=await box('.wide-links [aria-current]');
      assert(current.y>=nav.y-1&&current.y+current.height<=nav.y+nav.height+1,'Active platform status link must be fully visible');
      if(height>=900)assert(await get('.wide-links').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Desktop navigation is clipped');
    }
    await open('advisor/');
    await fillsMain('.advisor-layout');
    await open('monitors/');
    await fillsMain('.monitors');
    await open('leaderboard/');
    if(phone&&lang==='zh'){
      assert(await fits('#view > .tabs'));
      const score=await box('.ranking tbody td:nth-child(4)');
      assert(score.x+score.width<=width+1,'Show full score beside the model');
    }
    if(width>=1200){
      await fillsMain('.ranking');
      for(const [route,selector] of [
        ['all/','.feed-group'],['hot/','.hot-grid'],['stories/','#archive-list'],
        ['topics/','#topic-cards'],['prompts/','.tile-grid'],['prompt/?id=plain','.prompt-workspace'],
        ['more/','.account-grid'],['agent/','.agent-page > .paper'],['feedback/','.feedback-box']
      ]){
        await open(route);
        await fillsMain(selector);
        if(route==='all/'&&width>=1920){
          const row='.news-card:has(.summary)';
          const headline=await box(row+' h3'),summary=await box(row+' .summary');
          assert(headline.x+headline.width<summary.x,'Keep the summary beside the headline on wide feeds');
        }
      }
    }
    console.log('PASS',width,height,theme,lang,font);
  }finally{await c.close();}
}

(async()=>{
  const browser=await chromium.launch(options);
  try {
    for(const preset of presets)await check(browser,preset);
    console.log('PASS',presets.length,'responsive presets, including full-width desktop views');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
