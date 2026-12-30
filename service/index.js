import { api, mcp, rss } from './api.js';
import { feedback, sync, account, pagesOrigin, pagesURL, fail } from './reader.js';
import { news } from './data.js';

const home=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>AINEWS API</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><style>
html{color-scheme:light dark;font:16px/1.7 system-ui}body{max-width:42rem;margin:12vh auto;padding:0 1.5rem}
a{color:inherit;text-underline-offset:.3em}li{padding:.45rem 0}small{color:#748486}
</style><main><small>AINEWS / API</small><h1>AI 动态与重置记录</h1>
<p>为 AINEWS 主站提供的只读数据服务。公开接口无需账号，时间按北京时间显示。</p><ul>
<li><a href="${pagesURL}">重置监控</a> · <a href="${pagesURL}featured/">资讯首页</a></li>
<li><a href="${pagesURL}agent/">Agent 接入指南</a> · <a href="/api/v1/">JSON 接口</a> · <a href="/feed.xml">RSS</a></li>
<li><a href="/account">登录与个人同步</a> · <a href="${pagesURL}privacy/">隐私说明</a></li>
</ul></main></html>`;

async function route(req,url,env,ctx) {
  const path=url.pathname.replace(/\/+$/,'') || '/';
  if(req.method==='OPTIONS') return new Response(null,{status:204});
  if(path==='/mcp' || path==='/api/mcp') return mcp(req,env,ctx);
  if(path==='/api/sync'||path==='/api/feedback') {
    const origin=req.headers.get('origin');
    if(req.method!=='GET' && origin!==url.origin && origin!==pagesOrigin) return fail(403,'Invalid origin');
    return path==='/api/sync' ? sync(req,env) : feedback(req,env);
  }
  if(!['GET','HEAD'].includes(req.method)) return fail(405,'Unsupported method');
  if(path==='/')return new Response(home,{headers:{'content-type':'text/html; charset=utf-8'}});
  if(path==='/account')return account(req);
  if(path==='/health') {
    const result=await env.DB.prepare('SELECT count(*) AS n FROM feed_cache').first();
    return Response.json({ok:true,sources:result.n});
  }
  if(path==='/api/feed')return Response.json(await news(env,ctx));
  if(path==='/api/v1'||path.startsWith('/api/v1/')) {
    const data=await api(path.slice(8),url.searchParams,env,ctx);
    return data ? Response.json(data) : fail(404,'Not found');
  }
  const feed=path.match(/^\/(?:feed|rss\/([a-z]+))\.xml$/);
  if(feed) {
    const xml=await rss(feed[1]||'featured',env,ctx);
    if(xml) return new Response(xml,{headers:{'content-type':'application/rss+xml; charset=utf-8'}});
  }
  if(path==='/robots.txt') return new Response('User-agent: *\nDisallow: /account\nDisallow: /api/sync\nDisallow: /api/feedback\n');
  return fail(404,'Not found');
}

export default {
  async fetch(req,env,ctx) {
    const url=new URL(req.url);
    const privateRoute=['/account','/api/sync','/api/feedback'].includes(url.pathname.replace(/\/+$/,''));
    let res;
    try {res=await route(req,url,env,ctx);}
    catch(err) {
      if(err instanceof Response) res=err;
      else { console.error('Failed request',url.pathname,err?.name); res=fail(503,'Service temporarily unavailable'); }
    }
    const h=new Headers(res.headers);
    h.set('X-Content-Type-Options','nosniff');
    h.set('Referrer-Policy','no-referrer');
    h.set('X-Frame-Options','DENY');
    h.set('Access-Control-Allow-Methods','GET,HEAD,POST,OPTIONS,DELETE');
    h.set('Access-Control-Allow-Headers','Content-Type,Accept,MCP-Protocol-Version,Mcp-Session-Id,Last-Event-ID');
    h.set('Access-Control-Max-Age','600');
    if(privateRoute) {
      h.set('Vary','Origin');
      if(req.headers.get('origin')===pagesOrigin) {
        h.set('Access-Control-Allow-Origin',pagesOrigin);
        h.set('Access-Control-Allow-Credentials','true');
      }
    } else h.set('Access-Control-Allow-Origin','*');
    h.set('Cache-Control',privateRoute || req.method!=='GET' || !res.ok || url.pathname==='/health' ? 'no-store':'public, max-age=60');
    return new Response(req.method==='HEAD'?null:res.body,{status:res.status,headers:h});
  }
};
