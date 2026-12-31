const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('index.html'),domain=read('js/yeti-work-domain.js'),nav=read('js/main-navigation.js'),qcJs=read('js/qc-workspace.js'),sw=read('service-worker.js'),build=read('scripts/build-site.mjs'),css=read('css/app.css');
assert.match(html,/id="qcDomainWorkspace"/);
assert.match(html,/id="qcToolTabs"[^>]*role="tablist"/);
for(const id of ['qcDimensionalTab','qcVisualTab','qcCalibrationTab'])assert.match(html,new RegExp('id="'+id+'"[^>]*role="tab"'));
for(const p of ['\.\/qc\/index\.html','\.\/qc\/visual-inspection\.html','\.\/qc\/calibration-tracker\.html'])assert.match(html,new RegExp('data-src="'+p+'"'));
assert.match(html,/id="qcToolFrame"/);
assert.match(html,/sandbox="allow-scripts allow-same-origin allow-modals allow-downloads allow-popups allow-forms"/);
assert.match(html,/qc-workspace\.js\?v=3/);
assert.doesNotMatch(html,/ACTIVE QC APPLICATION|qcToolFrameTitle|READY/,'Remove repeated external active-app title and status.');
assert.match(html,/qc-tab-label">Dimensional</);
assert.match(html,/qc-tab-label">Incoming Visual</);
assert.match(html,/qc-tab-label">Calibration Tracker</);
assert.match(domain,/yeti:work-domain-changed/);
assert.match(nav,/if\(isQc\)[\s\S]*?panel\.hidden=true/);
assert.match(qcJs,/ArrowRight/);
assert.match(qcJs,/ArrowLeft/);
assert.match(qcJs,/aria-selected/);
assert.match(qcJs,/frame\.src=src/);
assert.match(css,/\.qc-tool-tabs\{display:grid;width:100%;min-width:0;box-sizing:border-box;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(css,/\.qc-tool-tab\.active\{background:linear-gradient\(115deg,#123b70,#1769aa\)/);
assert.match(css,/#dceaf7/);
assert.doesNotMatch(css,/#087e83|#145b60|#176f74|#315e62/,'QC navigation should use the unified blue palette.');
assert.match(css,/@media\(max-width:760px\)[\s\S]*?overflow-x:auto/);
for(const p of ['\.\/qc\/index\.html','\.\/qc\/visual-inspection\.html','\.\/qc\/calibration-tracker\.html'])assert.match(sw,new RegExp(p));
assert.match(sw,/yeti-flight-trial-shell-v350/);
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
console.log('YETI QC tab redesign checks passed.');

assert.match(css,/\.qc-domain-workspace\{display:block;width:100%;max-width:1120px/);
assert.match(css,/\.qc-tool-frame-wrap\{display:block;width:100%;min-width:0/);
assert.match(css,/\.qc-tool-frame\{display:block;width:100%;max-width:none;min-width:0/);

const qcDimensionalPage=read('qc/index.html'),qcVisualPage=read('qc/visual-inspection.html'),qcCalibrationPage=read('qc/calibration-tracker.html');
assert.doesNotMatch(qcDimensionalPage,/href=["'](?:visual-inspection|calibration-tracker)\.html["']/,'Dimensional app must not show duplicate cross-app links.');
for(const [name,source] of [['Visual inspection',qcVisualPage],['Calibration tracker',qcCalibrationPage]]){
 assert.doesNotMatch(source,/<nav[^>]*class=["']mods["']/i,name+' must not render duplicate cross-app navigation.');
 assert.doesNotMatch(source,/CFG\.modules|currentModule:\s*['"](?:vis|cal)['"]/,name+' must not retain duplicate module navigation config.');
}
assert.doesNotMatch(qcCalibrationPage,/btnAddTop/,'Remove the redundant top-bar add button.');
assert.match(qcCalibrationPage,/id="btnAdd"/,'Keep Add instrument in the Instrument register.');
assert.match(qcCalibrationPage,/\$\('#btnAdd'\)\.addEventListener\('click', \(\) => openItemDlg\(null\)\)/,'Keep Add instrument behaviour.');
assert.match(qcDimensionalPage,/id="btnSave"/); assert.match(qcDimensionalPage,/id="fileLoad"/); assert.match(qcDimensionalPage,/id="btnNew"/);
assert.match(qcVisualPage,/id="btnSave"/); assert.match(qcVisualPage,/id="fileLoad"/); assert.match(qcVisualPage,/id="btnNew"/);
console.log('QC duplicate cross-application navigation removal checks passed.');

