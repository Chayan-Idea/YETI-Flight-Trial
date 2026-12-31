const fs=require('fs'),assert=require('assert');
const css=fs.readFileSync('css/app.css','utf8'),html=fs.readFileSync('index.html','utf8'),js=fs.readFileSync('js/flight-trial-input.js','utf8'),data=JSON.parse(fs.readFileSync('data/flight-trial-input.json','utf8'));
assert.equal(data.sections.length,4);
assert.deepEqual(data.sections.map(s=>s.title),['Flight Trial Basic Information','Pre Flight Checks','Ongoing Flight Check','Post Flight Check']);
assert(data.sections.every(s=>(s.subsections||[]).length===0));
assert.equal(data.sections[1].checkpoints.length,63);
assert.equal(data.sections[1].checkpoints.filter(c=>c.enabled!==false&&!c.archived).length,63);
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
console.log('01D unique four-section JSON layout and shared edit/read PDF renderer checks passed.');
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
assert.equal(preFlightGroups.length,16);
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

const ftiRender=js.slice(js.indexOf('function render(){'),js.indexOf('function renderLivePdf()'));
const mainHeader=ftiRender.slice(ftiRender.indexOf("return '<section class=\"fti-main-section\">"),ftiRender.indexOf("+'</header><div class=\"fti-checkpoint-list\">"));
assert(!mainHeader.includes('data-fti=\"edit-section\"'));
assert(mainHeader.includes('data-fti=\"add-group\"'));
assert(!mainHeader.includes('data-fti=\"add-checkpoint\"'));
assert(!mainHeader.includes('data-fti=\"archive-section\"'));
assert(ftiRender.includes('data-fti=\"edit-group\"'));
assert(ftiRender.includes('data-fti=\"add-group-checkpoint\"'));
assert(ftiRender.includes('data-fti=\"edit-checkpoint\"'));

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
assert(js.includes("return '<section class=\\"fti-report-section fti-report-basic-section\\"><h3>'+esc(section.title||section.name||'Flight Trial Basic Information')"));

assert(js.includes("['UAV Name','uavName']"));
assert(js.includes("['Trial Date','trialDate']"));
assert(css.includes('#ftiSectionsHost .fti-basic-info-grid'));
assert(css.includes('#ftiPdfDocument .fti-report-basic-grid'));
