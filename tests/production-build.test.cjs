const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const output=fs.mkdtempSync(path.join(os.tmpdir(),'yeti-production-site-'));
try{
 execFileSync(process.execPath,[path.join(root,'scripts/build-site.mjs'),output],{cwd:root,stdio:'inherit'});
 for(const file of ['index.html','manifest.webmanifest','service-worker.js','qc/index.html','qc/visual-inspection.html','qc/calibration-tracker.html','flight-data-review/index.html','vendor/flight-data-review/plotly-basic-2.35.2.min.js','vendor/flight-data-review/papaparse-5.4.1.min.js','vendor/flight-data-review/jspdf-4.2.1.umd.min.js','js/flight-preparation.js','js/flight-trial-sop-editor.js','js/propulsion-analyser.js','js/propulsion-analysis-engine.js','css/app.css','css/propulsion-analyser.css','data/flight-trial-sop.json','data/sop-publication-status.json']){
  assert.ok(fs.existsSync(path.join(output,file)),'Production package must include '+file);
 }
 for(const file of ['.github','docs','scripts','tests','template-inbox','schemas','README.md','sw.js']){
  assert.ok(!fs.existsSync(path.join(output,file)),'Production package must exclude '+file);
 }
 const manifestText=fs.readFileSync(path.join(output,'js/daily-airworthiness-pdf-manifest.js'),'utf8');
 const pointer=manifestText.match(/YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL\s*=\s*["']([^"']+)["']/);
 assert.ok(pointer,'Production build must contain the active Daily Airworthiness package pointer');
 const packagePath=pointer[1].replace(/^\.\//,'');
 const activePackage=JSON.parse(fs.readFileSync(path.join(output,packagePath),'utf8'));
 assert.ok(fs.existsSync(path.join(output,activePackage.sourcePdf.path)),'Production build must include the active source PDF');
 if(activePackage.sourcePdf.sha256==='169557ba81bc4d05de3e33be527e340aef3afe511ab7054b64b5fc0ab00659d1'){
  assert.ok(activePackage.template.specialFields?.checkerReviewer,'The current approved Daily Airworthiness PDF must map Checker/Reviewer signature into its source table cell');
  assert.equal(activePackage.template.signatureMode,'mapped-source-cell','The current approved PDF must not append a separate signature page');
  assert.deepEqual(activePackage.template.specialFields.checkerReviewer,
   {page:2,x:107.22,y:424.32,width:682.8,height:48.3},
   'Checker Signature must occupy the merged source-PDF table cell on page 2');
 }
 assert.ok(activePackage.template.header?.trialPhase&&activePackage.template.header?.trialStage&&activePackage.template.header?.flightPlace&&activePackage.template.header?.flightDate,'Active package must map all Trial Information fields');
 if(activePackage.template.signatureMode==='mapped-source-cell'){
  assert.ok(activePackage.template.specialFields?.checkerReviewer,'Mapped signature mode requires the Checker Signature source cell');
 }else{
  assert.equal(activePackage.template.signatureMode,'append-signature-page','When source cells cannot be mapped safely, signatures must use the supported appended-page fallback');
 }
 for(const section of activePackage.sections||[])for(const item of section.items||[])for(const field of item.valueFields||[]){
  assert.ok(activePackage.template.fieldBoxes?.[field.key],'Every dynamic PDF input must have an exact mapped source cell: '+field.key);
 }
 const templateRoot=path.join(output,'assets/templates/IF_YETI_TD0_FTR_CKT_005');
 const shippedVersions=fs.readdirSync(templateRoot,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name);
 assert.deepEqual(shippedVersions,[path.basename(path.dirname(packagePath))],'Production build must ship only the active checklist revision');
 const sw=fs.readFileSync(path.join(output,'service-worker.js'),'utf8');
 const start=sw.indexOf('const SHELL=['),end=sw.indexOf('];',start);
 assert.ok(start>=0&&end>start,'Production service-worker shell list must be present');
 for(const match of sw.slice(start,end).matchAll(/['"]([^'"]+)['"]/g)){
  assert.ok(fs.existsSync(path.join(output,match[1].replace(/^\.\//,''))),'Precached production asset must exist: '+match[1]);
 }
 const index=fs.readFileSync(path.join(output,'index.html'),'utf8');
 for(const file of ['qc/index.html','qc/visual-inspection.html','qc/calibration-tracker.html'])assert.ok(fs.existsSync(path.join(output,file)),'Production package must include QC application '+file);
 for(const match of index.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)){
  const ref=match[1].split(/[?#]/,1)[0];
  if(/^https?:/i.test(ref))continue;
  assert.ok(fs.existsSync(path.join(output,ref.replace(/^\.\//,''))),'Production script must exist: '+ref);
 }
 console.log('Production build inclusion, exclusion, and offline-shell tests passed.');
}finally{
 fs.rmSync(output,{recursive:true,force:true});
}
