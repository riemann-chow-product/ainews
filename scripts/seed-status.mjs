// Package normalized historical incident facts. Saved data never establishes current health.
import { writeFile, readFile, stat } from 'node:fs/promises';
import { platforms, normalizeStatus, loadPlatform } from '../lib/platforms.js';

const directory=process.argv[2];
const snapshots=[];
for(const site of platforms){
  try {
    let data,checkedAt;
    if(directory){
      const path=directory+'/'+site.id+'-';
      const load=type=>readFile(path+type+'.json','utf8').then(JSON.parse).catch(()=>null);
      data=normalizeStatus(site,await load('summary'),await load('incidents'));
      checkedAt=Math.trunc((await stat(path+'incidents.json')).mtimeMs);
    }else{
      data=await loadPlatform(site);
      checkedAt=Date.now();
    }
    if(!data.records.length)continue;
    snapshots.push({id:site.id,checkedAt,stale:true,state:'unknown',records:data.records.slice(0,8)});
    console.log(site.name,snapshots.at(-1).records.length);
  }catch{
    console.warn('No usable incident history for '+site.name);
  }
}
if(snapshots.length<4)throw Error('Insufficient coverage for archived incidents');
await writeFile('data/incidents.json',JSON.stringify(snapshots,null,2)+'\n');
