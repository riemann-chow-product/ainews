import { encode } from 'uqr';
import { drawWordmark } from './wordmark.js';
import { $, e, icon, closeButton, t, copy, download, toast } from './ui.js';

let options=()=>({});
export const shareData=fn=>{options=fn;};
function wrap(ctx,text,width,limit) {
  const lines=[];
  let line='';
  for(const s of String(text)) {
    if(s==='\n'||ctx.measureText(line+s).width>width){
      lines.push(line.trim());line='';
      if(lines.length===limit){lines[limit-1]=lines[limit-1].slice(0,-1)+'…';break;}
    }
    if(s!=='\n')line+=s;
  }
  if(line&&lines.length<limit)lines.push(line.trim());
  return lines;
}
function drawPoster(canvas,{title,text,url}) {
  const ctx=canvas.getContext('2d');
  canvas.width=1080;
  ctx.font='600 54px system-ui';
  const heading=wrap(ctx,title,890,4);
  ctx.font='36px system-ui';
  const lines=wrap(ctx,text,890,13);
  canvas.height=Math.max(1040,565+heading.length*78+lines.length*58);
  ctx.fillStyle='#f6f8fc';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#375cd9';ctx.fillRect(0,0,1080,18);
  drawWordmark(ctx,90,89,2);
  ctx.fillStyle='#1b263b';ctx.font='600 54px system-ui';
  heading.forEach((line,i)=>ctx.fillText(line,90,252+i*78));
  ctx.fillStyle='#4e5e75';ctx.font='36px system-ui';
  lines.forEach((line,i)=>ctx.fillText(line,90,296+heading.length*78+i*58));
  const bottom=canvas.height-310;
  ctx.fillStyle='#dce3ef';ctx.fillRect(90,bottom,900,2);
  ctx.fillStyle='#375cd9';ctx.font='600 34px system-ui';ctx.fillText(t('扫码查看最新内容','Scan to read more'),90,bottom+140);
  ctx.fillStyle='#4e5e75';ctx.font='27px system-ui';ctx.fillText(new URL(url).hostname,90,bottom+196);
  const qr=encode(url,{ecc:'M',border:4});
  const scale=Math.max(1,Math.floor(238/qr.size)),size=scale*qr.size;
  const x=990-size,y=bottom+Math.floor((310-size)/2);
  ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size);
  ctx.fillStyle='#172338';
  qr.data.forEach((row,i)=>row.forEach((bit,j)=>{if(bit)ctx.fillRect(x+j*scale,y+i*scale,scale,scale);}));
}
export function share(custom={}) {
  const current={title:document.title.split(' · AINEWS')[0],url:location.href,text:$('.intro p')?.textContent||'',...options(custom.date),...custom};
  const dlg=$('#sharing');
  dlg.innerHTML=`<div class="between"><strong>${t('分享','Share')}</strong>${closeButton()}</div>
    <p id="share-title">${e(current.title)}</p><input readonly aria-label="${t('分享链接','Share link')}" value="${e(current.url)}">
    <button id="copy">${t('复制链接','Copy link')}</button>
    <div class="share-tools">
      <button id="poster">${icon('note',16)}${t('生成海报','Poster')}</button>
      ${current.text?`<button id="share-text">${icon('copy',16)}${t('复制文字','Copy text')}</button>`:''}
      ${navigator.share?`<button id="native">${icon('share',16)}${t('系统分享','Share')}</button>`:''}
    </div><div id="posterview" hidden><canvas></canvas><button id="poster-save" class="primary">${icon('download',16)}${t('保存海报','Save PNG')}</button></div>`;
  dlg.showModal();
  $('#copy').onclick=event=>copy(current.url,event.currentTarget);
  if($('#share-text'))$('#share-text').onclick=event=>copy([current.title,current.text,current.url].join('\n\n'),event.currentTarget);
  if($('#native'))$('#native').onclick=()=>navigator.share({title:current.title,text:current.text,url:current.url}).catch(err=>{if(err.name!=='AbortError')copy(current.url);});
  $('#poster').onclick=()=>{
    try {
      const canvas=$('#posterview canvas');
      drawPoster(canvas,current);$('#posterview').hidden=false;
      $('#poster-save').onclick=()=>canvas.toBlob(blob=>{if(blob)download('ainews.png',blob);},'image/png');
    } catch {toast(t('当前链接过长，请直接复制链接。','Please copy this long link instead.'));}
  };
}
