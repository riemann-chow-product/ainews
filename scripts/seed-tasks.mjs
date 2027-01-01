// Rebuild task evidence from the same Arena parquet used in service/rank.js.
import {readFile,writeFile} from 'node:fs/promises';
import {readRanks} from '../service/rank.js';
import {auxiliaryAxes,entryKey} from '../lib/advisor.js';
import initial from '../data/leaderboard.json' with {type:'json'};

const file=process.argv[2]?await readFile(process.argv[2]):
  Buffer.from(await (await fetch(initial.source+'/resolve/main/text_style_control/latest-00000-of-00001.parquet')).arrayBuffer());
const rows=await readRanks(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'text_style_control');
const matches=new Set(initial.models.map(entryKey));
const tasks={};
const dates=new Set();
for(const row of rows){
  const key=entryKey({organization:row.org,name:row.name});
  if(!auxiliaryAxes.includes(row.id)||!matches.has(key))continue;
  dates.add(row.date);
  const ranks=tasks[key]??={};
  ranks[row.id]=Math.min(ranks[row.id]||Infinity,row.score.rank);
}
if(dates.size!==1||auxiliaryAxes.some(axis=>Object.values(tasks).filter(r=>r[axis]).length<10))throw Error('Incomplete task ranks');
const result={date:[...dates][0],source:initial.source,credit:initial.credit,license:initial.license,tasks};
await writeFile('data/task-ranks.json',JSON.stringify(result,null,2)+'\n');
console.log(Object.keys(tasks).length,'matched Arena configurations for',result.date);
