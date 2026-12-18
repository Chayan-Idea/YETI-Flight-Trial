/* QC application launcher. Keeps each QC tool in its own document context. */
(() => {
 'use strict';
 const cards=document.getElementById('qcToolCards');
 const wrap=document.getElementById('qcToolFrameWrap');
 const frame=document.getElementById('qcToolFrame');
 const title=document.getElementById('qcToolFrameTitle');
 const back=document.getElementById('qcToolBackBtn');
 if(!cards||!wrap||!frame||!back)return;
 function showCards(){wrap.hidden=true;cards.hidden=false;}
 function openTool(button){
  const src=button.dataset.src;
  if(!src)return;
  frame.src=src;
  frame.title='YETI QC — '+(button.dataset.title||'Quality Control application');
  if(title)title.textContent=button.dataset.title||'QC Application';
  cards.hidden=true;wrap.hidden=false;
 }
 cards.addEventListener('click',event=>{
  const button=event.target.closest('[data-qc-tool]');
  if(button)openTool(button);
 });
 back.addEventListener('click',showCards);
 document.addEventListener('yeti:work-domain-changed',showCards);
})();