const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const index=read('index.html'),page=read('flight-data-review/index.html');
const css=read('css/flight-log-analyzer.css'),sw=read('service-worker.js');
assert.ok(index.includes('src="./flight-data-review/index.html"'),'iframe must be in app');
const panel=index.indexOf('id="flightLogAnalyzerPanel"'),frame=index.indexOf('src="./flight-data-review/index.html"');
const panelEnd=index.indexOf('</section>',frame);
assert.ok(panel>=0&&frame>panel&&panelEnd>frame,'iframe must be scoped to Flight Log Analyzer');
assert.ok(css.includes('#flightLogAnalyzerPanel .flight-data-review-frame'));
assert.ok(page.includes('Upload Veronte CSV'));
assert.ok(!page.includes('Restore supplied log')&&!page.includes('Supplied incident-day log')&&!page.includes('__GZ__'));
assert.ok(!page.includes('cdn.plot.ly')&&!page.includes('cdn.jsdelivr.net'));
for(const name of ['plotly-basic-2.35.2.min.js','papaparse-5.4.1.min.js','jspdf-4.2.1.umd.min.js']){
 const file='vendor/flight-data-review/'+name;
 assert.ok(page.includes('../'+file));assert.ok(fs.existsSync(path.join(root,file)));assert.ok(sw.includes('./'+file));
}
assert.ok(page.includes('Upload a Veronte CSV to begin.'));
assert.ok(sw.includes('yeti-flight-trial-shell-v\\d+'));
assert.ok(sw.includes('cache.put(cacheKey,copy)'),'nested iframe documents must be cached at their own URL');
assert.ok(sw.includes('caches.match(cacheKey)'),'nested iframe documents must have an exact offline fallback');
const start=page.indexOf('<script>')+8,end=page.lastIndexOf('</script>');
assert.ok(start>=8&&end>start,'inline dashboard script must exist');
new vm.Script(page.slice(start,end),{filename:'flight-data-review inline script'});
let depth=0;for(const ch of css){if(ch==='{')depth++;if(ch==='}')depth--;assert.ok(depth>=0)}assert.equal(depth,0);
console.log('Flight Data Review isolation, upload-first behavior, local dependencies, syntax and offline-cache checks passed.');
