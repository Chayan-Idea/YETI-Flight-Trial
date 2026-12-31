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
