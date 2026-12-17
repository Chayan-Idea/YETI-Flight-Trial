const assert=require('node:assert/strict');
const {chromium}=require('playwright');

(async()=>{
 const site=(process.env.SITE_URL||'https://chayan-idea.github.io/YETI-Flight-Trial/').replace(/\/$/,'')+'/';
 const origin=new URL(site).origin;
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext();
  const externalRequests=[];
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){externalRequests.push(url.href);return route.abort();}
   return route.continue();
  });
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  const response=await page.goto(site+'pdf-runtime-smoke.html',{waitUntil:'domcontentloaded',timeout:30000});
  assert(response&&response.ok(), 'PDF runtime smoke page must load from GitHub Pages.');
  const report=await page.evaluate(()=>window.runYetiPdfRuntimeSmoke());
  assert.equal(report.status,'PASS');
  assert.equal(report.pdfjsVersion,'3.11.174');
  assert.equal(report.preservedSopPdfjsVersion,'4.10.38','Existing SOP PDF.js global must remain unchanged.');
  assert.equal(report.pdfLibAvailable,true);
  assert.equal(report.workerOrigin,origin);
  assert.equal(report.renderedPages,report.sourcePages);
  assert.equal(report.exportedPages,report.sourcePages);
  assert.equal(externalRequests.length,0,'PDF runtime smoke test must not request external CDN resources.');
  assert.deepEqual(pageErrors,[],'PDF runtime smoke page must not raise uncaught browser exceptions.');
  process.stdout.write('Live YETI PDF runtime smoke test passed: '+JSON.stringify(report)+'\n');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
