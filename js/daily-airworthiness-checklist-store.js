/* Canonical JSON-backed Daily Airworthiness checklist store. */
(() => {
 'use strict';
 const MASTER_URL='./data/daily-airworthiness-checklist.json';
 const REQUIRED_POLICY='preview-and-publish';
 function validate(master){
  if(!master||master.schemaVersion!==1||master.checklistId!=='IF_YETI_TD0_FTR_CKT_005')throw new Error('Unsupported Daily Airworthiness master schema.');
  if(master.publication?.policy!==REQUIRED_POLICY||master.lifecycle?.deletionPolicy!=='disable-archive')throw new Error('Daily Airworthiness publication lifecycle policy is invalid.');
  if(!Array.isArray(master.sections)||!master.sections.length)throw new Error('Checklist master has no sections.');
  const ids=new Set();
  for(const section of master.sections){
   if(!section.id||!section.title||!Array.isArray(section.checkpoints))throw new Error('Invalid checklist section.');
   for(const item of section.checkpoints){
    if(!item.id||!item.displayId||!item.description||ids.has(item.id))throw new Error('Invalid or duplicate checkpoint identity.');
    ids.add(item.id);
    if(typeof item.enabled!=='boolean'||typeof item.archived!=='boolean')throw new Error('Checkpoint lifecycle flags are missing.');
   }
  }
  return master;
 }
 function toRuntimeSections(master){
  return [...master.sections].filter(section=>section.enabled!==false).sort((a,b)=>a.order-b.order).map(section=>({
   id:section.id,title:section.title,order:section.order,
   items:[...section.checkpoints].filter(item=>item.enabled!==false&&!item.archived).sort((a,b)=>a.order-b.order).map(item=>({
    id:item.id,displayId:item.displayId,title:item.description,
    criteria:Array.isArray(item.acceptanceCriteria)?item.acceptanceCriteria:[],
    valueFields:Array.isArray(item.valueFields)?item.valueFields:[],
    inputType:item.inputType||'pass-fail-na',
    remarksEnabled:item.remarksEnabled!==false,
    photoEvidenceEnabled:item.photoEvidenceEnabled!==false,
    mandatory:item.mandatory!==false
   }))
  })).filter(section=>section.items.length);
 }
 async function load(){
  const response=await fetch(MASTER_URL+'?v='+Date.now(),{cache:'no-store'});
  if(!response.ok)throw new Error('Checklist master request failed: HTTP '+response.status);
  const master=validate(await response.json());
  return Object.freeze({master,sections:toRuntimeSections(master),revision:Number(master.revision)||1,checklistId:master.checklistId});
 }
 const ready=load();
 window.YETI_DAILY_CHECKLIST_STORE=Object.freeze({ready,validate,toRuntimeSections});
})();
