import history from '../data/milestones.json' with { type:'json' };
export const historicalNotes = history;
export function milestones(id) {
  return historicalNotes.filter(note=>note.tags.includes(id));
}
export function timeline(rows,id) {
  const current=rows.filter(row=>row.tags.includes(id));
  const existing=new Set(current.map(row=>row.day+'|'+row.url.replace(/\/$/,'')));
  const notes=milestones(id).filter(note=>!existing.has(note.day+'|'+note.url.replace(/\/$/,'')));
  return [...current,...notes].sort((a,b)=>b.day.localeCompare(a.day)||(b.time||0)-(a.time||0));
}
