const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('index.html'),domain=read('js/yeti-work-domain.js'),nav=read('js/main-navigation.js'),qcJs=read('js/qc-workspace.js'),sw=read('service-worker.js'),build=read('scripts/build-site.mjs');
assert.match(html,/id="qcDomainWorkspace"/);
for(const p of ['\.\/qc\/index\.html','\.\/qc\/visual-inspection\.html','\.\/qc\/calibration-tracker\.html'])assert.match(html,new RegExp('data-src="'+p+'"'));
assert.match(html,/id="qcToolFrame"/);
assert.match(html,/sandbox="allow-scripts allow-same-origin allow-modals allow-downloads allow-popups allow-forms"/);
assert.match(html,/qc-workspace\.js\?v=1/);
assert.match(domain,/yeti:work-domain-changed/);
assert.match(nav,/if\(isQc\)[\s\S]*?panel\.hidden=true/);
assert.match(qcJs,/event\.target\.closest\('\[data-qc-tool\]'\)/);
assert.match(qcJs,/frame\.src=src/);
for(const p of ['\.\/qc\/index\.html','\.\/qc\/visual-inspection\.html','\.\/qc\/calibration-tracker\.html'])assert.match(sw,new RegExp(p));
assert.match(build,/'qc'/);
const dimensional=read('qc/index.html'),visual=read('qc/visual-inspection.html'),calibration=read('qc/calibration-tracker.html');
assert.match(dimensional,/const KEY = 'yeti-qc-ir-draft-v1:' \+ QC_USER_SCOPE/);
assert.match(dimensional,/indexedDB\.open\('yeti-qc-' \+ QC_USER_SCOPE/);
assert.match(visual,/iqc-visual-draft-v1:' \+ QC_USER_SCOPE/);
assert.match(visual,/indexedDB\.open\('iqc-visual-' \+ QC_USER_SCOPE/);
assert.match(calibration,/iqc-cal-register-v1/);
for(const source of [dimensional,visual,calibration]){
 assert.match(source,/QC_USER_SCOPE/);
 assert.doesNotMatch(source,/<link\s+rel=["']manifest["']/i);
}
console.log('YETI QC integration checks passed.');