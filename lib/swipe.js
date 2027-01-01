// Only horizontal, one-finger gestures in the content area count.
// Leave browser edge navigation, controls, text selection and scrolling alone.
export function swipe(element,step) {
  if(!element)return;
  let start;
  element.addEventListener('touchstart',event=>{
    start=null;
    if(innerWidth>=700||event.touches.length!==1||event.target.closest('input,select,textarea,summary,details,.tabs,[contenteditable]'))return;
    const touch=event.touches[0];
    if(touch.clientX<28||touch.clientX>innerWidth-28)return;
    start={x:touch.clientX,y:touch.clientY,id:touch.identifier,time:event.timeStamp};
  },{passive:true});
  element.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  element.addEventListener('touchend',event=>{
    const point=start;
    start=null;
    if(!point||event.touches.length||event.timeStamp-point.time>680||window.getSelection()?.toString())return;
    const final=event.changedTouches[0];
    if(final?.identifier!==point.id)return;
    const dx=final.clientX-point.x,dy=final.clientY-point.y;
    if(Math.abs(dx)>Math.max(64,innerWidth*.16)&&Math.abs(dx)>Math.abs(dy)*2.5)step(dx<0?1:-1);
  },{passive:true});
}
