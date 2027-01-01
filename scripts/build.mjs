import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { agentGuide, openAPI } from '../service/discovery.js';
import { routes, serviceURL, projectURL } from '../lib/routes.js';
import { wordmark } from '../lib/wordmark.js';
const result=await build({entryPoints:['app.js'],bundle:true,minify:true,legalComments:'inline',write:false,platform:'browser',format:'esm',target:'es2022'});
const js=result.outputFiles[0].contents;
await mkdir('assets',{recursive:true});
await writeFile('assets/app.js',js);
await writeFile('assets/wordmark.svg',wordmark+'\n');
const hash=blob=>createHash('sha256').update(blob).digest('hex').slice(0,10);
const main=hash(js);
const base=hash(await readFile('styles.css')), portal=hash(await readFile('portal.css'));
const desc='AI 动态、热点、日报与模型榜，跟踪 Codex、Antigravity、Claude、Grok Bot 和 MiniMax 额度重置及免费额度。';
await writeFile('llms.txt',agentGuide);
await writeFile('openapi-v1.json',JSON.stringify(openAPI,null,2)+'\n');
const emitted=[];
for(const path of ['',...Object.keys(routes)]) {
  const route=path||'codex-reset', title=routes[route][0];
  const prefix=path?'../':'';
  const file=path?path+'/index.html':'index.html';
  const canonical=projectURL+route+'/';
  const data=route==='status'?'incidents':route==='monitors'||route.endsWith('-reset')?'resets':['leaderboard','advisor'].includes(route)?'leaderboard':route==='free-tokens'?'offers':
    ['foryou','brief','featured','all','hot','topics','starred','items','stories','story','search','topic','daily','weekly','monthly','sources'].includes(route)?'news':null;
  if(path)await mkdir(path,{recursive:true});
  await writeFile(file,`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#f6f8fc" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#10141c" media="(prefers-color-scheme: dark)">
  <meta name="app-base" content="${prefix||'./'}">
  <meta name="referrer" content="no-referrer">
  <meta name="description" content="${title} · ${desc}">
  <title>${title} · AINEWS</title>
  <link rel="canonical" href="${canonical}">
  <link rel="icon" href="${prefix}mark.svg?v=2" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="AINEWS" href="${serviceURL}/feed.xml">
  <link rel="alternate" type="text/markdown" href="${serviceURL}/api/v1/agent/${route.endsWith('-reset')?route+'s':['daily','weekly','monthly','leaderboard','free-tokens','hot','search'].includes(route)?route:'latest'}">
  <link rel="preconnect" href="${serviceURL}" crossorigin>
${data?`  <link rel="preload" as="fetch" href="${prefix}data/${data}.json" crossorigin>`:''}
  <link rel="stylesheet" href="${prefix}styles.css?v=${base}">
  <link rel="stylesheet" href="${prefix}portal.css?v=${portal}">
  <script>try{const t=localStorage.getItem('ainews-theme');document.documentElement.dataset.theme=['light','dark'].includes(t)?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch{}</script>
  <script type="module" src="${prefix}assets/app.js?v=${main}"></script>
</head>
<body data-page="${route}">
  <main id="main"><div class="wrap"><header class="heading"><h1>${title}</h1></header>
    <noscript>请启用 JavaScript 访问交互功能，或阅读 <a href="${serviceURL}/feed.xml">AINEWS RSS</a>。</noscript>
  </div></main>
</body>
</html>
`);
  emitted.push(file);
}
console.log('Built',emitted.length,'pages and assets/app.js',main,js.length,'bytes');
