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
