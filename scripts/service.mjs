import { build } from 'esbuild';
import { cp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const dir=resolve(process.argv[2]||'dist/api');
await mkdir(dir+'/worker',{recursive:true});
await build({bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'inline',
  entryPoints:['service/index.js'],outfile:dir+'/worker/index.js'});
await cp('service/drizzle',dir+'/drizzle',{recursive:true});
if(process.argv[2]) {
  const manifest=JSON.parse(await readFile(dir+'/.openai/hosting.json','utf8'));
  if(!manifest.project_id) throw Error('Missing Site identity');
  await writeFile(dir+'/.openai/hosting.json',JSON.stringify({...manifest,d1:'DB',capabilities:['mcp']},null,2)+'\n');
}
console.log('Built AINEWS Worker and D1 schema in '+dir);
