import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname,resolve,sep } from 'node:path';
import { routes } from '../lib/routes.js';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.md':'text/plain; charset=utf-8'};
const root=resolve('.');
const port=Number(process.env.PORT||48081);
createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    const path=decodeURIComponent(url.pathname).replace(/^\/(?:ainews\/)?/,'');
    if(Object.hasOwn(routes,path)||url.pathname==='/ainews'){
      res.writeHead(302,{Location:url.pathname+'/'+url.search});return res.end();
    }
    const rel=path===''||path.endsWith('/')?path+'index.html':path;
    if(!['index.html','styles.css','portal.css','mark.svg','notify.js','assets/wordmark.svg','assets/app.js','agent/SKILL.md','llms.txt','openapi-v1.json'].includes(rel)
       && !/^assets\/products\/(codex|antigravity|claude|grok|minimax)\.svg$/.test(rel)
       && !Object.keys(routes).some(k=>rel===k+'/index.html') && !/^data\/[a-z-]+\.json$/.test(rel))throw Error();
    const file=resolve(rel);
    if(!file.startsWith(root+sep))throw Error();
    const data=await readFile(file);
    res.writeHead(200,{'content-type':types[extname(file)]||'text/plain','cache-control':'no-cache'});
    res.end(data);
  } catch {res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Serving http://127.0.0.1:'+port+'/ainews/'));
