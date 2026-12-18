const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {loginToYeti}=require('./helpers/yeti-login.cjs');
(async()=>{
 const site=(process.env.SITE_URL||'https://chayan-idea.github.io/YETI-Flight-Trial/').replace(/\/$/,'')+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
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
   visible:!document.querySelector('#loadingChecklistSection').hidden
  }));
  assert.equal(result.sections.length,4,'The four source-PDF major sections must render.');
  assert.equal(result.items,21,'All 21 source-PDF checkpoints must render.');
  assert.equal(result.resultInputs,21,'Every checkpoint must have a result selector.');
  assert.equal(result.remarksInputs,21,'Every checkpoint must have a remarks input.');
  assert.equal(result.visible,true,'Loading-Unloading checklist tab must be visible after selection.');
  await page.waitForFunction(()=>Boolean(window.YETI_ACTIVE_LOADING_PDF_TEMPLATE&&window.YETI_PDF_OVERLAY_RENDERER),{timeout:20000});
  const exportDiagnostics=await page.evaluate(async()=>{
   const active=window.YETI_ACTIVE_LOADING_PDF_TEMPLATE,renderer=window.YETI_PDF_OVERLAY_RENDERER;
   const trial={loadingUavNameId:'YETI TEST 900',loadingFrom:'ORIGIN TEST',unloadingAt:'DESTINATION TEST',loadingDate:'18-12-2026',unloadingDate:'19-12-2026'};
   const bytes=await renderer.exportPdf(active,active.package.template,null,[],{},trial);
   const [pdfjs]=await renderer.libraries(),pdf=await pdfjs.getDocument({data:bytes}).promise;
   const page=await pdf.getPage(2),content=await page.getTextContent();
   return {version:active.package.document.version,headerPages:active.package.template.headerPages,pageTwoText:content.items.map(item=>item.str).join(' ')};
  });
  for(const value of ['YETI TEST 900','ORIGIN TEST','DESTINATION TEST','18-12-2026','19-12-2026'])
   assert(exportDiagnostics.pageTwoText.includes(value),'Second PDF page must contain user-entered field value: '+value+'; diagnostics: '+JSON.stringify(exportDiagnostics));
  assert.deepEqual(pageErrors,[],'Application must not throw uncaught JavaScript exceptions during checklist startup or PDF export.');
  process.stdout.write('Live Loading-Unloading checklist and page-2 input export test passed: '+JSON.stringify(result)+'\n');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
