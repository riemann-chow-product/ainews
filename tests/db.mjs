import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
export function localDB() {
  const db=new DatabaseSync(':memory:');
  for(const file of readdirSync('service/drizzle').filter(n=>n.endsWith('.sql')).sort()) {
    db.exec(readFileSync('service/drizzle/'+file,'utf8'));
  }
  return {
    close:()=>db.close(),
    prepare(sql) {
      const stmt=db.prepare(sql);
      let args=[];
      return {
        bind(...params) {args=params;return this;},
        all:async()=>({results:stmt.all(...args)}),
        run:async()=>stmt.run(...args),
        first:async()=>stmt.get(...args) ?? null
      };
    },
    batch:async statements=>Promise.all(statements.map(s=>s.run()))
  };
}
