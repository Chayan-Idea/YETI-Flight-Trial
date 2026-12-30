let LOADING_BASE=window.YETI_LOADING_UNLOADING_SECTIONS||[
{title:"1. Pre-Loading Inspection",items:[
{id:"1.1",title:"Inspect ground handling equipment (GHE) for structural integrity and wheel functionality",expected:"GHE structure intact; wheels and locking mechanisms functional"},
{id:"1.2",title:"Ensure aircraft is properly secured on ground handling jack",expected:"Aircraft seated securely on jack; no movement observed"},
{id:"1.3",title:"Ensure batteries are secured and covered with foam",expected:"Batteries properly seated and restrained; no loose movement"},
{id:"1.4",title:"Verify tool trolley ID",expected:"Trolley ID matches transport manifest"},
{id:"1.5",title:"Inspect tool trolley external condition",expected:"No structural damage or loose components"},
{id:"1.6",title:"Ensure tool trolley drawers are closed and wheel brakes engaged",expected:"Drawers locked; wheel brakes engaged"}
]},
{title:"2. Loading Into Truck",items:[
{id:"2.1",title:"Assemble GHE with aircraft and lift aircraft approximately 10 mm off the ground",expected:"Aircraft lifted evenly and stable on GHE"},
{id:"2.2",title:"Ensure aircraft is loaded smoothly from empennage side without causing damage",expected:"Aircraft moved into truck smoothly with no structural contact or damage"},
{id:"2.3",title:"Ensure propellers are covered and LH/RH wings are secured and placed in truck",expected:"Propellers covered; wings properly strapped and secured"},
{id:"2.4",title:"Ensure batteries placed inside the truck and movement is locked",expected:"Battery trolley positioned correctly; wheel brakes engaged"},
{id:"2.5",title:"Ensure battery connectors are protected with caps or felt covers",expected:"All exposed battery connectors covered and protected"},
{id:"2.6",title:"Ensure tool trolleys are loaded safely and drawers remain locked",expected:"Tool trolleys stable; drawers secured and wheel brakes engaged"}
]},
{title:"3. In-Transit Security Confirmation",items:[
{id:"3.1",title:"Ensure load distribution inside vehicle is balanced",expected:"Aircraft, battery trolley, and tool trolleys evenly distributed"},
{id:"3.2",title:"Verify electrical isolation for aircraft and batteries",expected:"Aircraft power OFF; battery connectors isolated"},
{id:"3.3",title:"Confirm Transport door is locked",expected:"Truck door securely closed and locked"},
{id:"3.4",title:"Ensure driver is briefed regarding sensitive cargo",expected:"Driver acknowledges cargo handling instructions"}
]},
{title:"4. Unloading at Test Ground",items:[
{id:"4.1",title:"Ensure safe crane-assisted aircraft unloading and clear surrounding area.",expected:"Ramp stable; no obstruction around unloading path"},
{id:"4.2",title:"Connect tow bar to GHE and pull aircraft out using required personnel",expected:"Aircraft moved out smoothly with controlled handling"},
{id:"4.3",title:"Position aircraft at designated area and lock GHE wheels",expected:"Aircraft stable; GHE wheel locks engaged"},
{id:"4.4",title:"Remove battery from vehicle and engage wheel brakes",expected:"Battery trolley unloaded safely and brakes engaged"},
{id:"4.5",title:"Remove tool trolleys, verify trolley IDs, and ensure wheel brakes are engaged",expected:"Tool trolleys unloaded safely; IDs verified; brakes engaged"}
]}
];
let sections=structuredClone(window.YETI_PDF_TEMPLATE_MANAGER?.getActiveTemplate()?.template?.checklistSections||window.YETI_DAILY_AIRWORTHINESS_TEMPLATE||[]),sourceKey='IF_YETI_TD0_FTR_CKT_005',answers={},trialInfo={};
const $=x=>document.getElementById(x),answerKey=()=> 'yeti-answers:'+sourceKey;
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function isItemRecorded(item){const a=answers[item.id]||{};return Boolean(String(a.status??'').trim()||String(a.remarks??'').trim()||Object.values(a.values||{}).some(value=>String(value??'').trim()))}
function stats(){let a=sections.flatMap(s=>s.items),d=a.filter(isItemRecorded),p=a.filter(i=>answers[i.id]?.status==='Pass'),f=a.filter(i=>answers[i.id]?.status==='Fail');$('total').textContent=a.length;$('done').textContent=d.length;$('pass').textContent=p.length;$('fail').textContent=f.length;$('bar').style.width=(a.length?100*d.length/a.length:0)+'%'}
let expandedDailySections=new Set();$('list').addEventListener('toggle',e=>{let d=e.target;if(!d.matches?.('details.section'))return;if(d.open)expandedDailySections.add(d.dataset.section);else expandedDailySections.delete(d.dataset.section)},true);function render(){let q=$('search').value.toLowerCase();$('list').innerHTML=sections.map(s=>{let items=s.items.filter(i=>(i.id+' '+i.title+' '+i.criteria.join(' ')).toLowerCase().includes(q));if(!items.length)return '';let n=s.items.filter(isItemRecorded).length;let content=items.map(i=>{let a=answers[i.id]||{},valueFields=(i.valueFields||[]).map(v=>'<label>'+esc(v.label)+'<input data-id="'+esc(i.id)+'" data-k="value" data-field="'+esc(v.key)+'" type="'+esc(v.type||'text')+'" '+(v.type==='number'?'inputmode="decimal" step="any" ':'')+'value="'+esc(a.values?.[v.key]||'')+'" placeholder="'+esc(v.placeholder||'Enter value')+'"></label>').join('');let controls=i.id==='9.0'?'<div class="other-details-fields"><label class="muted">Overall Remarks<textarea data-id="9.0" data-k="remarks" placeholder="Enter overall trial remarks" rows="3">'+esc(a.remarks||'')+'</textarea></label></div>':(i.valueFields?'<div class="fields value-fields">'+valueFields+'</div>':'')+(s.title.startsWith('1. UAV Specification')||i.id==='3.1'?'':'<div class="fields"><select data-id="'+esc(i.id)+'" data-k="status"><option value="">Select result…</option>'+['Pass','Fail','Not Available'].map(v=>'<option '+(a.status===v?'selected':'')+'>'+v+'</option>').join('')+'</select><input data-id="'+esc(i.id)+'" data-k="remarks" value="'+esc(a.remarks||'')+'" placeholder="Inspection remarks / observations"></div>');const adminTools=window.YETI_DAC_ADMIN?.isEditing()?'<div class="dac-inline-actions"><button type="button" data-dac-action="edit-checkpoint" data-section="'+esc(s.id||s.title)+'" data-item="'+esc(i.id)+'">Edit checkpoint</button><button type="button" data-dac-action="archive-checkpoint" data-section="'+esc(s.id||s.title)+'" data-item="'+esc(i.id)+'">Disable / Archive</button></div>':'';return '<article class="item"><div class="head"><span class="serial">'+esc(i.displayId||i.id)+'</span><div class="title">'+esc(i.title)+'</div></div>'+(i.criteria.length?'<div class="criteria">'+i.criteria.map(esc).join('<br>')+'</div>':'')+controls+adminTools+'</article>'}).join('');const sectionTools=window.YETI_DAC_ADMIN?.isEditing()?'<div class="dac-inline-actions dac-section-actions"><button type="button" data-dac-action="edit-section" data-section="'+esc(s.id||s.title)+'">Edit section</button><button type="button" data-dac-action="add-checkpoint" data-section="'+esc(s.id||s.title)+'">+ Add checkpoint</button></div>':'';return '<details class="section" data-section="'+esc(s.title)+'" '+(expandedDailySections.has(s.title)||q?'open':'')+'><summary>'+esc(s.title)+' <span class="count">'+n+'/'+s.items.length+' recorded</span></summary>'+sectionTools+content+'</details>'}).join('')||'<p class="muted">No checklist items match.</p>';stats();initSignaturePad()}
function refreshDailyChecklistCounters(){stats();for(const sec of sections){const detail=[...document.querySelectorAll('#list details.section')].find(d=>d.dataset.section===sec.title);if(!detail)continue;const count=detail.querySelector('summary .count');if(count){const recorded=sec.items.filter(isItemRecorded).length;count.textContent=recorded+'/'+sec.items.length+' recorded'}}}document.addEventListener('yeti:dac-draft-changed',e=>{if(!window.YETI_DAC_ADMIN?.isEditing())return;sections=e.detail.sections;render();scheduleLivePdfPreview(true)});document.addEventListener('yeti:dac-edit-mode',()=>render());$('list').addEventListener('click',e=>{const button=e.target.closest('[data-dac-action]');if(!button||!window.YETI_DAC_ADMIN)return;const action=button.dataset.dacAction,section=sections.find(x=>(x.id||x.title)===button.dataset.section);if(action==='edit-section')window.YETI_DAC_ADMIN.editSection(section);if(action==='add-checkpoint')window.YETI_DAC_ADMIN.addCheckpoint(section);if(action==='edit-checkpoint')window.YETI_DAC_ADMIN.editCheckpoint(section,section?.items.find(x=>x.id===button.dataset.item));if(action==='archive-checkpoint')window.YETI_DAC_ADMIN.archiveCheckpoint(section,section?.items.find(x=>x.id===button.dataset.item));});$('list').addEventListener('change',e=>{let t=e.target;if(!t.dataset.id)return;answers[t.dataset.id]??={};if(t.dataset.k==='value'){answers[t.dataset.id].values??={};answers[t.dataset.id].values[t.dataset.field]=t.value}else answers[t.dataset.id][t.dataset.k]=t.value;saveChecklistState();scheduleLivePdfPreview(t.dataset.k==='status');refreshDailyChecklistCounters()});$('list').addEventListener('input',e=>{let t=e.target;if(!t.dataset.id||!['remarks','value'].includes(t.dataset.k))return;answers[t.dataset.id]??={};if(t.dataset.k==='value'){answers[t.dataset.id].values??={};answers[t.dataset.id].values[t.dataset.field]=t.value}else answers[t.dataset.id].remarks=t.value;saveChecklistState();refreshDailyChecklistCounters();scheduleLivePdfPreview(false)});$('search').oninput=render;$('expand').onclick=()=>{document.querySelectorAll('#list details.section').forEach(x=>{expandedDailySections.add(x.dataset.section);x.open=true})};$('collapse').onclick=()=>{expandedDailySections.clear();document.querySelectorAll('#list details.section').forEach(x=>x.open=false)};
function initSignaturePad(){let canvas=$('signaturePad');if(!canvas||canvas.dataset.ready==='1')return;canvas.dataset.ready='1';canvas.style.touchAction='none';let ctx=canvas.getContext('2d'),drawing=false;ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#10243b';let saved=answers['9.0']?.signature;if(saved){let img=new Image();img.onload=()=>ctx.drawImage(img,0,0,canvas.width,canvas.height);img.src=saved}function point(e){let r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}}canvas.onpointerdown=e=>{drawing=true;canvas.setPointerCapture(e.pointerId);let p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);e.preventDefault()};canvas.onpointermove=e=>{if(!drawing)return;let p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();e.preventDefault()};function finish(){if(!drawing)return;drawing=false;answers['9.0']??={};answers['9.0'].signature=canvas.toDataURL('image/png');saveChecklistState();scheduleLivePdfPreview(true)}canvas.onpointerup=finish;canvas.onpointercancel=finish;let clear=$('clearSignature');if(clear)clear.onclick=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);answers['9.0']??={};delete answers['9.0'].signature;saveChecklistState();scheduleLivePdfPreview(true)}}
function normalizeRows(rows){let out=[],cur=null,last=null;rows.forEach((r,i)=>{let b=String(r[1]??'').trim(),c=String(r[2]??'').trim(),d=String(r[3]??'').trim();if(/^\d+\.\s+\S/.test(b)&&!c&&!d){cur={title:b,items:[]};out.push(cur);last=null;return}if(!cur)return;if(!b&&!c&&d&&last){last.criteria.push(d);return}if(!b&&!c&&!d)return;if(/^\d+(?:\.\d+)+$/.test(b)||(b&&(c||d))){last={id:b||'row-'+(i+1),title:c||d||'Checklist item',criteria:c&&d?[d]:[]};cur.items.push(last)}});return out.filter(s=>s.items.length)}
function fromGviz(payload){if(payload.status==='error')throw Error(payload.errors?.[0]?.detailed_message||'Google Sheets returned an error.');let rows=(payload.table?.rows||[]).map(r=>(r.c||[]).map(c=>c?.f??c?.v??''));return normalizeRows(rows)}
let evidencePhotos=[],postFlightObservations=[],dailyPhotoResetPromise=null;const PHOTO_DB='yeti-photo-evidence',PHOTO_STORE='photos';function openPhotoDB(){return new Promise((resolve,reject)=>{let req=indexedDB.open(PHOTO_DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(PHOTO_STORE))req.result.createObjectStore(PHOTO_STORE,{keyPath:'id',autoIncrement:true})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}async function photoDB(action,value){let db=await openPhotoDB();return new Promise((resolve,reject)=>{let tx=db.transaction(PHOTO_STORE,action==='getAll'?'readonly':'readwrite'),store=tx.objectStore(PHOTO_STORE),req=action==='getAll'?store.getAll():action==='add'?store.add(value):action==='put'?store.put(value):store.delete(value);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close()})}function photoData(file){return new Promise((resolve,reject)=>{let fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(file)})}async function resetDailyPhotoEvidenceOnLoad(){if(!dailyPhotoResetPromise)dailyPhotoResetPromise=(async()=>{try{const saved=await photoDB('getAll');for(const photo of saved){if((photo.category||'daily')==='daily')await photoDB('delete',photo.id)}}catch(e){console.warn('Daily photo reset could not complete.',e)}})();await dailyPhotoResetPromise}async function renderPostFlightObservations(){const host=$('postFlightObservations');if(!host)return;host.innerHTML=postFlightObservations.map((item,index)=>{const photos=evidencePhotos.filter(p=>p.category==='post-flight'&&p.observationId===item.id);return '<article class="item post-flight-observation"><div class="head"><span class="serial">Observation '+String(index+1).padStart(2,'0')+'</span><button type="button" class="btn alt" data-remove-observation="'+esc(item.id)+'">Remove observation</button></div><label class="muted">Observation / Remark<textarea rows="3" data-observation-text="'+esc(item.id)+'" placeholder="Describe the post-flight observation...">'+esc(item.text||'')+'</textarea></label><div class="row"><label class="btn" for="pfo-camera-'+esc(item.id)+'">Take photos</label><input id="pfo-camera-'+esc(item.id)+'" data-observation-files="'+esc(item.id)+'" type="file" accept="image/*" capture="environment" multiple hidden><label class="btn alt" for="pfo-gallery-'+esc(item.id)+'">Choose from gallery</label><input id="pfo-gallery-'+esc(item.id)+'" data-observation-files="'+esc(item.id)+'" type="file" accept="image/*" multiple hidden></div><div class="muted">'+photos.length+' photo(s) attached</div><div class="post-flight-photo-grid">'+photos.map(p=>'<div class="photo-thumb"><img src="'+p.data+'" alt="'+esc(p.name)+'"><div class="muted">'+esc(p.name)+'</div><button type="button" class="btn alt" data-remove-observation-photo="'+p.id+'">Remove photo</button></div>').join('')+'</div></article>'}).join('');$('postFlightObservationStatus').textContent=postFlightObservations.length+' observation(s) recorded.'}
function addPostFlightObservation(){const id='pfo-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);postFlightObservations.push({id,text:''});saveChecklistState();renderPostFlightObservations();scheduleLivePdfPreview(true)}
$('addPostFlightObservation').addEventListener('click',addPostFlightObservation);
$('postFlightObservations').addEventListener('input',e=>{const item=postFlightObservations.find(x=>x.id===e.target.dataset.observationText);if(!item)return;item.text=e.target.value;saveChecklistState();scheduleLivePdfPreview(false)});
$('postFlightObservations').addEventListener('change',async e=>{const id=e.target.dataset.observationFiles;if(!id)return;try{for(const file of Array.from(e.target.files||[])){if(!file.type.startsWith('image/'))continue;let data=await photoData(file);try{const img=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/jpeg',.82);img.close?.()}catch(_){}await photoDB('add',{name:file.name,data,category:'post-flight',observationId:id,addedAt:new Date().toISOString()})}e.target.value='';evidencePhotos=await photoDB('getAll');renderPostFlightObservations();scheduleLivePdfPreview(true)}catch(error){$('postFlightObservationStatus').textContent='Unable to save observation photos. Check browser storage.'}});
$('postFlightObservations').addEventListener('click',async e=>{const id=e.target.dataset.removeObservation;if(id){postFlightObservations=postFlightObservations.filter(x=>x.id!==id);for(const p of evidencePhotos.filter(x=>x.category==='post-flight'&&x.observationId===id))await photoDB('delete',p.id);evidencePhotos=await photoDB('getAll');saveChecklistState();renderPostFlightObservations();scheduleLivePdfPreview(true);return}const photoId=Number(e.target.dataset.removeObservationPhoto);if(photoId){await photoDB('delete',photoId);evidencePhotos=await photoDB('getAll');renderPostFlightObservations();scheduleLivePdfPreview(true)}});
async function renderPhotoThumbs(){await resetDailyPhotoEvidenceOnLoad();try{evidencePhotos=await photoDB('getAll')}catch(e){$('photoStatus').textContent='Photo storage is unavailable in this browser.';return}let dailyPhotos=evidencePhotos.filter(p=>(p.category||'daily')==='daily');$('photoStatus').textContent=dailyPhotos.length+' photo(s) added. Photos will appear in the Photo Evidence section of the PDF.';$('photoThumbs').innerHTML=dailyPhotos.map(p=>'<div class="photo-thumb"><img src="'+p.data+'" alt="'+esc(p.name)+'"><label class="photo-remarks-label">Remarks<textarea rows="2" data-photo-remark="'+p.id+'" placeholder="Enter remarks for this photo">'+esc(p.remarks||'')+'</textarea></label><div class="muted">'+esc(p.name)+'</div><button class="btn alt" data-remove-photo="'+p.id+'">Remove</button></div>').join('');if($('loadingPhotoThumbs')){let loadingPhotos=evidencePhotos.filter(p=>p.category==='loading');$('loadingPhotoStatus').textContent=loadingPhotos.length+' photo(s) added.';$('loadingPhotoThumbs').innerHTML=loadingPhotos.map(p=>'<div class="photo-thumb"><img src="'+p.data+'" alt="'+esc(p.name)+'"><label class="photo-remarks-label">Remarks<textarea rows="2" data-photo-remark="'+p.id+'" placeholder="Enter remarks for this photo">'+esc(p.remarks||'')+'</textarea></label><div class="muted">'+esc(p.name)+'</div><button class="btn alt" data-remove-photo="'+p.id+'">Remove</button></div>').join('')}}async function addPhotoFiles(files,category='daily'){for(let file of Array.from(files||[])){if(!file.type.startsWith('image/'))continue;let data=await photoData(file);try{let img=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/jpeg',.82);img.close?.()}catch(e){}await photoDB('add',{name:file.name,data,category,addedAt:new Date().toISOString()})}await renderPhotoThumbs();if(category==='daily')scheduleLivePdfPreview(true);else if(category==='loading')scheduleLoadingPdfPreview(true);$('cameraPhotos').value='';$('galleryPhotos').value='';if($('loadingCameraPhotos'))$('loadingCameraPhotos').value='';if($('loadingGalleryPhotos'))$('loadingGalleryPhotos').value=''}$('cameraPhotos').addEventListener('change',e=>addPhotoFiles(e.target.files).catch(()=>{$('photoStatus').textContent='Unable to save photos. Check available browser storage.'}));$('galleryPhotos').addEventListener('change',e=>addPhotoFiles(e.target.files).catch(()=>{$('photoStatus').textContent='Unable to save photos. Check available browser storage.'}));$('photoThumbs').addEventListener('input',e=>{const id=Number(e.target.dataset.photoRemark);if(!id)return;const photo=evidencePhotos.find(p=>p.id===id);if(!photo)return;photo.remarks=e.target.value;photoDB('put',photo).catch(()=>{$('photoStatus').textContent='Unable to save photo remarks. Please retry.'});scheduleLivePdfPreview(false)});$('photoThumbs').addEventListener('click',async e=>{let id=e.target.dataset.removePhoto;if(!id)return;await photoDB('delete',Number(id));await renderPhotoThumbs();scheduleLivePdfPreview(true)});
$('loadingCameraPhotos').addEventListener('change',e=>addPhotoFiles(e.target.files,'loading').catch(()=>{$('loadingPhotoStatus').textContent='Unable to save photos.'}));$('loadingGalleryPhotos').addEventListener('change',e=>addPhotoFiles(e.target.files,'loading').catch(()=>{$('loadingPhotoStatus').textContent='Unable to save photos.'}));$('loadingPhotoThumbs').addEventListener('input',e=>{const id=Number(e.target.dataset.photoRemark);if(!id)return;const photo=evidencePhotos.find(p=>p.id===id);if(!photo)return;photo.remarks=e.target.value;photoDB('put',photo).then(()=>{scheduleLoadingPdfPreview(false)}).catch(()=>{$('loadingPhotoStatus').textContent='Unable to save photo remarks. Please retry.'})});$('loadingPhotoThumbs').addEventListener('click',async e=>{let id=e.target.dataset.removePhoto;if(!id)return;await photoDB('delete',Number(id));await renderPhotoThumbs();scheduleLoadingPdfPreview(true)});function syncTrialInfoFromInputs(){trialInfo={phase:$('trialPhase')?.value?.trim()||'',stage:$('trialStage')?.value?.trim()||'',place:$('flightPlace')?.value?.trim()||'',date:$('flightDate')?.value||''};return {...trialInfo}}
['trialPhase','trialStage','flightPlace','flightDate'].forEach(id=>{const field=$(id);if(field){field.addEventListener('input',()=>{syncTrialInfoFromInputs();scheduleLivePdfPreview(false)});field.addEventListener('change',()=>{syncTrialInfoFromInputs();scheduleLivePdfPreview(true)})}});
let livePreviewTimer=null,livePreviewRevision=0,previewBuildRevision=0;function scheduleLivePdfPreview(immediate=false){clearTimeout(livePreviewTimer);const revision=++livePreviewRevision;livePreviewTimer=setTimeout(()=>{if(revision===livePreviewRevision)buildPreview(true)},immediate?0:100)}
function showDailyPdfPreviewFailure(error){
 const host=$('previewContent');if(!host)return;
 const code=String(error?.code||'PDF_PREVIEW_FAILED'),message=String(error?.message||error||'Unknown PDF rendering failure');
 const panel=document.createElement('div');panel.className='alert alert-danger';panel.setAttribute('role','alert');
 const heading=document.createElement('strong');heading.textContent='Daily Airworthiness PDF preview unavailable';
 const detail=document.createElement('p');detail.textContent='Diagnostic code: '+code;
 const explanation=document.createElement('p');explanation.textContent=message;
 const retry=document.createElement('button');retry.type='button';retry.className='btn alt';retry.textContent='Retry PDF Preview';retry.addEventListener('click',()=>buildPreview(true),{once:true});
 panel.append(heading,detail,explanation,retry);host.replaceChildren(panel);
}
async function buildPreview(skipPhotoRefresh=false){
 const buildRevision=++previewBuildRevision,previewTrialInfo=syncTrialInfoFromInputs();
 clearTimeout(livePreviewTimer);livePreviewRevision++;
 window.YETI_PDF_OVERLAY_RENDERER?.invalidatePreview?.($('previewContent'),'Updating Daily Airworthiness PDF preview…');
 if(dailyPhotoResetPromise)await dailyPhotoResetPromise;
 if(buildRevision!==previewBuildRevision)return;
 if(!skipPhotoRefresh)await renderPhotoThumbs();
 if(buildRevision!==previewBuildRevision)return;
 try{evidencePhotos=await photoDB('getAll')}catch(e){evidencePhotos=[]}
 if(buildRevision!==previewBuildRevision)return;
 try{
  if(!window.YETI_DAC_REPORT_RENDERER)throw new Error('Independent report renderer is not loaded.');
  window.YETI_DAC_REPORT_RENDERER.render($('previewContent'),{sections,answers,trialInfo:previewTrialInfo,photos:evidencePhotos.filter(p=>(p.category||'daily')==='daily'||p.category==='post-flight'),observations:postFlightObservations});
 }catch(error){console.error('Dynamic Daily Airworthiness report failed.',error);showDailyPdfPreviewFailure(error)}
}
// Shared full-screen PDF viewer controls for Daily Airworthiness and Loading-Unloading.
function bindChecklistPdfViewer({hostId,panelId,controlsId,levelId,expandId,closeId,build}){
 const host=$(hostId),panel=$(panelId),controls=$(controlsId);
 if(!host||!panel||!controls||controls.dataset.ready==='1')return;
 controls.dataset.ready='1';
 const renderer=()=>window.YETI_PDF_OVERLAY_RENDERER,expand=$(expandId),close=$(closeId);
 function setExpanded(on){
  panel.classList.toggle('pdf-preview-expanded',on);
  document.body.classList.toggle('pdf-viewer-open',on);
  if(expand){expand.textContent=on?'Restore':'Expand';expand.setAttribute('aria-label',on?'Restore PDF preview':'Expand PDF preview')}
  if(close)close.hidden=!on;
  if(on){requestAnimationFrame(()=>build(true))}else{renderer()?.setPreviewZoom(host,1)}
 }
 controls.addEventListener('click',e=>{
  const target=e.target.closest('[data-pdf-zoom],[data-pdf-expand]');
  if(!target||!renderer())return;
  if(target.hasAttribute('data-pdf-expand')){setExpanded(!panel.classList.contains('pdf-preview-expanded'));return}
  const action=target.dataset.pdfZoom,current=renderer().getPreviewZoom();
  const zoom=renderer().setPreviewZoom(host,action==='in'?current+.25:action==='out'?current-.25:1);
  const label=$(levelId);if(label)label.textContent=Math.round(zoom*100)+'%';
 });
 close?.addEventListener('click',()=>setExpanded(false));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.classList.contains('pdf-preview-expanded'))setExpanded(false)});
 renderer()?.setPreviewZoom(host,1);
}
bindChecklistPdfViewer({hostId:'previewContent',panelId:'previewPanel',controlsId:'pdfPreviewZoomControls',levelId:'pdfPreviewZoomLevel',expandId:'pdfPreviewExpand',closeId:'pdfPreviewClose',build:buildPreview});
bindChecklistPdfViewer({hostId:'loadingPreviewContent',panelId:'loadingPreviewPanel',controlsId:'loadingPdfPreviewZoomControls',levelId:'loadingPdfPreviewZoomLevel',expandId:'loadingPdfPreviewExpand',closeId:'loadingPdfPreviewClose',build:buildLoadingPreview});
// Preview remains visible and is refreshed automatically; no manual update/close controls.

async function exportChecklistPdf(previewId,title){
 const activePdf=window.YETI_ACTIVE_PDF_TEMPLATE;
 // Daily Airworthiness uses the independent HTML report renderer; browser print produces the PDF from the exact preview DOM.
 const printWindow=window.open('','_blank');
 if(!printWindow){alert('Please allow pop-ups for this site, then select Export as PDF again.');return}
 try{
  const source=$(previewId);
  if(!source)throw new Error('Checklist preview is not available.');
  const content=source.cloneNode(true);
  content.querySelectorAll('button').forEach(el=>el.remove());
  const base=document.createElement('base');base.href=location.href;
  const styles=`
   ${previewId==='previewContent'?'@page{size:A4 portrait;margin:10mm}':'@page{size:A4 landscape;margin:0}'}
   *{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
   html,body{margin:0;padding:0;width:100%;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif}
   body{padding:0;orphans:3;widows:3}
   .print-document,.loading-print-document{display:block;width:100%;max-width:100%;min-width:0;background:#fff;color:#111;font-family:Arial,Helvetica,sans-serif;overflow:visible}
   .dac-pages{display:block;width:100%;margin:0;padding:0}
   .dac-page{width:297mm;height:210mm;min-height:210mm;margin:0;padding:7mm 8mm;box-sizing:border-box;background:#fff;color:#000;overflow:hidden;break-after:page;page-break-after:always}
   .dac-page:last-child{break-after:auto;page-break-after:auto}
   .dac-table{width:100%;border-collapse:separate!important;border-spacing:0!important;table-layout:fixed;border:0.65pt solid #333}
   .dac-table th,.dac-table td{border:0!important;border-right:0.65pt solid #333!important;border-bottom:0.65pt solid #333!important}
   .dac-table tr>*:last-child{border-right:0!important}
   .dac-table tbody tr:last-child>*{border-bottom:0!important}
   .dac-table thead th{border-bottom:0.8pt solid #222!important}
   .dac-table td[rowspan]{border-right:0.65pt solid #333!important}
   .dac-master-head{height:17mm;display:grid;grid-template-columns:60% 40%;border:1px solid #000;box-sizing:border-box}
   .dac-title-cell{position:relative;display:flex;align-items:center;justify-content:center;border-right:1px solid #000;background:#eee}
   .dac-title-cell img{position:absolute;left:5mm;top:50%;transform:translateY(-50%);width:17mm;max-height:15mm;object-fit:contain}
   .dac-title-cell h2{font-size:13pt;margin:0;text-align:center}
   .dac-meta-cell{background:#eee;padding:1mm 2mm;font-size:6.5pt;line-height:1.25}
   .dac-meta-cell>div{min-height:3.5mm}
   .dac-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.2pt}
   .dac-table th,.dac-table td{border:1px solid #000;padding:1.1mm 1.2mm;vertical-align:middle;line-height:1.12;overflow-wrap:anywhere}
   .dac-table thead{display:table-header-group}
   .dac-table thead th{height:9mm;background:#c6d9f1;text-align:center;font-weight:700}
   .dac-table tr{break-inside:avoid;page-break-inside:avoid}
   .print-doc-head,.loading-print-head{break-inside:avoid;page-break-inside:avoid}
   .print-checklist,.loading-print-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.5px;break-inside:auto;page-break-inside:auto}
   .print-checklist th,.print-checklist td,.loading-print-table th,.loading-print-table td{border:1px solid #555;padding:4px;vertical-align:top;overflow-wrap:anywhere;word-break:normal}
   .print-checklist thead,.loading-print-table thead{display:table-header-group}
   .print-checklist tfoot,.loading-print-table tfoot{display:table-footer-group}
   .print-checklist tr,.loading-print-table tr{break-inside:avoid;page-break-inside:avoid}
   .print-section-row,.print-subsection-row,.loading-print-section{break-after:avoid;page-break-after:avoid}
   .print-section-row td,.loading-print-section td{background:#e8e8e8!important;font-weight:700;text-align:center}
   .print-subsection-row td{background:#eaf3fb!important;color:#174f7d!important;font-weight:700}
   .print-photo-section{break-inside:auto;page-break-inside:auto;margin-top:14px}
   .print-photo-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:start}
   .print-photo{display:block;min-width:0;width:100%;margin:0;border:1px solid #777;padding:6px;break-inside:avoid;page-break-inside:avoid}
   .print-photo img{width:100%;height:130px;object-fit:contain;display:block}
   .print-photo small{display:block;font-size:9px;margin-top:4px;overflow-wrap:anywhere}
   .print-signature{max-width:280px;max-height:90px;object-fit:contain;break-inside:avoid;page-break-inside:avoid}
   .print-result-badge,.loading-print-status{font-weight:900}
   .print-result-pass{background:#d9f0df!important;color:#146c36!important}
   .print-result-fail{background:#fde2e2!important;color:#a51f2b!important}
   .print-result-na{background:#343a40!important;color:#fff!important}
   .loading-print-head{display:grid;grid-template-columns:110px 1fr 220px;gap:12px;align-items:center;border:1px solid #9ca9b6;padding:10px}
   .loading-print-head img{width:100px;max-height:60px;object-fit:contain}
   .loading-print-head h2{text-align:center;font-size:20px;margin:0}
   .loading-print-meta{font-size:10px;line-height:1.5}
   .loading-print-footer,.print-footer{font-size:9px;text-align:right;margin-top:8px}
   .preview-panel>div:first-child,.loading-preview-actions{display:none!important}
   img{max-width:100%}
   .yeti-report-document{background:#fff!important;padding:0!important;overflow:visible!important}
   .yeti-report-page{max-width:none!important;padding:0!important;margin:0!important;box-shadow:none!important}
   .yeti-report-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8pt}
   .yeti-report-table th{background:#123b70!important;color:#fff!important}
   .yeti-report-table th,.yeti-report-table td{border:1px solid #9aaabc;padding:4px;vertical-align:top}
   .yeti-report-table .section-row th{background:#dceaf7!important;color:#123b70!important}
   .yeti-report-meta,.yeti-report-summary,.yeti-report-signatures,.yeti-report-observations,.yeti-report-evidence{break-inside:avoid}
   .yeti-report-table tr,.yeti-report-evidence figure{break-inside:avoid;page-break-inside:avoid}
   .yeti-report-table thead{display:table-header-group}
   .yeti-report-evidence .evidence-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  `;
  printWindow.document.open();
  printWindow.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+String(title).replace(/[&<>"]/g,'')+'</title>');
  printWindow.document.write(base.outerHTML+'<style>'+styles+'</style></head><body></body></html>');
  printWindow.document.close();
  printWindow.document.body.appendChild(content);
  const images=[...printWindow.document.images];
  await Promise.all(images.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=resolve;img.onerror=resolve;setTimeout(resolve,5000)})));
  if(printWindow.document.fonts?.ready)await printWindow.document.fonts.ready;
  printWindow.focus();
  setTimeout(()=>{try{printWindow.print()}catch(err){alert('Unable to open the PDF print dialog. Please use your browser Print option.')}},350);
 }catch(err){printWindow.close();console.error('PDF export failed:',err);alert('PDF export could not be prepared. Please refresh the page and try again.')}
}

function promptPdfFileName(documentCode='DAC'){
 const now=new Date(),pad=n=>String(n).padStart(2,'0');
 const suggestedName=now.getFullYear()+'_'+pad(now.getMonth()+1)+'_'+pad(now.getDate())+'_'+documentCode;
 const enteredName=window.prompt('Enter the PDF document name:',suggestedName);
 if(enteredName===null)return null;
 let fileName=enteredName.trim().replace(/[\\\\/:*?"<>|]/g,'_');
 if(!fileName)fileName=suggestedName;
 fileName=fileName.replace(/\.pdf$/i,'');
 return fileName+'.pdf';
}
$('pdfBtn').onclick=async()=>{
 syncTrialInfoFromInputs();
 const fileName=promptPdfFileName('DAC');
 if(!fileName)return;
 await buildPreview();
 exportChecklistPdf('previewContent',fileName);
};

const checklistSidebarLayout=document.querySelector('.submodule-layout'),checklistSidebarToggle=$('checklistSidebarToggle');if(checklistSidebarLayout&&checklistSidebarToggle){checklistSidebarToggle.addEventListener('click',()=>{const expanded=checklistSidebarLayout.classList.toggle('sidebar-expanded');checklistSidebarToggle.setAttribute('aria-expanded',String(expanded));checklistSidebarToggle.setAttribute('aria-label',expanded?'Collapse checklist navigation':'Expand checklist navigation');checklistSidebarToggle.title=expanded?'Collapse checklist navigation':'Expand checklist navigation';checklistSidebarToggle.querySelector('span:last-child').textContent=expanded?'Collapse':'Expand'})};function setChecklistTab(which){const daily=which==='daily',loading=which==='loading',sop=which==='sop';$('dailyChecklistTabPanel').hidden=!daily;$('loadingChecklistSection').hidden=!loading;$('flightTrialPreparationSopPanel').hidden=!sop;const refreshChecklistButton=$('refreshChecklistBtn');if(refreshChecklistButton)refreshChecklistButton.hidden=!(daily||loading);[['flightTrialPreparationSopTab',sop],['dailyTabBtn',daily],['loadingTabBtn',loading]].forEach(([id,active])=>{$(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',String(active))});try{localStorage.setItem('yetiActiveChecklistTabOrder2',which)}catch(e){}} $('flightTrialPreparationSopTab').addEventListener('click',()=>setChecklistTab('sop'));$('dailyTabBtn').addEventListener('click',()=>setChecklistTab('daily'));$('loadingTabBtn').addEventListener('click',()=>setChecklistTab('loading'));let savedChecklistTab='sop';try{savedChecklistTab=localStorage.getItem('yetiActiveChecklistTabOrder2')||'sop'}catch(e){}if(!['daily','loading','sop'].includes(savedChecklistTab))savedChecklistTab='sop';setChecklistTab(savedChecklistTab);
let loadingAnswers={};const CHECKLIST_STATE_KEY='yeti-flight-trial-active-session-v3',LEGACY_CHECKLIST_STATE_KEY='yeti-flight-trial-active-session-v2',LEGACY_DAILY_SOURCE_KEY='IF_YETI_TD0_FTR_CKT_005';function checklistStateKey(){return CHECKLIST_STATE_KEY+':'+sourceKey}function saveChecklistState(){try{localStorage.setItem(checklistStateKey(),JSON.stringify({answers,trialInfo,loadingAnswers,postFlightObservations,loadingMeta:Object.fromEntries(['loadingUavNameId','loadingFrom','unloadingAt','loadingDate','unloadingDate'].map(id=>[id,$(id)?.value||'']))}))}catch(e){}}function restoreChecklistState(){try{let x=JSON.parse(localStorage.getItem(checklistStateKey())||'null');if(!x||typeof x!=='object'){let legacy=null;try{legacy=JSON.parse(localStorage.getItem(LEGACY_CHECKLIST_STATE_KEY+':'+LEGACY_DAILY_SOURCE_KEY)||'null')}catch(e){};/* One-time cleanup: do not rehydrate legacy Daily Airworthiness test/operator entries into a fresh template session. Preserve the independent Loading-Unloading checklist state. */x={answers:{},trialInfo:{},loadingAnswers:legacy?.loadingAnswers&&typeof legacy.loadingAnswers==='object'?legacy.loadingAnswers:{},loadingMeta:legacy?.loadingMeta&&typeof legacy.loadingMeta==='object'?legacy.loadingMeta:{}};localStorage.setItem(checklistStateKey(),JSON.stringify(x))}answers=x.answers&&typeof x.answers==='object'?x.answers:{};trialInfo=x.trialInfo&&typeof x.trialInfo==='object'?x.trialInfo:{};loadingAnswers=x.loadingAnswers&&typeof x.loadingAnswers==='object'?x.loadingAnswers:{};postFlightObservations=Array.isArray(x.postFlightObservations)?x.postFlightObservations:[];Object.entries(x.loadingMeta||{}).forEach(([id,v])=>{if($(id))$(id).value=v})}catch(e){answers={};trialInfo={};loadingAnswers={}}}
const loadingDateEl=$('loadingDate');
let expandedLoadingSections=new Set();$('loadingList').addEventListener('toggle',e=>{let d=e.target;if(!d.matches?.('details.loading-accordion'))return;if(d.open)expandedLoadingSections.add(d.dataset.section);else expandedLoadingSections.delete(d.dataset.section)},true);function renderLoadingChecklist(){let q=$('loadingSearch').value.toLowerCase(),done=0,pass=0,fail=0;let html=LOADING_BASE.map(sec=>{let rows=sec.items.filter(i=>(i.id+' '+(i.displayId||'')+' '+i.title+' '+i.expected).toLowerCase().includes(q));if(!rows.length)return '';let sectionDone=rows.filter(i=>loadingAnswers[i.id]?.status).length;return '<details class="loading-accordion" data-section="'+esc(sec.title)+'" '+(expandedLoadingSections.has(sec.title)?'open':'')+'><summary><span>'+esc(sec.title)+'</span><span class="count">'+sectionDone+'/'+rows.length+' answered</span></summary>'+rows.map(i=>{let a=loadingAnswers[i.id]||{};if(a.status)done++;if(a.status==='Pass')pass++;if(a.status==='Fail')fail++;return '<article class="loading-item"><div class="loading-item-head"><span class="loading-serial">'+esc(i.displayId||i.id)+'</span><div class="loading-task">'+esc(i.title)+'</div></div><div class="loading-expected"><b>Expected condition:</b> '+esc(i.expected)+'</div><div class="loading-controls"><select data-load-id="'+esc(i.id)+'" data-load-k="status"><option value="">Select result…</option>'+['Pass','Fail'].map(v=>'<option '+(a.status===v?'selected':'')+'>'+v+'</option>').join('')+'</select><input data-load-id="'+esc(i.id)+'" data-load-k="remark" value="'+esc(a.remark||'')+'" placeholder="Remarks / observations"></div></article>'}).join('')+'</details>'}).join('');$('loadingList').innerHTML=html||'<p class="muted">No loading / unloading checks match.</p>';let total=LOADING_BASE.reduce((n,s)=>n+s.items.length,0);$('loadingTotal').textContent=total;$('loadingDone').textContent=done;$('loadingPass').textContent=pass;$('loadingFail').textContent=fail;$('loadingStateCount').textContent=done+' / '+total+' recorded';$('loadingBar').style.width=(100*done/total)+'%'}
function refreshLoadingCounters(){let q=$('loadingSearch').value.toLowerCase(),done=0,pass=0,fail=0;for(const sec of LOADING_BASE){const rows=sec.items.filter(i=>(i.id+' '+i.title+' '+i.expected).toLowerCase().includes(q));const sectionDone=rows.filter(i=>loadingAnswers[i.id]?.status).length;const detail=[...document.querySelectorAll('#loadingList details.loading-accordion')].find(d=>d.dataset.section===sec.title);if(detail){const count=detail.querySelector('summary .count');if(count)count.textContent=sectionDone+'/'+rows.length+' answered'}for(const item of rows){const status=loadingAnswers[item.id]?.status;if(status)done++;if(status==='Pass')pass++;if(status==='Fail')fail++}}let total=LOADING_BASE.reduce((n,sec)=>n+sec.items.length,0);$('loadingTotal').textContent=total;$('loadingDone').textContent=done;$('loadingPass').textContent=pass;$('loadingFail').textContent=fail;$('loadingStateCount').textContent=done+' / '+total+' recorded';$('loadingBar').style.width=(100*done/total)+'%'}const LOADING_PREVIEW_INPUT_DEBOUNCE_MS=100;
let loadingPreviewTimer=null,loadingPreviewRevision=0,loadingPreviewBuildRevision=0;
function scheduleLoadingPdfPreview(immediate=false){
 clearTimeout(loadingPreviewTimer);
 const revision=++loadingPreviewRevision;
 loadingPreviewTimer=setTimeout(()=>{if(revision===loadingPreviewRevision)buildLoadingPreview(true)},immediate?0:LOADING_PREVIEW_INPUT_DEBOUNCE_MS);
}
$('loadingList').addEventListener('change',e=>{let t=e.target;if(!t.dataset.loadId)return;loadingAnswers[t.dataset.loadId]??={};loadingAnswers[t.dataset.loadId][t.dataset.loadK]=t.value;saveChecklistState();if(t.dataset.loadK==='status')refreshLoadingCounters();scheduleLoadingPdfPreview(true)});
$('loadingList').addEventListener('input',e=>{let t=e.target;if(!t.dataset.loadId||t.dataset.loadK!=='remark')return;loadingAnswers[t.dataset.loadId]??={};loadingAnswers[t.dataset.loadId].remark=t.value;saveChecklistState();scheduleLoadingPdfPreview(false)});
for(const id of ['loadingUavNameId','loadingFrom','unloadingAt','loadingDate','unloadingDate']){const field=$(id);if(field){field.addEventListener('input',()=>{saveChecklistState();scheduleLoadingPdfPreview(false)});field.addEventListener('change',()=>{saveChecklistState();scheduleLoadingPdfPreview(true)})}}
$('loadingSearch').oninput=renderLoadingChecklist;$('loadingExpand').onclick=()=>{document.querySelectorAll('#loadingList details.loading-accordion').forEach(x=>{expandedLoadingSections.add(x.dataset.section);x.open=true})};$('loadingCollapse').onclick=()=>{expandedLoadingSections.clear();document.querySelectorAll('#loadingList details.loading-accordion').forEach(x=>x.open=false)};
async function buildLoadingPreview(skipPhotoRefresh=false){
 const buildRevision=++loadingPreviewBuildRevision;
 if(!skipPhotoRefresh){await renderPhotoThumbs();if(buildRevision!==loadingPreviewBuildRevision)return;}
 const activeLoading=window.YETI_ACTIVE_LOADING_PDF_TEMPLATE;
 if(!activeLoading?.pdfBytes){
  const note=document.createElement('div');note.className='alert alert-info';note.textContent='The PDF-native Loading-Unloading preview will be available after Admin uploads and publishes the master PDF through Edit PDF. Checklist entries remain available; export is disabled until the approved source PDF is active.';
  $('loadingPreviewContent').replaceChildren(note);$('loadingPdfBtn').disabled=true;return;
 }
 if(activeLoading?.pdfBytes&&window.YETI_PDF_OVERLAY_RENDERER){
  const mappedAnswers=Object.fromEntries(Object.entries(loadingAnswers).filter(([id,a])=>id!=='_signature'&&a&&typeof a==='object').map(([id,a])=>[id,{status:a.status||'',remarks:a.remark||''}]));
  const loadingTrialInfo={loadingDate:loadingDateEl.value||'',unloadingDate:$('unloadingDate').value||'',loadingUavNameId:$('loadingUavNameId').value||'',loadingFrom:$('loadingFrom').value||'',unloadingAt:$('unloadingAt').value||''};
  const loadingPhotosForPdf=evidencePhotos.filter(p=>p.category==='loading');
  await window.YETI_PDF_OVERLAY_RENDERER.renderPreview($('loadingPreviewContent'),activeLoading,activeLoading.package.template,loadingAnswers._signature,loadingPhotosForPdf,mappedAnswers,loadingTrialInfo);
  return;
 }
 let loadingPhotos=evidencePhotos.filter(p=>p.category==='loading'),total=LOADING_BASE.reduce((n,s)=>n+s.items.length,0),done=Object.values(loadingAnswers).filter(a=>a.status).length,html='<div class="loading-print-document"><div class="loading-print-head"><img src="assets/ideaforge-logo.png" alt="ideaForge logo"><h2>Loading &amp; Unloading Checklist</h2><div class="loading-print-meta"><b>Doc No: IF_YETI_TD0_FTR_CKT_003</b><br><b>UAV Name / ID:</b> '+esc($('loadingUavNameId').value||'')+'<br><b>Loading / Unloading Location</b><br>Loading from: '+esc($('loadingFrom').value||'')+'<br>Unloading at: '+esc($('unloadingAt').value||'')+'<br>Date: '+esc(loadingDateEl.value||'')+'</div></div><table class="loading-print-table"><colgroup><col style="width:7%"><col style="width:37%"><col style="width:31%"><col style="width:10%"><col style="width:15%"></colgroup><thead><tr><th>Step No</th><th>Task Description</th><th>Expected Condition</th><th>Result</th><th>Remark</th></tr></thead><tbody>';for(let sec of LOADING_BASE){html+='<tr class="loading-print-section"><td colspan="5">'+esc(sec.title)+'</td></tr>';for(let i of sec.items){let a=loadingAnswers[i.id]||{},resultStyle=a.status==='Pass'?'background-color:#d9f0df!important;color:#146c36!important;border:2px solid #8bc99c!important;box-shadow:inset 0 0 0 100px #d9f0df!important;':a.status==='Fail'?'background-color:#fde2e2!important;color:#a51f2b!important;border:2px solid #e5a0a5!important;box-shadow:inset 0 0 0 100px #fde2e2!important;':'',res=a.status?'<span class="loading-print-status" style="display:inline-block;min-width:76px;padding:5px 7px;border-radius:5px;text-align:center;font-size:9px;font-weight:900;letter-spacing:.03em;text-transform:uppercase;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;forced-color-adjust:none!important;'+resultStyle+'">'+esc(a.status)+'</span>':'';html+='<tr><td>'+esc(i.id)+'</td><td>'+esc(i.title)+'</td><td>'+esc(i.expected)+'</td><td style="text-align:center">'+res+'</td><td>'+esc(a.remark||'')+'</td></tr>'}}html+='</tbody></table><div class="loading-print-footer">Checklist status recorded: '+done+' / '+total+'</div>'+(loadingAnswers._signature?'<div style="margin-top:18px"><b>Checker / Reviewer Signature</b><br><img src="'+loadingAnswers._signature+'" style="max-width:280px;max-height:90px;object-fit:contain"></div>':'');if(loadingPhotos.length){html+='<section class="print-photo-section"><h3>PHOTO EVIDENCE ('+loadingPhotos.length+')</h3><div class="print-photo-grid">'+loadingPhotos.map((p,i)=>'<div class="print-photo"><img src="'+p.data+'" alt="Loading photo '+(i+1)+'"><div class="print-photo-remarks"><b>Remarks:</b> '+esc(p.remarks||'—')+'</div><small>'+(i+1)+'. '+esc(p.name)+'</small></div>').join('')+'</div></section>'}html+='</div>';$('loadingPreviewContent').innerHTML=html}
async function exportLoadingChecklistPdf(fileName){
 const activeLoading=window.YETI_ACTIVE_LOADING_PDF_TEMPLATE;
 if(!activeLoading?.pdfBytes){alert('The approved Loading-Unloading source PDF is not active yet. Admin must publish the master PDF through Edit PDF before export is enabled.');return}
 if(activeLoading?.pdfBytes&&window.YETI_PDF_OVERLAY_RENDERER){
  try{
   const mappedAnswers=Object.fromEntries(Object.entries(loadingAnswers).filter(([id,a])=>id!=='_signature'&&a&&typeof a==='object').map(([id,a])=>[id,{status:a.status||'',remarks:a.remark||''}]));
   const loadingTrialInfo={loadingDate:loadingDateEl.value||'',unloadingDate:$('unloadingDate').value||'',loadingUavNameId:$('loadingUavNameId').value||'',loadingFrom:$('loadingFrom').value||'',unloadingAt:$('unloadingAt').value||''};
   const bytes=await window.YETI_PDF_OVERLAY_RENDERER.exportPdf(activeLoading,activeLoading.package.template,loadingAnswers._signature,evidencePhotos.filter(p=>p.category==='loading'),mappedAnswers,loadingTrialInfo);
   const blob=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;link.download=String(fileName||'LUC.pdf').replace(/[^a-z0-9._-]/gi,'_');link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);return;
  }catch(error){console.error('Loading-Unloading source PDF export failed.',error);alert('The approved Loading-Unloading source PDF could not be exported. No reconstructed substitute was generated. Please retry after checking the PDF template.');return}
 }
 exportChecklistPdf('loadingPreviewContent',fileName);
}
$('loadingPdfBtn').onclick=async()=>{
 const fileName=promptPdfFileName('LUC');
 if(!fileName)return;
 await buildLoadingPreview();
 await exportLoadingChecklistPdf(fileName);
};
window.addEventListener('afterprint',()=>document.body.classList.remove('print-loading-checklist'));
function initLoadingSignature(){let canvas=$('loadingSignaturePad');if(!canvas)return;canvas.style.touchAction='none';let ctx=canvas.getContext('2d'),drawing=false;ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#10243b';if(loadingAnswers._signature){let img=new Image();img.onload=()=>ctx.drawImage(img,0,0,canvas.width,canvas.height);img.src=loadingAnswers._signature}function point(e){let r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}}canvas.onpointerdown=e=>{drawing=true;canvas.setPointerCapture(e.pointerId);let p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);e.preventDefault()};canvas.onpointermove=e=>{if(!drawing)return;let p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();e.preventDefault()};function finish(){if(!drawing)return;drawing=false;loadingAnswers._signature=canvas.toDataURL('image/png');saveChecklistState();scheduleLoadingPdfPreview(true)}canvas.onpointerup=finish;canvas.onpointercancel=finish;$('clearLoadingSignature').onclick=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);delete loadingAnswers._signature;saveChecklistState();scheduleLoadingPdfPreview(true)}}renderLoadingChecklist();initLoadingSignature();renderPhotoThumbs();
restoreChecklistState();renderLoadingChecklist();initLoadingSignature();[['trialPhase','phase'],['trialStage','stage'],['flightPlace','place'],['flightDate','date']].forEach(([id,key])=>{let el=$(id);el.value=trialInfo[key]||'';const updateTrialInfo=()=>{trialInfo[key]=el.value;saveChecklistState();scheduleLivePdfPreview(false)};el.addEventListener('input',updateTrialInfo);el.addEventListener('change',updateTrialInfo)});render();initSignaturePad();renderPhotoThumbs();renderPostFlightObservations();buildPreview(true);buildLoadingPreview(true);
async function resetTrialSession(){if(!confirm('Refresh the checklist? This clears all saved answers, remarks, signatures, trial details and uploaded photo evidence on this browser.'))return;clearTimeout(livePreviewTimer);livePreviewRevision++;previewBuildRevision++;window.YETI_PDF_OVERLAY_RENDERER?.invalidatePreview?.($('previewContent'),'Checklist refreshed. Rebuilding blank PDF preview…');answers={};trialInfo={};loadingAnswers={};postFlightObservations=[];try{localStorage.removeItem(checklistStateKey())}catch(e){}['trialPhase','trialStage','flightPlace','flightDate','loadingUavNameId','loadingFrom','unloadingAt','loadingDate','unloadingDate'].forEach(id=>{if($(id))$(id).value=''});for(const p of evidencePhotos){try{await photoDB('delete',p.id)}catch(e){}}evidencePhotos=[];for(const id of ['signaturePad','loadingSignaturePad']){const c=$(id);if(c)c.getContext('2d').clearRect(0,0,c.width,c.height)}render();renderLoadingChecklist();renderPhotoThumbs();renderPostFlightObservations();buildPreview(true);buildLoadingPreview(true)}$('refreshChecklistBtn').addEventListener('click',resetTrialSession);window.addEventListener('pageshow',e=>{if(e.persisted){restoreChecklistState();resetDailyPhotoEvidenceOnLoad().then(()=>{renderPhotoThumbs();render();renderLoadingChecklist();buildPreview(true);buildLoadingPreview(true)})}});


// Home-screen shortcut is added from the device browser menu; no in-page button is needed.

/* Apply a newly approved PDF-driven checklist schema without carrying answers across unrelated templates. */
window.addEventListener('yeti:pdf-template-activated',async event=>{
 let template=event.detail?.template;
 if(!template?.checklistSections?.length)return;
 const dynamicMaster=await window.YETI_DAILY_CHECKLIST_STORE?.ready;
 if(dynamicMaster?.sections?.length)template={...template,checklistSections:dynamicMaster.sections};
 const nextId=template.templateId||template.document?.templateId;
 if(!nextId)return;
 const nextVersion=String(template.version||event.detail?.source?.package?.document?.version||'unknown');
 const nextHash=String(event.detail?.source?.package?.sourcePdf?.sha256||template.sourcePdfSha256||'unverified');
 const nextStateKey=nextId+'@'+nextVersion+'#'+nextHash;
 let previousActiveKey=null;try{previousActiveKey=localStorage.getItem('yeti-active-daily-template-version')}catch(e){}
 const isTemplateReplacement=previousActiveKey!==nextStateKey;
 // A PDF template replacement resets only Daily Airworthiness data. Loading/Unloading is an independent checklist and must remain intact.
 const preservedLoadingState={
  loadingAnswers:structuredClone(loadingAnswers),
  loadingMeta:Object.fromEntries(['loadingUavNameId','loadingFrom','unloadingAt','loadingDate','unloadingDate'].map(id=>[id,$(id)?.value||'']))
 };
 if(isTemplateReplacement){
  try{for(let index=localStorage.length-1;index>=0;index--){const key=localStorage.key(index);if(key?.startsWith(CHECKLIST_STATE_KEY+':'))localStorage.removeItem(key)}}catch(e){}
  answers={};trialInfo={};
  ['trialPhase','trialStage','flightPlace','flightDate'].forEach(id=>{if($(id))$(id).value=''});
  const dailySignature=$('signaturePad');if(dailySignature)dailySignature.getContext('2d').clearRect(0,0,dailySignature.width,dailySignature.height);
  expandedDailySections.clear();
  dailyPhotoResetPromise=(async()=>{try{const stored=await photoDB('getAll');for(const photo of stored){if((photo.category||'daily')==='daily')await photoDB('delete',photo.id)}evidencePhotos=await photoDB('getAll')}catch(error){evidencePhotos=evidencePhotos.filter(photo=>photo.category==='loading');console.error('Daily Airworthiness evidence reset failed safely.',error)}$('photoThumbs').replaceChildren();$('photoStatus').textContent='0 photos added. Add evidence for the new template.'})();
 }
 sourceKey=nextStateKey;
 try{localStorage.setItem('yeti-active-daily-template-version',nextStateKey)}catch(e){}
 if(isTemplateReplacement){
  try{localStorage.setItem(checklistStateKey(),JSON.stringify({answers:{},trialInfo:{},loadingAnswers:preservedLoadingState.loadingAnswers,loadingMeta:preservedLoadingState.loadingMeta}))}catch(e){}
 }
 sections=structuredClone(template.checklistSections);
 restoreChecklistState();
 // Rehydrate visible controls after the asynchronous template activation and render both independent checklists from the restored state.
 [['trialPhase','phase'],['trialStage','stage'],['flightPlace','place'],['flightDate','date']].forEach(([id,key])=>{if($(id))$(id).value=trialInfo[key]||''});
 render();
 renderLoadingChecklist();
 refreshDailyChecklistCounters();
 refreshLoadingCounters();
 await buildPreview(true);
 buildLoadingPreview(true);
 const renderedItems=Array.from($('list').querySelectorAll('.item'));
 const expectedItems=template.checklistSections.flatMap(section=>section.items||[]);
 const checklistAccurate=expectedItems.length>0&&renderedItems.length===expectedItems.length&&expectedItems.every((item,index)=>{
  const row=renderedItems[index],serial=row?.querySelector('.head .serial')?.textContent?.trim(),title=row?.querySelector('.head .title')?.textContent?.trim();
  return serial===String(item.displayId||item.id)&&title===String(item.title||'');
 });
 const previewReady=Boolean(window.YETI_ACTIVE_PDF_TEMPLATE?.pdfBytes&&$('previewContent')?.querySelector('.yeti-pdf-source-page canvas')&&!$('previewContent')?.querySelector('[role="alert"]'));
 const renderedState={templateId:nextId,version:nextVersion,sourceSha256:nextHash,checkpointCount:expectedItems.length,checklistAccurate,previewReady};
 window.YETI_DAILY_CHECKLIST_RENDERED=renderedState;
 window.dispatchEvent(new CustomEvent('yeti:daily-checklist-rendered',{detail:renderedState}));
});

/* Immediately purge the active Daily Airworthiness PDF/checklist when a valid replacement is selected. */
window.YETI_DAILY_AIRWORTHINESS_BEGIN_REPLACEMENT=async function(){
 try{localStorage.setItem('yetiDailyPdfReplacementPending','1');}catch(e){}
 try{window.YETI_PDF_TEMPLATE_MANAGER?.clearActive('replacement-pending');}catch(e){}
 window.YETI_ACTIVE_PDF_TEMPLATE=null;
 clearTimeout(livePreviewTimer);livePreviewRevision++;previewBuildRevision++;
 answers={};trialInfo={};sections=[];expandedDailySections.clear();
 try{for(let index=localStorage.length-1;index>=0;index--){const key=localStorage.key(index);if(key?.startsWith(CHECKLIST_STATE_KEY+':')||key?.startsWith('yeti-answers:'))localStorage.removeItem(key);}}catch(e){}
 ['trialPhase','trialStage','flightPlace','flightDate'].forEach(id=>{if($(id))$(id).value=''});
 const signature=$('signaturePad');if(signature)signature.getContext('2d').clearRect(0,0,signature.width,signature.height);
 try{dailyPhotoResetPromise=(async()=>{const stored=await photoDB('getAll');for(const photo of stored){if((photo.category||'daily')==='daily')await photoDB('delete',photo.id);}evidencePhotos=await photoDB('getAll');})();await dailyPhotoResetPromise;}catch(error){console.error('Could not completely clear Daily Airworthiness photo evidence.',error);}
 window.YETI_PDF_OVERLAY_RENDERER?.invalidatePreview?.($('previewContent'),'Previous Daily Airworthiness PDF cleared. Waiting for replacement publication…');
 render();stats();$('previewContent').textContent='Previous PDF cleared. The replacement PDF is being prepared; preview will appear after publication and verification.';
 $('photoThumbs')?.replaceChildren();if($('photoStatus'))$('photoStatus').textContent='0 photos added.';
};

/* Activate the independently approved 01B Loading-Unloading PDF package without mutating the 01C DAC template or its data. */
window.addEventListener('yeti:loading-pdf-template-activated',async event=>{
 const detail=event.detail||{},sections=detail.sections||detail.source?.package?.sections||[];
 if(!sections.length)return;
 const pkg=detail.source?.package,version=String(pkg?.document?.version||'unknown'),hash=String(pkg?.sourcePdf?.sha256||'');
 const activeKey=version+'#'+hash;let previous='';
 try{previous=localStorage.getItem('yeti-active-loading-template-version')||''}catch(e){}
 if(previous!==activeKey){
  loadingAnswers={};
  ['loadingUavNameId','loadingFrom','unloadingAt','loadingDate','unloadingDate'].forEach(id=>{if($(id))$(id).value=''});
  try{localStorage.setItem('yeti-active-loading-template-version',activeKey)}catch(e){}
  for(const photo of [...evidencePhotos])if(photo.category==='loading'){try{await photoDB('delete',photo.id)}catch(e){}}
  evidencePhotos=await photoDB('getAll').catch(()=>evidencePhotos.filter(p=>p.category!=='loading'));
  saveChecklistState();
  const signature=$('loadingSignaturePad');if(signature)signature.getContext('2d').clearRect(0,0,signature.width,signature.height);
 }
 $('loadingPdfBtn').disabled=false;
 LOADING_BASE=structuredClone(sections);
 expandedLoadingSections.clear();
 renderLoadingChecklist();
 await renderPhotoThumbs();
 await buildLoadingPreview(true);
 window.YETI_LOADING_CHECKLIST_RENDERED={templateId:pkg?.document?.templateId||'IF_YETI_TD0_FTR_CKT_003',version,sourceSha256:hash,checkpointCount:sections.reduce((n,s)=>n+(s.items||[]).length,0),sectionCount:sections.length,previewReady:Boolean($('loadingPreviewContent')?.querySelector('.yeti-pdf-source-page canvas'))};
 window.dispatchEvent(new CustomEvent('yeti:loading-checklist-rendered',{detail:window.YETI_LOADING_CHECKLIST_RENDERED}));
});
