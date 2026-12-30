import { XMLParser } from 'fast-xml-parser';
import { classify, deduplicate, tidySummary } from '../lib/news.js';

const parser = new XMLParser({
  parseTagValue: false, processEntities: false, htmlEntities: false,
  ignoreAttributes: true, trimValues: true,
  stopNodes: ['*.content:encoded', '*.description', '*.title']
});
const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
function plain(raw) {
  if (raw && typeof raw === 'object') raw = raw['#text'] || '';
  return String(raw ?? '').slice(0,6000).replace(/<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)/g,'$1')
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,k)=>{
      if (k in entities) return entities[k];
      const value = k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
      return value>0 && value<=0x10ffff?String.fromCodePoint(value):' ';
    }).replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/ig,' ')
    .replace(/<[^>]*(?:>|$)/g,' ').replace(/\s+/g,' ').trim();
}
function excerpt(raw) {
  const text = tidySummary(plain(raw)).replace(/^(?:IT之家\s*[0-9]+\s*月\s*[0-9]+\s*日(?:消息|讯)[，,：:\s]*|阅读全文\s*)/,'').trim();
  if (!text || /^(images?|https?:|点击阅读|read more|continue reading)/i.test(text)) return '';
  const head = text.split(/\s+/).slice(0,22).join(' ');
  const len = /[\u4e00-\u9fff]/.test(head) ? 72 : 163;
  return head.length>=text.length && head.length<=len ? head : head.slice(0,len).trimEnd()+'…';
}

export function parseFeed(source, body, now=Date.now()) {
  let rows;
  if (source.type === 'release') {
    rows = JSON.parse(body).filter(item=>!item.draft && !item.prerelease).map(i=>({
      title:source.name+' 发布 '+(i.tag_name || i.name),url:i.html_url,
      published:i.published_at,summary:excerpt((i.body||'').replace(/^#+.*$/gm,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*#\x60]/g,''))}));
  } else if (source.type === 'paper') {
    rows = JSON.parse(body).map(row=>({title:row.title || row.paper.title, published:row.publishedAt || row.paper.publishedAt,
      votes:row.paper.upvotes,comments:row.numComments,url:'https://huggingface.co/papers/'+row.paper.id,
      summary:excerpt(row.summary || row.paper.summary)}));
  } else if (source.type === 'developer') {
    rows = JSON.parse(body).map(i=>({title:plain(i.title),published:i.published_at,url:i.url,summary:excerpt(i.description),votes:i.positive_reactions_count,comments:i.comments_count}));
  } else if (source.type === 'community') {
    rows = JSON.parse(body).hits.map(i=>({title:plain(i.title),published:i.created_at,comments:i.num_comments,votes:i.points,
      url:i.url || 'https://news.ycombinator.com/item?id='+i.objectID}));
  } else {
    const start = body.search(/<rss[\s>]/i);
    if (start < 0 || /<!ENTITY/i.test(body)) throw Error('Unsupported RSS document');
    const channel = parser.parse(body.slice(start)).rss?.channel;
    if (!channel?.item) throw Error('Invalid RSS channel');
    rows = [channel.item].flat().slice(0,180).map(item=>({
      title:plain(item.title),published:item.pubDate || item['dc:date'], url:plain(item.link || item.guid),
      summary: source.id === 'geekpark' ? '' : excerpt(item.description)
    }));
  }
  return deduplicate(rows.map(input=>classify(source,input,now)).filter(Boolean)).slice(0,80);
}
