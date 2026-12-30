const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { chromium }=require('playwright');
const root=process.env.SITE_URL||'http://127.0.0.1:48081/ainews/';
const offline=process.env.FALLBACK==='1';
const dir=process.env.CAPTURE_DIR;
if(dir)fs.mkdirSync(dir,{recursive:true});
const options={headless:true};
const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if(fs.existsSync(chrome))options.executablePath=chrome;
if(process.env.HTTPS_PROXY)options.proxy={server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'};
const siteOrigin=new URL(root).origin;
const externalRef=s=>/(^|\.)aihot\.news$/i.test(new URL(s).hostname);
const seed=require('../data/news.json');
const sample=seed.items[0].id;
const tests=[];
async function audit(browser,mobile,views){
  const context=await browser.newContext({viewport:mobile?{width:375,height:812}:{width:1440,height:960},
    hasTouch:mobile,isMobile:mobile,colorScheme:mobile?'dark':'light',locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  const errors=[],badLinks=[],failed=[],unexpected=[];
  context.on('request',req=>{if(externalRef(req.url()))unexpected.push(req.url());});
  if(offline)await context.route('**/*',async route=>{
    const req=route.request();
    if(new URL(req.url()).origin!==siteOrigin)return route.abort();
    return route.continue();
  });
  const browserPage=await context.newPage();
  browserPage.setDefaultTimeout(13000);
  browserPage.on('pageerror',err=>errors.push([browserPage.url(),err.message]));
  browserPage.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes('Unable to open view'))errors.push([browserPage.url(),msg.text()]);});
  browserPage.on('response',res=>{if(res.status()>=400&&new URL(res.url()).origin===siteOrigin)failed.push([res.status(),res.url()]);});
  let story='',item='';
  for(const route of views) {
    const query=route==='items'?'?id='+(item||sample):route==='topic'?'?id=openai':route==='story'?'?id='+(story||sample):route==='prompt'?'?id=plain':'';
    const addr=root+(route?route+'/':'')+query;
    const response=await browserPage.goto(addr,{waitUntil:'domcontentloaded',timeout:65000});
    assert.equal(response.status(),200,addr);
    await browserPage.locator('body[data-ready=true]').waitFor({state:'attached',timeout:40000});
    if(!offline&&(!route||route.endsWith('-reset')))await browserPage.waitForFunction(()=>document.body.dataset.source,{},{timeout:30000});
    if(route==='hot')story=await browserPage.locator('.hot-content h2 a').first().evaluate(a=>new URL(a.href).searchParams.get('id')).catch(()=>sample);
    if(route==='all')item=await browserPage.locator('[data-row]').first().getAttribute('data-row');
    const measurement=await browserPage.evaluate(()=>{
      const heading=document.querySelector('h1');
      const url=new URL(location.href);
      return {url:url.pathname,page:document.body.dataset.page,source:document.body.dataset.source,title:heading?.textContent,
        retry:!!document.querySelector('#retry'),content:document.querySelector('#view')?.innerText.length,
        width:document.documentElement.scrollWidth,viewport:innerWidth,links:[...document.links].map(a=>a.href)};
    });
    const {links,...row}=measurement;
    badLinks.push(...links.filter(s=>externalRef(s)));
    if(row.width>row.viewport||!row.title||row.retry||row.content<10)errors.push(row);
    tests.push({...row,mobile});
    if(dir){
      const name=(route||'home')+(mobile?'-mobile':'-desktop');
      await browserPage.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
      fs.writeFileSync(path.join(dir,'routes.json'),JSON.stringify({time:new Date().toISOString(),root,offline,tests,errors,unexpected,badLinks,failed},null,2));
    }
    console.log(mobile?'phone':'wide',row.page,row.source||'local',row.width,row.content);
  }
  await context.close();
  assert.deepEqual({errors,badLinks,failed,unexpected},{errors:[],badLinks:[],failed:[],unexpected:[]});
}
(async()=>{
  const {routes}=await import('../lib/routes.js');
  const browser=await chromium.launch(options);
  try {
    const views=process.env.ROUTES?.split(',')||['',...Object.keys(routes)];
    for(const mobile of [false,true])await audit(browser,mobile,views);
    console.log('PASS',views.length,'routes on desktop and mobile',offline?'unavailable API':'online');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
