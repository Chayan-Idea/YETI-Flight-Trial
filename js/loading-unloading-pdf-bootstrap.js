/* Independent Loading-Unloading PDF package bootstrap. It never changes the 01C DAC template. */
(function(root){
 'use strict';
 const url=root.YETI_LOADING_UNLOADING_PDF_PACKAGE_URL;
 if(!url)return;
 async function sha256(buffer){
  if(!root.crypto?.subtle)throw new Error('SHA-256 verification is unavailable.');
  const digest=await root.crypto.subtle.digest('SHA-256',buffer);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 }
 async function start(){
  const host=document.getElementById('loadingList');
  try{
   const response=await fetch(url+'?v='+Date.now(),{cache:'no-store'});
   if(!response.ok)throw new Error('Loading-Unloading package fetch failed: '+response.status);
   const pkg=await response.json();
   if(pkg.packageVersion!==1||pkg.activation?.status!=='approved'||pkg.document?.templateId!=='IF_YETI_TD0_FTR_CKT_003')throw new Error('Loading-Unloading package identity/approval is invalid.');
   if(!Array.isArray(pkg.sections)||!pkg.sections.length)throw new Error('The approved package contains no major PDF sections.');
   const items=pkg.sections.flatMap(s=>s.items||[]),ids=items.map(i=>i.id);
   if(!items.length||new Set(ids).size!==ids.length)throw new Error('Checkpoint row identities are missing or duplicated.');
   const template=pkg.template||{},columns=template.columns||{};
   if(Object.keys(template.rows||{}).length!==items.length||items.some(i=>!template.rows[i.id]))throw new Error('One or more checkpoints do not have a source-PDF row mapping.');
   if(!Number.isFinite(columns.passCenterX)||!Number.isFinite(columns.failCenterX)||!(columns.passCenterX<columns.failCenterX)||!Number.isFinite(columns.remarksLeft)||!Number.isFinite(columns.remarksRight)||columns.remarksRight<=columns.remarksLeft)throw new Error('Source-PDF Pass/Fail/Remark columns could not be verified.');
   if(template.signatureMode!=='append-signature-page'&&!template.specialFields?.checkerReviewer)throw new Error('Signature destination is neither mapped nor explicitly configured as a safe appendix.');
   const continuation=template.specialFields?.continuationDetails,signature=template.specialFields?.checkerReviewer;
   if(continuation){const page=Number(continuation.page),geometry=(template.pageGeometries||[]).find(x=>Number(x.page)===page);if(page!==2||!geometry||![continuation.x,continuation.y,continuation.width,continuation.height].every(Number.isFinite)||continuation.x<0||continuation.y<0||continuation.x+continuation.width>geometry.width||continuation.y+continuation.height>geometry.height)throw new Error('Page-2 user-detail mapping is outside the approved PDF page.');if(signature&&Number(signature.page)===page&&continuation.y+continuation.height>=signature.y)throw new Error('Page-2 user-detail mapping overlaps the signature cell.');}
   const pdfUrl=new URL(pkg.sourcePdf.path,root.location.href);
   const pdfResponse=await fetch(pdfUrl.href,{cache:'no-store'});
   if(!pdfResponse.ok)throw new Error('Loading-Unloading source PDF fetch failed: '+pdfResponse.status);
   const bytes=await pdfResponse.arrayBuffer();
   if(new TextDecoder().decode(new Uint8Array(bytes.slice(0,5)))!=='%PDF-'||await sha256(bytes)!==pkg.sourcePdf.sha256)throw new Error('Loading-Unloading source PDF checksum verification failed.');
   const candidate={package:pkg,pdfBytes:bytes,sourceUrl:pdfUrl.href,validation:{valid:true,checkpointCount:items.length}};
   root.YETI_ACTIVE_LOADING_PDF_TEMPLATE=candidate;
   root.YETI_LOADING_UNLOADING_SECTIONS=pkg.sections;
   root.dispatchEvent(new CustomEvent('yeti:loading-pdf-template-activated',{detail:{template:pkg.template,sections:pkg.sections,source:candidate}}));
  }catch(error){
   root.YETI_LOADING_PDF_TEMPLATE_STATUS={status:'load-failed',error:error.message};
   console.error('Loading-Unloading PDF package could not be activated safely.',error);
   if(host){const alert=document.createElement('p');alert.className='alert alert-danger';alert.textContent='The approved Loading-Unloading PDF template could not be verified. The previous checklist remains available; PDF-native preview/export is disabled until a valid package is published.';host.prepend(alert);}
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window);
