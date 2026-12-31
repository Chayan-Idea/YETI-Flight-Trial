const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {loginToYeti}=require('./helpers/yeti-login.cjs');
(async()=>{
 const site=(process.env.SITE_URL||'https://chayan-idea.github.io/YETI-Flight-Trial/').replace(/\/$/,'')+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();
  const pageErrors=[],browserErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')browserErrors.push(message.text())});
  const response=await page.goto(site,{waitUntil:'domcontentloaded',timeout:30000});
  assert(response&&response.ok(),'YETI application must load from GitHub Pages.');
  await loginToYeti(page,'user','vv');
  await page.locator('#loadingTabBtn').click();
  await page.waitForFunction(()=>document.querySelectorAll('#loadingList .loading-item').length===21,{timeout:15000});
  const result=await page.evaluate(()=>({
   sections:[...document.querySelectorAll('#loadingList details.loading-accordion')].map(x=>x.querySelector('summary span')?.textContent?.trim()),
   items:document.querySelectorAll('#loadingList .loading-item').length,
   resultInputs:document.querySelectorAll('#loadingList select[data-load-k="status"]').length,
   remarksInputs:document.querySelectorAll('#loadingList input[data-load-k="remark"]').length,
   visible:!document.querySelector('#loadingChecklistSection').hidden,
   previewButtonCount:document.querySelectorAll('#loadingPreviewBtn').length,
   previewPanelVisible:document.querySelector('#loadingPreviewPanel')?.classList.contains('show')===true,
   closePreviewButtonCount:document.querySelectorAll('#loadingClosePreview').length
  }));
  assert.equal(result.sections.length,4,'The four source-PDF major sections must render.');
  assert.equal(result.items,21,'All 21 source-PDF checkpoints must render.');
  assert.equal(result.resultInputs,21,'Every checkpoint must have a result selector.');
  assert.equal(result.remarksInputs,21,'Every checkpoint must have a remarks input.');
  assert.equal(result.visible,true,'Loading-Unloading checklist tab must be visible after selection.');
  assert.equal(result.previewButtonCount,0,'The manual Preview filled checklist button must be removed.');
  assert.equal(result.previewPanelVisible,true,'The PDF preview must remain visible without a manual open action.');
  assert.equal(result.closePreviewButtonCount,0,'The always-live PDF preview must not be manually closable.');
  assert.equal(await page.locator('#loadingPdfPreviewZoomControls').count(),1,'Loading-Unloading preview must expose the full DAC-equivalent toolbar.');
  assert.equal(await page.locator('#loadingPdfPreviewExpand').count(),1,'Loading-Unloading preview must expose full-screen expansion.');
  await page.waitForFunction(()=>Boolean(window.YETI_ACTIVE_LOADING_PDF_TEMPLATE&&window.YETI_PDF_OVERLAY_RENDERER),{timeout:20000});
  await page.waitForFunction(()=>Boolean(document.querySelector('#loadingPreviewContent .yeti-pdf-preview-stage')),{timeout:20000});
  await page.locator('#loadingPdfPreviewZoomControls [data-pdf-zoom="in"]').click();
  await page.waitForFunction(()=>document.querySelector('#loadingPreviewContent').dataset.previewZoom==='1.25',{timeout:5000});
  assert.equal(await page.locator('#loadingPdfPreviewZoomLevel').textContent(),'125%','Zoom indicator must update for Loading-Unloading preview.');
  await page.locator('#loadingPdfPreviewZoomControls [data-pdf-zoom="reset"]').click();
  await page.waitForFunction(()=>document.querySelector('#loadingPreviewContent').dataset.previewZoom==='1',{timeout:5000});
  await page.locator('#loadingPdfPreviewExpand').click();
  await page.waitForFunction(()=>document.querySelector('#loadingPreviewPanel').classList.contains('pdf-preview-expanded'),{timeout:5000});
  await page.locator('#loadingPdfPreviewClose').click();
  await page.waitForFunction(()=>!document.querySelector('#loadingPreviewPanel').classList.contains('pdf-preview-expanded'),{timeout:5000});
  await page.evaluate(()=>{
   const renderer=window.YETI_PDF_OVERLAY_RENDERER,original=renderer.renderPreview.bind(renderer);
   window.__loadingPreviewLast=null;
   renderer.renderPreview=async(...args)=>{window.__loadingPreviewLast={trialInfo:args[6],answers:args[5]};return original(...args)};
  });
  await page.evaluate(()=>{window.__loadingInputDebug={count:0};document.querySelector('#loadingChecklistSection').addEventListener('input',event=>{if(event.target.id==='loadingUavNameId')window.__loadingInputDebug.count++})});
  await page.locator('#loadingUavNameId').fill('AUTO REFRESH TEST UAV');
  await page.waitForTimeout(500);
  const metadataRefreshDebug=await page.evaluate(()=>({value:document.querySelector('#loadingUavNameId')?.value,inputEvents:window.__loadingInputDebug?.count,last:window.__loadingPreviewLast,active:Boolean(window.YETI_ACTIVE_LOADING_PDF_TEMPLATE),activeKeys:Object.keys(window.YETI_ACTIVE_LOADING_PDF_TEMPLATE||{}),pdfBytesType:Object.prototype.toString.call(window.YETI_ACTIVE_LOADING_PDF_TEMPLATE?.pdfBytes),pdfBytesLength:window.YETI_ACTIVE_LOADING_PDF_TEMPLATE?.pdfBytes?.byteLength,renderer:Boolean(window.YETI_PDF_OVERLAY_RENDERER),refreshCount:window.YETI_LOADING_METADATA_REFRESH_COUNT||0,preview:document.querySelector('#loadingPreviewContent')?.textContent?.slice(0,300)}));
  assert.equal(metadataRefreshDebug.last?.trialInfo?.loadingUavNameId,'AUTO REFRESH TEST UAV','Metadata input must trigger the live PDF renderer: '+JSON.stringify({metadataRefreshDebug,pageErrors,browserErrors}));
  await page.locator('#loadingList select[data-load-id="1.1"][data-load-k="status"]').selectOption('Pass');
  await page.waitForFunction(()=>window.__loadingPreviewLast?.answers?.['1.1']?.status==='Pass',{timeout:10000});
  await page.locator('#loadingList input[data-load-id="1.1"][data-load-k="remark"]').fill('AUTOMATIC REMARK REFRESH TEST');
  await page.waitForFunction(()=>window.__loadingPreviewLast?.answers?.['1.1']?.remarks==='AUTOMATIC REMARK REFRESH TEST',{timeout:10000});
  const exportDiagnostics=await page.evaluate(async()=>{
   const active=window.YETI_ACTIVE_LOADING_PDF_TEMPLATE,renderer=window.YETI_PDF_OVERLAY_RENDERER;
   const trial={loadingUavNameId:'YETI TEST 900',loadingFrom:'ORIGIN TEST',unloadingAt:'DESTINATION TEST',loadingDate:'18-12-2026',unloadingDate:'19-12-2026'};
   const canvas=document.createElement('canvas');canvas.width=96;canvas.height=64;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#e8f3ec';ctx.fillRect(0,0,96,64);ctx.fillStyle='#16734a';ctx.fillRect(12,12,72,40);
   const photos=Array.from({length:7},(_,index)=>({id:'loading-photo-regression-'+(index+1),category:'loading',name:'LOADING EVIDENCE TEST '+(index+1),remarks:'LOADING PHOTO REMARK TEST '+(index+1),data:canvas.toDataURL('image/png')}));
   const preview=document.createElement('div');preview.style.width='1000px';document.body.appendChild(preview);
   await renderer.renderPreview(preview,active,active.package.template,null,photos,{},trial);
   const firstGrid=preview.querySelector('.yeti-pdf-source-page .yeti-pdf-photo-page div[style*="grid-template-columns"]');
   const previewEvidence={pages:preview.querySelectorAll('.yeti-pdf-photo-page').length,images:preview.querySelectorAll('.yeti-pdf-photo-page img').length,inlinePages:preview.querySelectorAll('.yeti-pdf-source-page .yeti-pdf-photo-page').length,columns:firstGrid?.style.gridTemplateColumns.match(/^repeat\((\d+)/)?.[1]||'',caption:preview.textContent.includes('LOADING EVIDENCE TEST 1'),remarks:preview.textContent.includes('LOADING PHOTO REMARK TEST 1')};
   const bytes=await renderer.exportPdf(active,active.package.template,null,photos,{},trial);
   const [pdfjs]=await renderer.libraries(),pdf=await pdfjs.getDocument({data:bytes}).promise;
   const pageTwo=await pdf.getPage(2),pageTwoContent=await pageTwo.getTextContent();
   const pageThree=await pdf.getPage(3),pageThreeContent=await pageThree.getTextContent();
   return {version:active.package.document.version,headerPages:active.package.template.headerPages,pageCount:pdf.numPages,pageTwoText:pageTwoContent.items.map(item=>item.str).join(' '),pageThreeText:pageThreeContent.items.map(item=>item.str).join(' '),previewEvidence,acceptedPhotoCount:renderer.safePhotos(photos).length};
  });
  for(const value of ['YETI TEST 900','ORIGIN TEST','DESTINATION TEST','18-12-2026','19-12-2026'])
   assert(exportDiagnostics.pageTwoText.includes(value),'Second PDF page must contain user-entered field value: '+value+'; diagnostics: '+JSON.stringify(exportDiagnostics));
  assert.equal(exportDiagnostics.acceptedPhotoCount,7,'Shared renderer must retain all valid Loading-Unloading evidence photos.');
  assert.deepEqual(exportDiagnostics.previewEvidence,{pages:2,images:7,inlinePages:1,columns:'3',caption:true,remarks:true},'Live preview must flow six photos into a 2-row × 3-column grid on the available source page, then continue remaining evidence on an appended page.');
  assert.equal(exportDiagnostics.pageCount,3,'Seven photos must place six on the existing continuation page and append exactly one overflow evidence page.');
  for(const value of ['PHOTO EVIDENCE','LOADING EVIDENCE TEST 1','LOADING EVIDENCE TEST 6','LOADING PHOTO REMARK TEST 6'])
   assert(exportDiagnostics.pageTwoText.includes(value),'Inline evidence on source page 2 must contain '+value+'; diagnostics: '+JSON.stringify(exportDiagnostics));
  for(const value of ['PHOTO EVIDENCE','LOADING EVIDENCE TEST 7','LOADING PHOTO REMARK TEST 7'])
   assert(exportDiagnostics.pageThreeText.includes(value),'Overflow evidence page must contain '+value+'; diagnostics: '+JSON.stringify(exportDiagnostics));
  assert.deepEqual(pageErrors,[],'Application must not throw uncaught JavaScript exceptions during checklist startup or PDF export.');
  process.stdout.write('Live Loading-Unloading checklist and page-2 input export test passed: '+JSON.stringify(result)+'\n');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
