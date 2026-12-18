/* Versioned, fail-closed PDF template registry for the 01B checklist. */
(function(root){
 'use strict';
 const clone=value=>JSON.parse(JSON.stringify(value));
 const plainTemplate=value=>value&&typeof value==='object'&&!Array.isArray(value);
 function validate(template,sections){
  const errors=[];
  if(!template||!template.templateId)errors.push('Missing template identity.');
  if(!template?.page||template.page.width<=0||template.page.height<=0)errors.push('Invalid source page geometry.');
  if(!Number.isInteger(template?.sourcePages)||template.sourcePages<1)errors.push('Invalid source page count.');
  if(template?.signatureMode!==undefined&&!['mapped-source-cell','append-signature-page'].includes(template.signatureMode))errors.push('Unsupported signature placement mode.');
  const ids=(sections||[]).flatMap(section=>(section.items||[]).map(item=>item.id));
  if(!ids.length)errors.push('Checklist schema contains no checkpoints.');
  if(new Set(ids).size!==ids.length)errors.push('Checklist schema contains duplicate checkpoint IDs.');
  const rows=template?.rows||{};
  const overlayMode=template?.mappingMode!=='web-checklist-fallback';
  if(overlayMode){
   ids.forEach(id=>{
    const row=rows[id],page=Number(row?.[0]);
    const geometry=(template.pageGeometries||[]).find(entry=>Number(entry.page)===page);
    const pageHeight=Number(geometry?.height||template.page.height);
    if(!Array.isArray(row)||row.length!==2||!Number.isInteger(page)||page<1||page>template.sourcePages||!Number.isFinite(row[1])||row[1]<0||row[1]>pageHeight)errors.push('Missing or invalid PDF row mapping: '+id);
   });
   const columns=template?.columns||{};
   for(const key of ['passCenterX','failCenterX','notAvailableCenterX','remarksLeft','remarksRight']){
    const value=columns[key];
    if(!Number.isFinite(value)||value<0||value>template.page.width)errors.push('Missing or invalid required PDF cell coordinate: '+key);
   }
   if(['passCenterX','failCenterX','notAvailableCenterX'].every(key=>Number.isFinite(columns[key]))&&!(columns.passCenterX<columns.failCenterX&&columns.failCenterX<columns.notAvailableCenterX))errors.push('Status columns must be ordered Pass, Fail, Not Available.');
   if(Number.isFinite(columns.notAvailableCenterX)&&Number.isFinite(columns.remarksLeft)&&columns.notAvailableCenterX>=columns.remarksLeft)errors.push('Not Available column must precede Remarks.');
  }
  return {valid:errors.length===0,errors,checkpointCount:ids.length,coordinateCount:Object.keys(rows).length};
 }
 let active=null,activeValidation=null;const registry=new Map();
 function register(template,sections){
  const candidate=clone(template);candidate.checklistSections=clone(sections||[]);const validation=validate(candidate,candidate.checklistSections);
  const registration={template:candidate,validation,status:validation.valid?'validated':'rejected'};if(validation.valid)registry.set(candidate.templateId+'@'+candidate.version,registration);return registration;
 }
 function activate(registration,approval){
  if(!registration?.validation?.valid)throw new Error('Cannot activate an invalid PDF template.');
  if(approval!==true)throw new Error('Template activation requires explicit approval.');
  active=Object.freeze(clone(registration.template));activeValidation=registration.validation;
  return getActiveTemplate();
 }
 function getActiveTemplate(){return active?{template:active,validation:activeValidation}:null}
 function clearActive(reason='replacement-pending'){active=null;activeValidation=null;registry.clear();root.YETI_PDF_TEMPLATE_STATUS={status:'cleared',reason,valid:false,checkpointCount:0};return true}
 function listVersions(templateId){return [...registry.entries()].filter(([key])=>key.startsWith(templateId+'@')).map(([key,value])=>({version:value.template.version,status:value.status,valid:value.validation.valid})).sort((a,b)=>a.version.localeCompare(b.version,undefined,{numeric:true}))}
 function activateVersion(templateId,version,approval){const entry=registry.get(templateId+'@'+version);if(!entry)throw new Error('Requested template version is not registered.');return activate(entry,approval)}
 root.YETI_PDF_TEMPLATE_MANAGER=Object.freeze({validate,register,activate,getActiveTemplate,clearActive,listVersions,activateVersion});
 const hasLegacyBootstrap=plainTemplate(root.YETI_DAILY_AIRWORTHINESS_PDF_MANIFEST)&&Array.isArray(root.YETI_DAILY_AIRWORTHINESS_TEMPLATE)&&root.YETI_DAILY_AIRWORTHINESS_TEMPLATE.length>0;
 if(hasLegacyBootstrap){
  const initial=register(root.YETI_DAILY_AIRWORTHINESS_PDF_MANIFEST,root.YETI_DAILY_AIRWORTHINESS_TEMPLATE);
  root.YETI_PDF_TEMPLATE_STATUS={templateId:initial.template.templateId,version:initial.template.version,...initial.validation};
  if(initial.validation.valid)activate(initial,true);
 }else{
  root.YETI_PDF_TEMPLATE_STATUS={status:'awaiting-pdf-native-package',valid:false,checkpointCount:0};
 }
})(window);
