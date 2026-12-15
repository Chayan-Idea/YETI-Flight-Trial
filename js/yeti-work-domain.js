/* Work Application Domain selection. Keeps domain routing separate from existing Admin/User authentication. */
(() => {
 'use strict';
 const SESSION_KEY='yetiTabAuthSessionV1';
 const DOMAIN_KEY='yetiWorkApplicationDomainV1';
 const domainSelect=document.getElementById('yetiAuthDomain');
 const form=document.getElementById('yetiAuthForm');
 const hint=document.getElementById('yetiAuthDomainHint');
 if(!domainSelect||!form)return;
 let pendingDomain='';

 function publishDomain(domain){
  const selected=domain==='qc'?'qc':'vv';
  document.body.dataset.yetiWorkDomain=selected;
  document.dispatchEvent(new CustomEvent('yeti:work-domain-changed',{detail:{domain:selected}}));
 }
 function updateHint(){
  if(!hint)return;
  const roleChosen=!!document.querySelector('[data-yeti-auth-role][aria-pressed="true"]');
  if(!roleChosen&&!domainSelect.value)hint.textContent='Choose Admin or User login, then select a domain to continue.';
  else if(!roleChosen)hint.textContent='Now choose Admin Login or User Login.';
  else if(!domainSelect.value)hint.textContent='Select V&V Domain or QC Domain before signing in.';
  else if(domainSelect.value==='vv')hint.textContent='V&V modules: Flight Preparation, Propulsion Test Bench Log Analyzer and Flight Log Analyzer.';
  else hint.textContent='QC workspace selected. V&V modules will remain hidden.';
 }
 domainSelect.addEventListener('change',updateHint);
 // Validate domain before the existing authentication submit handler runs.
 form.addEventListener('submit',event=>{
  pendingDomain=domainSelect.value;
  if(!pendingDomain){
   event.preventDefault();
   event.stopImmediatePropagation();
   if(hint)hint.textContent='Please select V&V Domain or QC Domain to continue.';
   domainSelect.focus();
  }
 },true);
 document.addEventListener('yeti:auth-role-changed',event=>{
  if(!event.detail?.role){try{sessionStorage.removeItem(DOMAIN_KEY)}catch(_error){}publishDomain('vv');return;}
  const domain=pendingDomain||domainSelect.value||'vv';
  try{
   const session=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');
   if(session&&session.role===event.detail.role)sessionStorage.setItem(DOMAIN_KEY,domain);
  }catch(error){console.warn('YETI domain selection could not be saved:',error);}
  publishDomain(domain);
  updateHint();
 });
 // Restore the selected domain after the existing auth gate restores a tab session.
 try{
  const session=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');
  if(session&&['admin','user'].includes(session.role)){
   let domain='vv';
   try{domain=sessionStorage.getItem(DOMAIN_KEY)==='qc'?'qc':'vv'}catch(_error){}
   domainSelect.value=domain;
   publishDomain(domain);
  }else publishDomain('vv');
 }catch(_error){publishDomain('vv');}
 updateHint();
})();
