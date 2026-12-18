/* Admin-only Loading-Unloading PDF JSON publisher. Independent from Daily Airworthiness. */
(()=>{
 'use strict';
 const panel=document.getElementById('loadingUnloadingPdfAdmin');if(!panel)return;
 const $=id=>document.getElementById(id),owner='Chayan-Idea',repo='YETI-Flight-Trial';
 const statusUrl='./data/loading-unloading-publication-status.json';
 const uploadUrl='https://github.com/'+owner+'/'+repo+'/upload/main/template-inbox';
 const file=$('loadingUnloadingPdfInput'),proceed=$('loadingPdfProceedBtn'),status=$('loadingPdfPublicationStatus');
 const read=$('loadingPdfReadModeBtn'),edit=$('loadingPdfEditModeBtn'),actions=$('loadingPdfEditActions'),link=$('loadingPdfCandidateLink');
 let pending=false,pendingSha='',startedAt=0,timer=null,busy=false;
 const isAdmin=()=>document.body.dataset.yetiAuthRole==='admin';
 const say=(message,type='')=>{status.textContent=message;status.classList.toggle('is-success',type==='success');status.classList.toggle('is-error',type==='error')};
 function mode(editing){actions.hidden=!editing;read.classList.toggle('is-active',!editing);edit.classList.toggle('is-active',editing);read.setAttribute('aria-pressed',String(!editing));edit.setAttribute('aria-pressed',String(editing))}
 function visibility(){panel.hidden=!isAdmin();if(!isAdmin())mode(false)}
 visibility();document.addEventListener('yeti:auth-role-changed',visibility);
 read.addEventListener('click',()=>mode(false));edit.addEventListener('click',()=>{if(isAdmin()){mode(true);say('Select the replacement Loading-Unloading master PDF.')}});
 file.addEventListener('change',async()=>{
  proceed.disabled=true;const f=file.files?.[0];if(!f)return;
  if((f.type!=='application/pdf'&&!f.name.toLowerCase().endsWith('.pdf'))||f.size<100||f.size>18*1024*1024){file.value='';say('Select a valid PDF between 100 bytes and 18 MB.','error');return}
  const sig=new Uint8Array(await f.slice(0,5).arrayBuffer());
  if(String.fromCharCode(...sig)!=='%PDF-'){file.value='';say('The selected file is not a valid PDF.','error');return}
  proceed.disabled=false;say('Selected: '+f.name+' ('+(f.size/1024/1024).toFixed(1)+' MB).');
 });
 async function readStatus(){const r=await fetch(statusUrl+'?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('Status HTTP '+r.status);return r.json()}
 async function verify(s){
  if(s.state!=='published'||String(s.sourceSha256||'').toLowerCase()!==pendingSha.toLowerCase())return false;
  const mr=await fetch('./js/loading-unloading-pdf-manifest.js?v='+Date.now(),{cache:'no-store'});if(!mr.ok)throw Error('Active Loading-Unloading manifest unavailable.');
  const mt=await mr.text(),m=mt.match(/YETI_LOADING_UNLOADING_PDF_PACKAGE_URL\s*=\s*["']([^"']+)["']/);if(!m)throw Error('Active package pointer missing.');
  const pr=await fetch(new URL(m[1],location.href).href+'?v='+Date.now(),{cache:'no-store'});if(!pr.ok)throw Error('Published package not available.');
  const pkg=await pr.json();if(pkg.activation?.status!=='approved'||pkg.sourcePdf?.sha256!==pendingSha)throw Error('Active package does not match uploaded PDF.');
  const pdf=await fetch(new URL(pkg.sourcePdf.path,location.href).href+'?v='+Date.now(),{cache:'no-store'});if(!pdf.ok)throw Error('Published source PDF unavailable.');
  const bytes=await pdf.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',bytes),actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==pendingSha)throw Error('Published source PDF checksum mismatch.');
  if(pkg.extraction?.checkpointCount!==s.checkpointCount||pkg.sections?.length!==s.sectionCount)throw Error('Published section/checkpoint counts do not match publication status.');
  return true;
 }
 function published(s){pending=false;clearTimeout(timer);proceed.disabled=false;try{sessionStorage.removeItem('yetiLoadingPdfPending')}catch(_){}say('Published and verified: '+s.checkpointCount+' checkpoints in '+s.sectionCount+' PDF-defined sections. Refreshing…','success');setTimeout(()=>location.reload(),1200)}
 async function poll(){
  if(!pending||busy||document.visibilityState==='hidden')return;
  if(Date.now()-startedAt>30*60*1000){pending=false;proceed.disabled=false;say('Timed out. Check that the JSON was committed to GitHub. Previous approved PDF remains active.','error');return}
  busy=true;
  try{
   const s=await readStatus(),updated=Date.parse(s.updatedAt||'');
   if(s.state==='failed'&&Number.isFinite(updated)&&updated>=startedAt-2000&&(!s.sourceSha256||s.sourceSha256===pendingSha)){pending=false;proceed.disabled=false;say('Publication failed: '+(s.message||'PDF validation failed')+'. Previous approved PDF remains active.','error');return}
   if(!Number.isFinite(updated)||updated<startedAt-2000||s.sourceSha256!==pendingSha){say('Waiting for the JSON upload commit…');return}
   if(['validating','mapping','publishing'].includes(s.state)){say('Publishing · '+s.state.toUpperCase()+'…');return}
   if(s.state==='published'&&await verify(s)){published(s);return}
   say('Waiting for publication verification…');
  }catch(e){say('Status verification retry: '+e.message,'error')}
  finally{busy=false;if(pending)timer=setTimeout(poll,5000)}
 }
 proceed.addEventListener('click',async()=>{
  const f=file.files?.[0];if(!f||!isAdmin()){say('Admin login and a PDF selection are required.','error');return}
  proceed.disabled=true;const tab=window.open('about:blank','_blank');
  try{
   say('Generating verified JSON upload package…');
   const bytes=new Uint8Array(await f.arrayBuffer()),digest=await crypto.subtle.digest('SHA-256',bytes);
   const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
   const packageDoc={schemaVersion:1,packageType:'yeti-loading-unloading-pdf-intake',fileName:'loading-unloading-source.pdf',mimeType:'application/pdf',sizeBytes:bytes.length,sha256,generatedAt:new Date().toISOString(),pdfBase64:btoa(binary)};
   const blob=new Blob([JSON.stringify(packageDoc,null,2)],{type:'application/json'});
   if(blob.size>25*1024*1024)throw Error('Generated JSON exceeds the GitHub upload limit.');
   const url=URL.createObjectURL(blob),a=document.createElement('a'),name='loading-unloading-'+new Date().toISOString().replace(/[-:.TZ]/g,'').slice(0,14)+'.json';
   a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   pending=true;pendingSha=sha256;startedAt=Date.now();try{sessionStorage.setItem('yetiLoadingPdfPending',JSON.stringify({sha256,startedAt}))}catch(_){}
   if(tab&&!tab.closed)tab.location.href=uploadUrl;
   link.hidden=false;link.textContent='GitHub upload folder: '+uploadUrl;
   say('JSON downloaded. Upload it to the opened GitHub template-inbox folder and click Commit changes. Publication will be verified automatically.');
   poll();
  }catch(e){if(tab&&!tab.closed)tab.close();proceed.disabled=false;say('Could not prepare JSON: '+e.message,'error')}
 });
 try{const saved=JSON.parse(sessionStorage.getItem('yetiLoadingPdfPending')||'null');if(saved?.sha256&&saved?.startedAt){pendingSha=saved.sha256;startedAt=saved.startedAt;pending=true;proceed.disabled=true;mode(true);say('Tracking Loading-Unloading publication. Commit the JSON to GitHub if not already done.');poll()}}catch(_){}
 readStatus().then(s=>{
  if(s.state==='published'&&!pending){
   say('Active approved PDF: '+(s.version||'version verified')+' · '+s.checkpointCount+' checkpoints · '+s.sectionCount+' major sections.','success');
   const indicator=$('loadingPdfActiveIndicator');if(indicator){indicator.textContent='✓ APPROVED PDF ACTIVE';indicator.hidden=false;indicator.classList.add('is-verified')}
  }
 }).catch(()=>{});
 document.addEventListener('visibilitychange',()=>{if(pending&&document.visibilityState==='visible')poll()});
})();
