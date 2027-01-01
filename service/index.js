import { api, mcp, rss, resetFeed } from './api.js';
import { feedback, sync, account, pagesOrigin, pagesURL, fail } from './reader.js';
import { openAPI, agentGuide } from './discovery.js';
import { markdown } from './markdown.js';
import { news } from './data.js';
import { serviceBrand, serviceHead } from './view.js';

const home=`<!doctype html><html lang="zh-CN"><head>${serviceHead}<title>AINEWS API</title></head>
<main>${serviceBrand}<h1>AI 动态与重置记录</h1>
<p>为 AINEWS 主站提供的只读数据服务。公开接口无需账号，时间按北京时间显示。</p><ul>
<li><a href="${pagesURL}">重置监控</a><a href="${pagesURL}featured/">资讯首页</a></li>
<li><a href="${pagesURL}agent/">Agent 接入指南</a><a href="/api/v1/">JSON 接口</a><a href="/feed.xml">RSS</a></li>
<li><a href="/account">登录与个人同步</a><a href="${pagesURL}privacy/">隐私说明</a></li>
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
  if(path==='/openapi-v1.json')return Response.json(openAPI);
  if(path==='/llms.txt')return new Response(agentGuide,{headers:{'content-type':'text/plain; charset=utf-8'}});
  const agent=path.match(/^\/api\/v1\/agent(?:\/([a-z-]+))?$/);
  if(agent){
    const content=await markdown(agent[1],url.searchParams,env,ctx);
    return content?new Response(content,{headers:{'content-type':'text/markdown; charset=utf-8'}}):fail(404,'No matching resource');
  }
  if(path==='/api/feed')return Response.json(await news(env,ctx));
  if(path==='/api/v1'||path.startsWith('/api/v1/')) {
    const data=await api(path.slice(8),url.searchParams,env,ctx);
    return data ? Response.json(data) : fail(404,'Not found');
  }
  const resets=path.match(/^\/feed\/resets\/([a-z-]+)\.xml$/);
  if(resets){
    const xml=await resetFeed(resets[1],env,ctx);
    if(xml)return new Response(xml,{headers:{'content-type':'application/rss+xml; charset=utf-8'}});
  }
  const feed=path.match(/^\/(?:feed|(?:feed|rss)\/([a-z]+)|feed\/category\/([a-z-]+))\.xml$/);
  if(feed) {
    const xml=await rss(feed[1]||'featured',env,ctx,feed[2]);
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
    h.set('Access-Control-Allow-Headers','Content-Type,Accept,If-None-Match,MCP-Protocol-Version,Mcp-Session-Id,Last-Event-ID');
    h.set('Access-Control-Max-Age','600');
    if(privateRoute) {
      h.set('Vary','Origin');
      if(req.headers.get('origin')===pagesOrigin) {
        h.set('Access-Control-Allow-Origin',pagesOrigin);
        h.set('Access-Control-Allow-Credentials','true');
      }
    } else h.set('Access-Control-Allow-Origin','*');
    h.set('Cache-Control',privateRoute || req.method!=='GET' || !res.ok || url.pathname==='/health' ? 'no-store':'public, max-age=60');
    let body=res.body;
    if(!privateRoute&&res.ok&&['GET','HEAD'].includes(req.method)&&url.pathname!=='/health'){
      body=await res.arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',body);
      const tag='W/"'+Array.from(new Uint8Array(digest,0,16),n=>n.toString(16).padStart(2,'0')).join('')+'"';
      h.set('ETag',tag);
      h.set('Access-Control-Expose-Headers','ETag');
      const tags=(req.headers.get('If-None-Match')||'').split(',').map(v=>v.trim().replace(/^W\//,''));
      if(tags.includes('*')||tags.includes(tag.slice(2)))return new Response(null,{status:304,headers:h});
    }
    return new Response(req.method==='HEAD'?null:body,{status:res.status,headers:h});
  }
};
