const fs=require('fs'),assert=require('assert'),vm=require('vm');
const css=fs.readFileSync('css/app.css','utf8'),html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('js/flight-trial-input.js','utf8'),data=JSON.parse(fs.readFileSync('data/flight-trial-input.json','utf8'));
assert.equal(data.sections.length,4);
assert.deepEqual(data.sections.map(s=>s.title),['Flight Trial Basic Information','Pre Flight Checks','Ongoing Flight Check','Post Flight Check']);
assert(data.sections.every(s=>(s.subsections||[]).length===0));
assert.equal(data.sections[1].checkpoints.length,71,'All current checkpoints, including archived history, are retained.');
assert.equal(data.sections[1].checkpoints.filter(c=>c.enabled!==false&&!c.archived).length,66);
assert(html.includes('id="ftiSectionsHost"'));
assert.equal((html.match(/id="ftiSectionsHost"/g)||[]).length,1);
assert(!html.includes('id="preFlightChecks"'));
assert(!html.includes('id="ongoingFlightChecks"'));
assert(!html.includes('id="postFlightCheck"'));
assert(js.includes('const data=active()'));
assert(js.includes("const groups=[];direct.forEach(item=>"));
assert(js.includes("item.groupTitle||''"));
assert(js.includes('fti-report-subsection'));
assert(js.includes('group.title'));
assert(js.includes('class=\"fti-checkpoint-group\"'));
assert(js.includes('yeti-flight-trial-input-draft-v4'));
assert(js.includes('renderLivePdf()'));
console.log('01C unique four-section JSON layout and shared edit/read PDF renderer checks passed.');
assert(js.includes('class="fti-report-table"'));
assert(js.includes('<col class="fti-col-no">'));
assert(css.includes('.fti-report-table col.fti-col-no{width:12%}'));
assert(css.includes('.fti-report-table col.fti-col-checkpoint{width:30%}'));
assert(css.includes('.fti-report-table col.fti-col-status{width:16%}'));
assert(css.includes('.fti-report-table col.fti-col-remarks{width:42%}'));
assert(css.includes('.fti-report-table th:nth-child(1),.fti-report-table th:nth-child(3),.fti-report-table td:nth-child(1),.fti-report-table td:nth-child(3){text-align:center}'));

const ftiData=JSON.parse(fs.readFileSync('data/flight-trial-input.json','utf8'));
const preFlight=ftiData.sections.find(s=>s.title==='Pre Flight Checks');
const preFlightGroups=[...new Set(preFlight.checkpoints.map(c=>c.groupTitle).filter(Boolean))];
assert.equal(preFlightGroups.length,18);
assert(js.includes('class="fti-checkpoint-group"'));
assert(js.includes('class="fti-group-title"'));
assert(js.includes('class="fti-group-count"'));
assert(js.includes('class="fti-report-subsection"><h4>'));
assert(css.includes('.fti-checkpoint-group>summary'));
assert(css.includes('.fti-checkpoint-group[open] .fti-group-toggle:before'));

const hierarchyCss=fs.readFileSync('css/app.css','utf8');
assert(hierarchyCss.includes('#ftiSectionsHost>.fti-main-section>.fti-main-heading{'));
assert(hierarchyCss.includes('background:#17466d'));
assert(hierarchyCss.includes('#ftiSectionsHost .fti-checkpoint-group>summary'));
assert(hierarchyCss.includes('background:#e8f2fb'));
assert(hierarchyCss.includes('padding:14px 16px 6px 20px'));
assert(hierarchyCss.includes('.fti-report-section>h3'));
assert(hierarchyCss.includes('.fti-report-section>.fti-report-subsection>h4'));

assert(js.includes('data-fti="add-group"'));
assert(js.includes('>+ Add subsection</button>'));
assert(js.includes('data-fti="edit-group"'));
assert(js.includes('data-fti="add-group-checkpoint"'));
assert(js.includes("if(act==='add-group')addGroup(sid)"));
assert(js.includes("if(act==='edit-group')editGroup(sid,b.dataset.group)"));
assert(js.includes("items.forEach(c=>c.groupTitle=title)"));
assert(css.includes('.fti-group-admin-actions'));


assert(js.includes('function checkpointNumberInUse(section,number,excludeId)'));
assert(js.includes("c.enabled!==false&&!c.archived&&String(c.displayId||'').trim()"));
assert(js.includes("active checkpoint in this section"));
assert(js.includes("if(c.enabled!==false&&!c.archived){const number=String(c.displayId).trim();"));

assert(js.includes('function moveMainSection(sid,delta)'));
assert(js.includes('function moveGroup(sid,title,delta)'));
assert(js.includes('data-fti="move-section-up"'));
assert(js.includes('data-fti="move-section-down"'));
assert(js.includes('data-fti="move-group-up"'));
assert(js.includes('data-fti="move-group-down"'));
assert(js.includes("if(act==='move-group-up')moveGroup(sid,b.dataset.group,-1)"));
assert(css.includes('.fti-main-order-actions'));

assert(js.includes('function moveCheckpoint(sid,itemId,delta)'));
assert(js.includes('data-fti="move-checkpoint-up"'));
assert(js.includes('data-fti="move-checkpoint-down"'));
assert(js.includes("if(act==='move-checkpoint-up')moveCheckpoint(sid,id,-1)"));
assert(js.includes("if(act==='move-checkpoint-down')moveCheckpoint(sid,id,1)"));
assert(css.includes('button[data-fti^="move-checkpoint-"]'));

assert(js.includes("const openGroups=new Set([...host.querySelectorAll('details.fti-checkpoint-group[open]')].map(d=>d.dataset.section+'::'+d.dataset.group))"));
assert(js.includes("openGroups.has(section.id+'::'+g.title)?' open':'"));
assert(js.includes("data-section=\"'+esc(section.id)+'\" data-group=\"'+esc(g.title)+'\""));

assert(js.includes('data-fti="add-group"'));
assert(js.includes("if(act==='add-group')addGroup(sid)"));
assert(css.includes('.fti-main-order-actions button[data-fti="add-group"]'));

assert(js.includes('data-fti-photo'));
assert(js.includes('+ Add photo evidence'));
assert(js.includes('function compressFtiPhoto(file)'));
assert(js.includes('a.photos||[]'));
assert(js.includes('class="fti-report-evidence"'));
assert(js.includes('data-fti-remove-photo'));
assert(css.includes('#ftiPdfDocument .fti-report-evidence'));
assert(css.includes('#ftiSectionsHost .fti-photo-add'));

assert(js.includes('data-fti-photo data-item='));
assert(js.includes('a.photos||[]'));
assert(js.includes('class="fti-report-remarks-text"'));
assert(js.includes('<div class="fti-report-evidence">'));
assert(js.includes('<div class="fti-remarks-field">'));
assert(css.includes('#ftiSectionsHost .fti-remarks-field'));

assert(js.includes('data-fti-basic='));
assert(js.includes('Flight Trial Basic Information'));
assert(js.includes('basicInfo[key]||\'\''));
assert(js.includes('localStorage.setItem(BASIC_KEY,JSON.stringify(basicInfo))'));
assert(js.includes("section.id==='fti-flight-trial-basic-information'"));
assert(js.includes('class="fti-report-section fti-report-basic-section"'));
assert(!js.includes('class="fti-report-basic-info"'));

assert(js.includes("['UAV Name','uavName']"));
assert(js.includes("['Trial Date','trialDate']"));
assert(js.includes("['trialRunNumber','Trial Run Number','number']"));
assert(js.includes("['trialRunTime','Trial Run Time','time']"));
assert(js.includes("['Trial Run Number','trialRunNumber']"));
assert(js.includes("['Trial Run Time','trialRunTime']"));
assert(css.includes('#ftiSectionsHost .fti-basic-info-grid'));
assert(css.includes('#ftiPdfDocument .fti-report-basic-grid'));

assert(js.includes("isObservation=['fti-ongoing-flight-check','fti-post-flight-check'].includes(section.id)"));
assert(js.includes("isObservation?'':'<button type=\"button\" data-fti=\"add-group\""));
assert(js.includes('data-fti-add-observation='));
assert(js.includes('data-fti-observation-remarks='));
assert(js.includes('data-fti-observation-photo='));
assert(js.includes('data-fti-remove-observation-photo='));
assert(js.includes("localStorage.setItem(OBS_KEY,JSON.stringify(observations))"));
assert(js.includes('fti-report-observation-section'));
assert(js.includes('fti-report-observation-remarks'));
assert(css.includes('#ftiSectionsHost .fti-observation-card'));
assert(css.includes('#ftiPdfDocument .fti-report-observation'));

assert(js.includes('class="fti-main-section fti-signature-section"'));
assert(!js.includes('data-fti-signature="name"'));
assert(!js.includes('data-fti-signature="designation"'));
assert(!js.includes('data-fti-signature="date"'));
assert(js.includes('data-fti-signature-pad'));
assert(js.includes('data-fti-clear-signature'));
assert(js.includes("localStorage.setItem(SIGNATURE_KEY,JSON.stringify(signatureInfo))"));
assert(js.includes('fti-report-signature-section'));
assert(js.includes('fti-report-signature-grid'));
assert(js.includes('signatureInfo.image'));
assert(css.includes('#ftiSectionsHost .fti-signature-canvas'));
assert(css.includes('#ftiPdfDocument .fti-report-signature-grid'));

assert(data.sections.find(s=>s.id==='fti-ongoing-flight-check').title==='Ongoing Flight Check');
assert(data.sections.find(s=>s.id==='fti-post-flight-check').title==='Post Flight Check');

assert(js.includes('data-fti-signature-pad'));
assert(js.includes('data-fti-clear-signature'));
assert(js.includes('function initSignaturePad()'));
assert(js.includes("canvas.toDataURL('image/png')"));
assert(js.includes("canvas.setPointerCapture(e.pointerId)"));
assert(!js.includes('data-fti-signature-photo'));
assert(css.includes('#ftiSectionsHost .fti-signature-canvas'));
assert(css.includes('touch-action:none'));

assert(js.includes('details class="fti-main-section"'));
assert(js.includes('data-fti-main-section='));
assert(js.includes('openSections.has(section.id)'));
assert(js.includes('fti-main-toggle'));
assert(js.includes("host.querySelectorAll('details.fti-main-section[open]')"));
assert(css.includes('#ftiSectionsHost details.fti-main-section'));
assert(css.includes('details.fti-main-section[open]>.fti-main-heading .fti-main-toggle'));

assert(!js.includes('data-fti-signature="name"'));
assert(!js.includes('data-fti-signature="designation"'));
assert(!js.includes('data-fti-signature="date"'));
assert(js.includes("signatureInfo.image?'1/1 recorded':'0/1 recorded'"));

assert(!js.includes('fti-report-meta'));
assert(!js.includes('fti-report-summary'));
assert(!js.includes('Live inspection record'));
assert(!js.includes('Generated from the published checklist structure'));

assert(css.includes('.fti-report-section>h3'));
assert(css.includes('background:#173f63'));
assert(css.includes('.fti-report-section>.fti-report-subsection>h4'));
assert(css.includes('background:#dceaf7'));
assert(css.includes('.fti-report-table th'));
assert(css.includes('background:#e9edf1'));

assert(!js.includes("signatureInfo.name||'—'"));
assert(!js.includes("signatureInfo.designation||'—'"));
assert(!js.includes("signatureInfo.date||'—'"));
assert(js.includes('Checker / Reviewer Signature'));
assert(js.includes('alt="Captured checker or reviewer signature"'));
assert(js.includes('Not signed'));
assert(css.includes('max-height:112px'));
assert(css.includes('object-fit:contain'));

assert(js.includes('class="fti-report-cover-top"'));
assert(js.includes('class="fti-report-logo"'));
assert(js.includes('src="assets/ideaforge-logo.png"'));
assert(js.includes('alt="ideaForge logo"'));
assert(css.includes('#ftiPdfDocument .fti-report-logo'));
assert(css.includes('justify-content:space-between'));

assert(js.includes('details class="fti-main-section fti-signature-section"'));
assert(js.includes('summary class="fti-main-heading"'));
assert(js.includes('class="fti-main-toggle" aria-hidden="true"></span></summary>'));

assert(js.includes("signatureWasOpen=host.querySelector('details.fti-signature-section')?.open??true"));
assert(js.includes("signatureWasOpen?' open':''"));

assert(html.includes('Flight Trial Inspection &amp; Observation Record'));
assert(html.includes('01C · FLIGHT TRIAL INSPECTION &amp; OBSERVATION RECORD'));
assert(html.includes('<h2 id="flightTrialInputHeading">Flight Trial Inspection &amp; Observation Record</h2>'));
assert(html.includes('FLIGHT TRIAL INSPECTION &amp; OBSERVATION RECORD'));
assert(html.includes('Flight Trial Inspection and Observation Record sections'));
assert(js.includes("data.title||'Flight Trial Inspection & Observation Record'"));
assert(data.title==='Flight Trial Inspection & Observation Record');
assert.equal(data.revision,6);
assert.equal(data.sections[2].title,'Ongoing Flight Check');
assert.equal(data.sections[3].title,'Post Flight Check');
assert(!html.includes('<strong>Flight Trial Input</strong>'));

assert.match(css,/@page\s*\{\s*size:A4 portrait;\s*margin:12mm\s*\}/);
assert.match(css,/\.fti-report-document\{box-sizing:border-box;width:794px;min-width:794px;min-height:1123px/);
assert.match(css,/\.fti-live-pdf-stage\{width:794px;min-width:794px;min-height:1123px/);
assert(!/\.fti-report-document\{[^}]*width:min\(100%,794px\)/.test(css));
assert.match(css,/\/\* A4 portrait preview sheet:[\s\S]*?@media print\{\s*@page\s*\{\s*size:A4 portrait;/);

assert(html.includes('id="ftiRefreshRecordBtn"'));
assert(html.includes('Refresh the Record'));
assert(js.includes('function refreshFtiRecord()'));
assert(js.includes("[ANS_KEY,BASIC_KEY,OBS_KEY,SIGNATURE_KEY].forEach(key=>localStorage.removeItem(key))"));
assert(js.includes('The published checklist structure and other tabs will not be changed.'));
assert(js.includes("$('ftiRefreshRecordBtn').addEventListener('click',refreshFtiRecord)"));

assert(js.includes('function bindFtiPdfTouchZoom()'));
assert(js.includes("ftiPdfStage.style.zoom=String(ftiZoom)"));
assert(js.includes("ftiPdfViewport.addEventListener('pointerdown'"));
assert(js.includes("ftiPdfViewport.addEventListener('pointermove'"));
assert(js.includes("gesture={type:'pinch'"));
assert(js.includes('gesture.focalX*ftiZoom'));
assert(js.includes("ftiPdfViewport.addEventListener('pointercancel',finish)"));
assert(css.includes('#ftiPdfViewport{touch-action:none'));
assert(css.includes('transform:none!important'));
assert(!js.includes("stage.style.transform='scale('+ftiZoom+')'"));


assert(html.includes('id="ftiGithubPublishStatus"'));
assert(html.includes('https://github.com/Chayan-Idea/YETI-Flight-Trial/upload/main/data'));
assert(js.includes("window.open(githubUrl,'_blank','noopener')"));
assert(js.includes('setInterval(pollGithubPublication,5000)'));
assert(js.includes("localStorage.setItem('yeti-flight-trial-input-pending-revision'"));
assert(js.includes("latest.publication?.status==='published'"));
assert(js.includes("setPublishStatus('success','Published successfully'"));
assert(js.includes('updatePublishedMeta(published)'));
assert(css.includes('.fti-github-publish-status.is-success'));
console.log('01C GitHub upload handoff, five-second publication polling and green revision status checks passed.');

assert(js.includes("a.download='flight-trial-input.json'"));
assert(js.includes("https://github.com/Chayan-Idea/YETI-Flight-Trial/upload/main/data"));
assert(js.includes('GitHub Upload files tab'));
assert(!js.includes('/edit/main/data/flight-trial-input.json'));
assert(!html.includes('Upload files page in the <code>data/</code> folder'));
assert(!html.includes('Export the JSON, then upload'));
assert(html.includes('/upload/main/data'));
console.log('01C exact-name JSON download and GitHub Upload files handoff checks passed.');


/* Execute the real PDF renderer with isolated fixture inputs to verify all five report sections. */
const pdfDoc={innerHTML:''};
const pdfActive=()=>data;
const pdfPreflight=data.sections.find(section=>section.id==='fti-preflight-checks');
const pdfActiveCheckpoints=pdfPreflight.checkpoints.filter(item=>item.enabled!==false&&!item.archived);
const pdfActiveGroups=[...new Set(pdfActiveCheckpoints.map(item=>item.groupTitle).filter(Boolean))];
assert.equal(pdfActiveCheckpoints.length,66,'PDF should include all 66 active pre-flight checkpoints.');
assert.equal(pdfActiveGroups.length,16,'PDF should include all 16 active pre-flight group headings.');
const pdfFirstCheckpoint=pdfActiveCheckpoints[0];
const pdfAnswers={[pdfFirstCheckpoint.id]:{status:'Pass',remarks:'PDF mapping verification remark',photos:[{dataUrl:'data:image/png;base64,TEST'}]},'p001-r0001':{status:'Fail',remarks:'Archived checkpoint must not appear'}};
const pdfBasicInfo={uavName:'YETI Test UAV',uavId:'YETI-01',trialPhase:'Phase A',trialStage:'Stage B',trialPlace:'Bengaluru Test Site',trialDate:'2026-12-31',trialRunNumber:'4',trialRunTime:'01:35'};
const pdfObservations={
  'fti-ongoing-flight-check':[{id:'ongoing-1',remarks:'Ongoing observation mapped correctly',photos:[{dataUrl:'data:image/png;base64,ONGOING'}]}],
  'fti-post-flight-check':[{id:'post-1',remarks:'Post-flight observation mapped correctly',photos:[{dataUrl:'data:image/png;base64,POST'}]}]
};
const pdfSignature={image:'data:image/png;base64,SIGNATURE'};
const pdfEsc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const rendererStart=js.indexOf('function renderLivePdf(){');
const rendererEnd=js.indexOf('let ftiZoom=',rendererStart);
assert(rendererStart>=0&&rendererEnd>rendererStart,'Live PDF renderer function must be available for runtime mapping verification.');
const rendererSource=js.slice(rendererStart,rendererEnd);
vm.runInNewContext(rendererSource+';renderLivePdf();',{
  $:id=>id==='ftiPdfDocument'?pdfDoc:null,
  active:pdfActive,
  published:data,
  answers:pdfAnswers,
  basicInfo:pdfBasicInfo,
  observations:pdfObservations,
  signatureInfo:pdfSignature,
  esc:pdfEsc
});
const pdfHtml=pdfDoc.innerHTML;
assert.equal((pdfHtml.match(/class="fti-report-section/g)||[]).length,5,'PDF must render four configured sections plus Signature.');
const pdfSectionHeadings=['Flight Trial Basic Information','Pre Flight Checks','Ongoing Flight Check','Post Flight Check','Signature'];
let pdfPreviousHeading=-1;
for(const heading of pdfSectionHeadings){const position=pdfHtml.indexOf('<h3>'+pdfEsc(heading)+'</h3>');assert(position>pdfPreviousHeading,'PDF section missing or out of order: '+heading);pdfPreviousHeading=position;}
assert.equal((pdfHtml.match(/<tr><td>/g)||[]).length,66,'PDF must render every active pre-flight checkpoint exactly once.');
for(const group of pdfActiveGroups)assert(pdfHtml.includes('<h4>'+pdfEsc(group)+'</h4>'),'PDF is missing active pre-flight group: '+group);
assert(pdfHtml.includes('YETI Test UAV')&&pdfHtml.includes('YETI-01')&&pdfHtml.includes('Phase A')&&pdfHtml.includes('Stage B')&&pdfHtml.includes('Bengaluru Test Site')&&pdfHtml.includes('2026-12-31')&&pdfHtml.includes('Trial Run Number')&&pdfHtml.includes('4')&&pdfHtml.includes('Trial Run Time')&&pdfHtml.includes('01:35'),'All eight basic-information fields, including trial run details, must map into the PDF.');
assert(pdfHtml.includes('PDF mapping verification remark')&&pdfHtml.includes('data:image/png;base64,TEST'),'Pre-flight status, remarks and photo evidence must map into the PDF.');
assert(pdfHtml.includes('Ongoing observation mapped correctly')&&pdfHtml.includes('data:image/png;base64,ONGOING'),'Ongoing-flight remarks and photo evidence must map into the PDF.');
assert(pdfHtml.includes('Post-flight observation mapped correctly')&&pdfHtml.includes('data:image/png;base64,POST'),'Post-flight remarks and photo evidence must map into the PDF.');
assert(pdfHtml.includes('data:image/png;base64,SIGNATURE'),'Checker / Reviewer signature must map into the PDF.');
assert(!pdfHtml.includes('Archived checkpoint must not appear')&&!pdfHtml.includes('UAV Total weight'),'Archived checkpoints must not leak into the PDF.');
assert(pdfHtml.includes('<h1>'+pdfEsc(data.title)+'</h1>'),'PDF cover title must match the published 01C title.');
console.log('01C live PDF renderer runtime check passed: all five sections, eight basic fields, 16 active groups, 66 active checkpoints, observations, evidence and signature are mapped.');
