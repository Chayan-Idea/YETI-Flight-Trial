const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const site=(process.env.SITE_URL||'https://chayan-idea.github.io/YETI-Flight-Trial/').replace(/\/$/,'')+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  const response=await page.goto(site,{waitUntil:'domcontentloaded',timeout:30000});
  assert(response&&response.ok(),'YETI application must load from GitHub Pages.');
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
  assert.deepEqual(pageErrors,[],'Application must not throw uncaught JavaScript exceptions during checklist startup.');
  process.stdout.write('Live Loading-Unloading checklist smoke test passed: '+JSON.stringify(result)+'\n');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
