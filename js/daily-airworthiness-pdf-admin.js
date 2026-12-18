/* Admin-only Daily Airworthiness PDF publisher using the established Flight Trial SOP JSON-upload workflow. */
(() => {
 'use strict';
 const panel=document.getElementById('dailyAirworthinessPdfAdmin');
 if(!panel)return;
 const $=id=>document.getElementById(id);
 const read=$('dailyPdfReadModeBtn'),edit=$('dailyPdfEditModeBtn'),actions=$('dailyPdfEditActions');
 const file=$('dailyAirworthinessPdfInput'),proceed=$('dailyPdfProceedBtn');
 const status=$('dailyPdfPublicationStatus'),candidateLink=$('dailyPdfCandidateLink');
 const owner='Chayan-Idea',repo='YETI-Flight-Trial',statusUrl='./data/daily-airworthiness-publication-status.json';
 const githubUploadUrl='https://github.com/'+owner+'/'+repo+'/upload/main/template-inbox';
 let pending=false,pendingSha='',startedAt=0,timer=null,busy=false;
 const say=(message,type='')=>{status.textContent=message;status.classList.toggle('is-success',type==='success');status.classList.toggle('is-error',type==='error');};
 const indicator=$('dailyPdfActiveIndicator');
 function showPostRefreshVerification(detail){
  if(!indicator||!admin()||!detail?.checklistAccurate||!detail?.previewReady)return;
  let expected='';try{expected=sessionStorage.getItem('yetiDailyPdfPublishedSuccess')||'';}catch(_){}
  if(!expected||String(detail.sourceSha256||'').toLowerCase()!==expected.toLowerCase())return;
  indicator.textContent='✓ NEW PDF PUBLISHED & REFLECTED';
  indicator.title='The newly uploaded PDF, active checklist content and source-PDF preview were verified after automatic page refresh.';
  indicator.classList.add('is-verified');
  indicator.hidden=false;
  try{sessionStorage.removeItem('yetiDailyPdfPublishedSuccess');}catch(_){}
 }
 window.addEventListener('yeti:daily-checklist-rendered',event=>showPostRefreshVerification(event.detail));
 const admin=()=>document.body.dataset.yetiAuthRole==='admin';
 if(window.YETI_DAILY_CHECKLIST_RENDERED)showPostRefreshVerification(window.YETI_DAILY_CHECKLIST_RENDERED);
 function showMode(isEdit){actions.hidden=!isEdit;read.classList.toggle('is-active',!isEdit);edit.classList.toggle('is-active',isEdit);read.setAttribute('aria-pressed',String(!isEdit));edit.setAttribute('aria-pressed',String(isEdit));}
 function syncAdminVisibility(){const allowed=admin();panel.hidden=!allowed;if(!allowed){showMode(false);if(indicator)indicator.hidden=true;}else if(window.YETI_DAILY_CHECKLIST_RENDERED)showPostRefreshVerification(window.YETI_DAILY_CHECKLIST_RENDERED);}
 syncAdminVisibility();
 document.addEventListener('yeti:auth-role-changed',syncAdminVisibility);
 read.addEventListener('click',()=>showMode(false));
 edit.addEventListener('click',()=>{if(!admin())return;showMode(true);say('Select a PDF to continue.');});
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];proceed.disabled=true;if(!f)return;
  if((f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf'))||f.size<100||f.size>18*1024*1024){file.value='';say('Select a valid PDF between 100 bytes and 18 MB.','error');return;}
  const sig=new Uint8Array(await f.slice(0,5).arrayBuffer());
  if(String.fromCharCode(...sig)!=='%PDF-'){file.value='';say('The selected file does not contain a valid PDF signature.','error');return;}
  proceed.disabled=false;say('Selected: '+f.name+' ('+(f.size/1024/1024).toFixed(1)+' MB).');
 });
 async function readStatus(){const response=await fetch(statusUrl+'?v='+Date.now(),{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);return response.json();}
 async function verifyPublished(s){
  if(s.state!=='published'||String(s.sourceSha256||'').toLowerCase()!==pendingSha.toLowerCase())return false;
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
  const bytes=await pdfResponse.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);
  const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual.toLowerCase()!==pendingSha.toLowerCase())throw Error('Published PDF checksum verification failed.');
  return true;
 }
 function showPublishedSuccess(publication){
  try{sessionStorage.setItem('yetiDailyPdfPublishedSuccess',pendingSha);}catch(_){}
  pending=false;clearTimeout(timer);proceed.disabled=false;
  try{sessionStorage.removeItem('yetiDailyPdfPending');}catch(_){}
  const count=Number(publication?.checkpointCount)||0;
  const mode=publication?.mappingMode==='web-checklist-fallback'
   ?'web checklist fallback (original PDF retained; no guessed overlay)'
   :'source-PDF field mapping';
  say('Published and verified: '+count+' checkpoints · '+mode+'. Refreshing…','success');
  setTimeout(()=>location.reload(),1200);
 }

 async function poll(){
  if(!pending||busy||document.visibilityState==='hidden')return;
  if(Date.now()-startedAt>30*60*1000){pending=false;proceed.disabled=false;say('Timed out. Check that the JSON was uploaded and committed in GitHub. Previous PDF remains active.','error');return;}
  busy=true;
  try{
   const s=await readStatus(),statusTime=Date.parse(s.updatedAt||'');
   // Surface a recent failed run even when intake failed before its PDF SHA
   // could be extracted. Otherwise the stale/missing SHA guard hides failure
   // forever and leaves the Admin UI saying "JSON package ready".
   if(s.state==='failed'&&Number.isFinite(statusTime)&&statusTime>=startedAt-2000&&(!s.sourceSha256||String(s.sourceSha256).toLowerCase()===pendingSha.toLowerCase())){
    pending=false;proceed.disabled=false;
    say('Publication failed: '+(s.message||'GitHub Actions could not process the JSON')+'. Previous PDF remains active.','error');
    return;
   }
   if(!Number.isFinite(statusTime)||statusTime<startedAt-2000||String(s.sourceSha256||'').toLowerCase()!==pendingSha.toLowerCase()){
    say('Waiting for GitHub upload commit…');return;
   }
   if(['validating','analysing','extracting','mapping','publishing','quality_check'].includes(s.state)){
    say('Publishing · '+String(s.state).toUpperCase()+'…');return;
   }
   if(s.state==='published'){if(await verifyPublished(s)){showPublishedSuccess(s);return;}}
   say('Waiting for publication…');
  }catch(e){say('Status check failed. Retrying…','error');}
  finally{busy=false;if(pending)timer=setTimeout(poll,5000);}
 }
 proceed.addEventListener('click',async()=>{
  const f=file.files?.[0];if(!f){say('Select a PDF first.','error');return;}if(!admin()){say('Admin login is required.','error');return;}
  proceed.disabled=true;
  // Open the GitHub target synchronously inside the click gesture so popup blockers do not suppress it.
  const githubTab=window.open('about:blank','_blank');
  try{
   say('Preparing JSON…');
   const bytes=new Uint8Array(await f.arrayBuffer()),digest=await crypto.subtle.digest('SHA-256',bytes);
   const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
   const jsonName='daily-airworthiness-source-'+new Date().toISOString().replace(/[-:.TZ]/g,'').slice(0,14)+'.json';
   const packageDoc={schemaVersion:1,packageType:'yeti-daily-airworthiness-pdf-intake',fileName:'daily-airworthiness-source.pdf',mimeType:'application/pdf',sizeBytes:bytes.length,sha256,generatedAt:new Date().toISOString(),pdfBase64:btoa(binary)};
   const blob=new Blob([JSON.stringify(packageDoc,null,2)],{type:'application/json'});
   if(blob.size>25*1024*1024)throw Error('Generated JSON package exceeds the GitHub upload limit. Please select a smaller PDF.');
   const objectUrl=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=objectUrl;link.download=jsonName;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
   pending=true;pendingSha=sha256;startedAt=Date.now();
   try{sessionStorage.setItem('yetiDailyPdfPending',JSON.stringify({sha256,startedAt}));}catch(_){}
   if(githubTab&&!githubTab.closed)githubTab.location.href=githubUploadUrl;else say('JSON downloaded. Open GitHub and upload it to template-inbox.');
   say('JSON downloaded. Upload it to GitHub and click Commit changes.');
   candidateLink.hidden=false;candidateLink.textContent='GitHub upload folder: '+githubUploadUrl;
   poll();
  }catch(e){if(githubTab&&!githubTab.closed)githubTab.close();proceed.disabled=false;say('Could not prepare JSON: '+e.message,'error');}
 });
 try{const saved=JSON.parse(sessionStorage.getItem('yetiDailyPdfPending')||'null');if(saved?.sha256&&saved?.startedAt){pendingSha=saved.sha256;startedAt=saved.startedAt;pending=true;proceed.disabled=true;showMode(true);say('Tracking publication. Upload the JSON to GitHub and commit if not already done.');poll();}}catch(_){}
 document.addEventListener('visibilitychange',()=>{if(pending&&document.visibilityState==='visible')poll();});
})();
