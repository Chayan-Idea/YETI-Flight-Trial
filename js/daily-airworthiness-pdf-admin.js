/* Admin-only Daily Airworthiness PDF intake with resumable zero-touch publication polling. */
(() => {
 'use strict';
 const panel=document.getElementById('dailyAirworthinessPdfAdmin');
 if(!panel)return;
 const $=id=>document.getElementById(id);
 const read=$('dailyPdfReadModeBtn'),edit=$('dailyPdfEditModeBtn'),actions=$('dailyPdfEditActions'),file=$('dailyAirworthinessPdfInput'),proceed=$('dailyPdfProceedBtn'),status=$('dailyPdfPublicationStatus'),candidateLink=$('dailyPdfCandidateLink');
 const owner='Chayan-Idea',repo='YETI-Flight-Trial',statusUrl='./data/daily-airworthiness-publication-status.json';
 let pending=false,pendingSha='',startedAt=0,timer=null,busy=false;
 const say=(message,type='')=>{status.textContent=message;status.classList.toggle('is-success',type==='success');status.classList.toggle('is-error',type==='error');};
 const admin=()=>document.body.dataset.yetiAuthRole==='admin';
 const clearOldTemplate=()=>window.YETI_DAILY_AIRWORTHINESS_BEGIN_REPLACEMENT?.();
 function showMode(isEdit){actions.hidden=!isEdit;read.classList.toggle('is-active',!isEdit);edit.classList.toggle('is-active',isEdit);read.setAttribute('aria-pressed',String(!isEdit));edit.setAttribute('aria-pressed',String(isEdit));}
 function syncAdminVisibility(){
  const allowed=admin();
  panel.hidden=!allowed;
  if(!allowed)showMode(false);
 }
 // Auth is loaded before this file, but the Admin login event occurs later.
 // Also handle a valid session restored before this script executes.
 syncAdminVisibility();
 document.addEventListener('yeti:auth-role-changed',syncAdminVisibility);
 read.addEventListener('click',()=>showMode(false));
 edit.addEventListener('click',()=>{if(!admin())return;showMode(true);say('Choose the replacement PDF. After the JSON is committed to GitHub, validation, mapping, publication and page refresh run automatically.');});
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];proceed.disabled=true;if(!f)return;
  if((f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf'))||f.size<100||f.size>18*1024*1024){file.value='';say('Select a valid PDF between 100 bytes and 18 MB.','error');return;}
  const sig=new Uint8Array(await f.slice(0,5).arrayBuffer());
  if(String.fromCharCode(...sig)!=='%PDF-'){file.value='';say('The selected file does not contain a valid PDF signature.','error');return;}
  await clearOldTemplate();
  proceed.disabled=false;say('Replacement PDF selected. The previous PDF, checklist, saved Daily Airworthiness entries and preview have been cleared from this browser. Click Proceed to create the GitHub intake package.');
 });
 async function readStatus(){
  const response=await fetch(statusUrl+'?v='+Date.now(),{cache:'no-store'});
  if(!response.ok)throw Error('HTTP '+response.status);
  return response.json();
 }
 async function verifyPublished(s){
  if(s.state!=='published'||s.sourceSha256!==pendingSha) return false;
  const manifestResponse=await fetch('./js/daily-airworthiness-pdf-manifest.js?v='+Date.now(),{cache:'no-store'});
  if(!manifestResponse.ok)throw Error('Could not verify the active PDF manifest.');
  const manifestText=await manifestResponse.text();
  const match=manifestText.match(/YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL\s*=\s*["']([^"']+)["']/);
  if(!match)throw Error('The active PDF package pointer is missing.');
  const packageResponse=await fetch(new URL(match[1],location.href).href+'?v='+Date.now(),{cache:'no-store'});
  if(!packageResponse.ok)throw Error('The newly published checklist package is not available yet.');
  const pkg=await packageResponse.json();
  if(pkg.activation?.status!=='approved'||String(pkg.sourcePdf?.sha256||'').toLowerCase()!==pendingSha.toLowerCase())throw Error('The active approved package does not match the uploaded PDF checksum.');
  const pdfResponse=await fetch(new URL(pkg.sourcePdf.path,location.href).href+'?v='+Date.now(),{cache:'no-store'});
  if(!pdfResponse.ok)throw Error('The newly published source PDF is not available yet.');
  const bytes=await pdfResponse.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual.toLowerCase()!==pendingSha.toLowerCase())throw Error('Published PDF checksum verification failed.');
  return true;
 }
 function showPublishedSuccess(){
  try{sessionStorage.setItem('yetiDailyPdfPublishedSuccess',pendingSha);}catch(_){}
  pending=false;clearTimeout(timer);proceed.disabled=false;try{sessionStorage.removeItem('yetiDailyPdfPending');localStorage.removeItem('yetiDailyPdfReplacementPending');}catch(_){}
  say('SUCCESS: New Daily Airworthiness PDF and approved checkpoint mappings are published and verified. Refreshing the checklist now.','success');
  setTimeout(()=>location.reload(),1200);
 }
 function restorePublishedSuccess(){
  try{
   const sha=sessionStorage.getItem('yetiDailyPdfPublishedSuccess');
   if(sha){sessionStorage.removeItem('yetiDailyPdfPublishedSuccess');say('SUCCESS: Daily Airworthiness PDF preview and checklist checkpoints have been updated to the newly approved version ('+sha.slice(0,12)+').','success');}
  }catch(_){}
 }
 restorePublishedSuccess();
 async function poll(){
  if(!pending||busy||document.visibilityState==='hidden')return;
  if(Date.now()-startedAt>30*60*1000){pending=false;proceed.disabled=false;say('No candidate result was detected within 30 minutes. The previous PDF remains cleared and the Daily Airworthiness checklist stays disabled. Check GitHub Actions and retry.','error');return;}
  busy=true;
  try{
   const s=await readStatus();
   if(s.sourceSha256&&s.sourceSha256!==pendingSha){say('A different PDF submission is currently being processed. No previous PDF or checklist is active in this browser.');return;}
   if(['validating','analysing','extracting','mapping','publishing','quality_check'].includes(s.state)){say('GitHub Actions · '+s.state.toUpperCase()+': '+(s.message||'Automatic publication is in progress.')+' · Updated '+(s.updatedAt?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(s.updatedAt))+' IST':'')+' · Next update in 5 seconds.');return;}
   if(s.state==='published'&&s.sourceSha256===pendingSha){
    const verified=await verifyPublished(s);
    if(verified){showPublishedSuccess();return;}
   }
   if(s.state==='failed'){pending=false;proceed.disabled=false;say('PDF candidate analysis failed: '+(s.message||'GitHub rejected the submission')+'. The previous PDF remains cleared; Daily Airworthiness stays unavailable until a new PDF is successfully published.','error');return;}
   say('Waiting for GitHub to start the PDF candidate analysis. Next check in 5 seconds.');
  }catch(e){say('Could not read GitHub publication status: '+e.message+'. Retrying in 5 seconds.','error');}
  finally{busy=false;if(pending)timer=setTimeout(poll,5000);}
 }
 proceed.addEventListener('click',async()=>{
  const f=file.files?.[0];if(!f){say('Select a PDF first.','error');return;}if(!admin()){say('Admin login is required.','error');return;}
  proceed.disabled=true;
  try{
   const bytes=new Uint8Array(await f.arrayBuffer()),digest=await crypto.subtle.digest('SHA-256',bytes);
   const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
   const pkg={schemaVersion:1,packageType:'yeti-daily-airworthiness-pdf-intake',fileName:'daily-airworthiness-source.pdf',mimeType:'application/pdf',sizeBytes:bytes.length,sha256,generatedAt:new Date().toISOString(),pdfBase64:btoa(binary)};
   const blob=new Blob([JSON.stringify(pkg,null,2)],{type:'application/json'});
   if(blob.size>25*1024*1024)throw Error('The generated GitHub package is too large. Use a PDF below approximately 18 MB.');
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='daily-airworthiness-upload.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
   pending=true;pendingSha=sha256;startedAt=Date.now();showMode(true);
   try{sessionStorage.setItem('yetiDailyPdfPending',JSON.stringify({sha256:sha256,startedAt:startedAt}));localStorage.setItem('yetiDailyPdfReplacementPending','1');}catch(_){}
   say('Submission package downloaded. Upload daily-airworthiness-upload.json to template-inbox/ in GitHub and commit it to main. From that point, processing and publication are automatic. This page checks progress every 5 seconds.');
   window.open('https://github.com/'+owner+'/'+repo+'/upload/main/template-inbox','_blank','noopener,noreferrer');poll();
  }catch(e){proceed.disabled=false;say('Could not create the PDF submission package: '+e.message,'error');}
 });
 try{const saved=JSON.parse(sessionStorage.getItem('yetiDailyPdfPending')||'null');if(saved&&saved.sha256&&saved.startedAt){pendingSha=saved.sha256;startedAt=saved.startedAt;pending=true;proceed.disabled=true;showMode(true);say('Resuming automatic Daily Airworthiness publication tracking for '+pendingSha.slice(0,12)+'.');poll();}}catch(_){}
 document.addEventListener('visibilitychange',()=>{if(pending&&document.visibilityState==='visible')poll();});
})();
