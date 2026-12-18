/* QC application tabs. Each application remains isolated in its own same-origin document. */
(() => {
 'use strict';
 const tabs=document.getElementById('qcToolTabs');
 const frame=document.getElementById('qcToolFrame');
 const title=document.getElementById('qcToolFrameTitle');
 if(!tabs||!frame||!title)return;
 const buttons=Array.from(tabs.querySelectorAll('[data-qc-tool]'));
 let activeSrc='';
 function activate(button,load=true){
  if(!button)return;
  buttons.forEach(tab=>{
   const active=tab===button;
   tab.classList.toggle('active',active);
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
  });
  const src=button.dataset.src;
  const label=button.dataset.title||'QC Application';
  title.textContent=label;
  frame.title='YETI QC — '+label;
  frame.setAttribute('aria-labelledby',button.id);
  if(load&&src&&activeSrc!==src){frame.src=src;activeSrc=src;}
 }
 tabs.addEventListener('click',event=>{
  const button=event.target.closest('[data-qc-tool]');
  if(button)activate(button);
 });
 tabs.addEventListener('keydown',event=>{
  const current=event.target.closest('[data-qc-tool]');
  if(!current)return;
  const index=buttons.indexOf(current);
  let next=index;
  if(event.key==='ArrowRight')next=(index+1)%buttons.length;
  else if(event.key==='ArrowLeft')next=(index-1+buttons.length)%buttons.length;
  else if(event.key==='Home')next=0;
  else if(event.key==='End')next=buttons.length-1;
  else return;
  event.preventDefault();
  buttons[next].focus();
  activate(buttons[next]);
 });
 document.addEventListener('yeti:work-domain-changed',event=>{
  if(event.detail?.domain==='qc')activate(buttons[0]);
 });
 // Restore first QC tab when the page itself starts with QC already selected.
 if(document.body.dataset.yetiWorkDomain==='qc')activate(buttons[0]);
})();