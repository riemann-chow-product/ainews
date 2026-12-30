import { validUpdate } from '../lib/sync.js';
export const pagesOrigin='https://riemann-chow-product.github.io';
export const pagesURL=pagesOrigin+'/ainews/';

export function userOf(req) {
  const id=req.headers.get('oai-authenticated-user-id');
  const email=req.headers.get('oai-authenticated-user-email');
  return id && email ? id : null;
}
export function fail(status,message) {
  return Response.json({error:message},{status});
}
async function body(req,max) {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw fail(415,'JSON required');
  if (Number(req.headers.get('content-length')||0)>max) throw fail(413,'Body too large');
  const raw=await req.text();
  if(raw.length>max) throw fail(413,'Body too large');
  try { return JSON.parse(raw); } catch {throw fail(400,'Invalid JSON');}
}

export async function sync(req,env) {
  const reader=userOf(req);
  if(!reader) return fail(401,'Sign in required');
  if(req.method==='POST') {
    const input=await body(req,24000);
    if(!Array.isArray(input?.updates) || input.updates.length>80 || !input.updates.every(row=>validUpdate(row))) return fail(400,'Invalid changes');
    if(input.updates.length) {
      const sql=`INSERT INTO reader_items(reader,category,item,changed,value) VALUES (?,?,?,?,?)
        ON CONFLICT(reader,category,item) DO UPDATE SET changed=excluded.changed,value=excluded.value
        WHERE excluded.changed>reader_items.changed OR (excluded.changed=reader_items.changed AND excluded.value IS NULL)`;
      await env.DB.batch(input.updates.map(r=>env.DB.prepare(sql).bind(reader,r.category,r.item,r.changed,r.value===null?null:String(r.value))));
      await env.DB.prepare(`DELETE FROM reader_items WHERE reader=? AND rowid IN
        (SELECT rowid FROM reader_items WHERE reader=? ORDER BY changed DESC LIMIT -1 OFFSET 4000)`).bind(reader,reader).run();
    }
  } else if(req.method==='DELETE') {
    await env.DB.prepare('DELETE FROM reader_items WHERE reader=?').bind(reader).run();
  } else if(req.method!=='GET') return fail(405,'Unsupported method');
  const {results}=await env.DB.prepare('SELECT category,item,changed,value FROM reader_items WHERE reader=? ORDER BY changed DESC LIMIT 4000').bind(reader).all();
  return Response.json({updates:results.map(x=>({...x,value:x.value==='1'?1:x.value})),syncedAt:Date.now()});
}

async function allowFeedback(req,env) {
  // A rotating one-way identifier limits repeated submissions. No address is stored with feedback.
  const now=Date.now(), hour=Math.floor(now/3600000);
  const key='feedback:'+hour+':'+(req.headers.get('cf-connecting-ip') || userOf(req) || 'unknown');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const bucket=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  const row=await env.DB.prepare(`INSERT INTO request_limits(bucket,n,expires) VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET n=n+1 RETURNING n`).bind(bucket,now+3600000).first();
  if(row.n===1) await env.DB.prepare('DELETE FROM request_limits WHERE expires<?').bind(now).run();
  return row.n<=8;
}

export async function feedback(req,env) {
  const reader=userOf(req);
  if(req.method==='GET') {
    if(!reader) return fail(401,'Sign in required');
    const {results}=await env.DB.prepare('SELECT id,kind,message,created FROM feedback WHERE reader=? ORDER BY created DESC LIMIT 30').bind(reader).all();
    return Response.json({items:results});
  }
  if(req.method!=='POST') return fail(405,'Unsupported method');
  const input=await body(req,12000);
  const message=typeof input?.message==='string'?input.message.trim():'';
  const contact=typeof input?.contact==='string'?input.contact.trim():'';
  if(!['bug','suggestion','correction','offer','source','other'].includes(input?.kind) ||
    message.length<5 || message.length>2000 || contact.length>180 || input?.website) return fail(400,'Invalid feedback');
  if(!await allowFeedback(req,env)) return fail(429,'Too many submissions');
  const id=crypto.randomUUID(),created=Date.now();
  await env.DB.prepare('INSERT INTO feedback(id,kind,message,contact,created,reader) VALUES(?,?,?,?,?,?)')
    .bind(id,input.kind,message,contact,created,reader).run();
  return Response.json({id,created},{status:201});
}

// A top-level, user-initiated window keeps sign-in cookies on their own origin.
// No access token, app cookie, email address or user ID is relayed to Pages.
export function account(req) {
  const signed=!!userOf(req);
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>同步阅读记录 · AINEWS</title>
    <style>html{color-scheme:light dark;font:16px/1.65 system-ui}body{max-width:32rem;margin:10vh auto;padding:1.5rem}
    a{color:inherit}main{border:1px solid #89979d66;border-radius:18px;padding:24px}button,.primary{background:#176b75;color:white;text-decoration:none;display:inline-block;padding:10px 16px;border:0;border-radius:9px;font:inherit;cursor:pointer}small{color:#879598}</style>
    <main><small>AINEWS</small><h1>同步阅读记录</h1>
    ${signed?'<p id="status">已登录。确认后同步你的收藏、已读、关注、常用提示词与额度打卡。</p><button id="start">确认同步</button><p class="signout"><a target="_top" href="/signout-with-chatgpt?return_to=%2Faccount">退出登录</a></p><details><summary>管理云端记录</summary><p>删除云端副本后，本机保存的记录仍然存在。下次确认同步时会重新上传。</p><button id="delete-cloud">删除我的云端记录</button></details>':
      '<p>登录后可在不同设备之间合并阅读记录，访客的内容仅保存在本机。</p><a class="primary" target="_top" href="/signin-with-chatgpt?return_to=%2Faccount">使用 ChatGPT 登录</a>'}
    <p><a href="${pagesURL}more/">返回 AINEWS</a></p></main>
    ${signed?`<script>
    const origin='${pagesOrigin}', statusLine=document.querySelector('#status'), start=document.querySelector('#start');
    document.querySelector('#delete-cloud').onclick=async()=>{
      if(!confirm('确认永久删除本账户已同步的阅读记录？'))return;
      try{
        const response=await fetch('/api/sync',{method:'DELETE'});
        if(!response.ok)throw Error();
        statusLine.textContent='已删除云端阅读记录。';
      }catch{statusLine.textContent='删除失败，请稍后重试。'}
    };
    let pending=false;
    start.onclick=()=>{
      if(!opener || opener.closed){statusLine.textContent='请回到主站的“我的”，再点一次登录同步。';return}
      pending=true;start.disabled=true;statusLine.textContent='正在连接本机…';
      opener.postMessage({type:'ainews.request'},origin);
      setTimeout(()=>{if(pending){pending=false;start.disabled=false;statusLine.textContent='连接超时，请回到主站再点一次登录同步。'}},10000)
    };
    addEventListener('message',async e=>{
      if(!pending||e.origin!==origin||e.source!==opener||e.data?.type!=='ainews.changes')return;
      pending=false;
      try{
        const changes=e.data.updates;
        let reply;
        for(let i=0;i<Math.max(changes.length,1);i+=80) {
          const res=await fetch('/api/sync',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({updates:changes.slice(i,i+80)})});
          if(!res.ok)throw Error();
          reply=await res.json();
        }
        opener.postMessage({type:'ainews.synced',updates:reply.updates},origin);
        statusLine.textContent='同步完成，可以关闭此窗口。';
      }catch{statusLine.textContent='同步未完成，请稍后重试。';start.disabled=false;}
    });
    </script>`:''}</html>`;
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','x-frame-options':'DENY','referrer-policy':'no-referrer'}});
}
