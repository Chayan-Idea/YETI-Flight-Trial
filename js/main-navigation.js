/* Main module navigation with role-independent V&V / QC workspace routing. */
const MODULE_TAB_STATE_KEY='yetiActiveMainModuleTab';
const MODULES={
 flight:{tab:'flightPreparationTab',panel:'flightPreparationPanel'},
 propulsion:{tab:'propulsionAnalyzerTab',panel:'propulsionAnalyzerPanel'},
 flightLog:{tab:'flightLogAnalyzerTab',panel:'flightLogAnalyzerPanel'}
};
let activeWorkDomain='vv';
let savedModuleTab='flight';
try{savedModuleTab=localStorage.getItem(MODULE_TAB_STATE_KEY)||'flight'}catch(e){}
if(!Object.prototype.hasOwnProperty.call(MODULES,savedModuleTab))savedModuleTab='flight';
function setModuleTab(which,save=true){
 const selected=MODULES[which]?which:'flight';
 if(activeWorkDomain!=='vv')return;
 Object.entries(MODULES).forEach(([key,item])=>{
  const active=key===selected;
  const panel=$(item.panel),tab=$(item.tab);
  if(panel)panel.hidden=!active;
  if(tab){tab.classList.toggle('active',active);tab.setAttribute('aria-pressed',String(active));}
 });
 if(save){savedModuleTab=selected;try{localStorage.setItem(MODULE_TAB_STATE_KEY,selected)}catch(e){}}
}
Object.entries(MODULES).forEach(([key,item])=>$(item.tab)?.addEventListener('click',()=>setModuleTab(key)));
function applyWorkDomain(domain){
 activeWorkDomain=domain==='qc'?'qc':'vv';
 const isQc=activeWorkDomain==='qc';
 const heading=document.getElementById('yetiVvWorkspaceHeading');
 const nav=document.querySelector('.module-tabs');
 const qc=document.getElementById('qcDomainWorkspace');
 if(heading)heading.hidden=isQc;
 if(nav)nav.hidden=isQc;
 if(qc)qc.hidden=!isQc;
 if(isQc){
  Object.values(MODULES).forEach(item=>{const panel=$(item.panel);if(panel)panel.hidden=true;});
 }else{
  if(qc)qc.hidden=true;
  setModuleTab(savedModuleTab,false);
 }
 document.body.dataset.yetiWorkDomain=activeWorkDomain;
}
document.addEventListener('yeti:work-domain-changed',event=>applyWorkDomain(event.detail?.domain));
document.addEventListener('yeti:auth-role-changed',event=>{
 if(!event.detail?.role)applyWorkDomain('vv');
 else if(event.detail?.domain)applyWorkDomain(event.detail.domain);
});
setModuleTab(savedModuleTab,false);
applyWorkDomain('vv');
const REFRESH_STATUS_KEY='yetiRefreshInProgress';
const refreshButton=$('refreshPageBtn');
const refreshStatus=$('appRefreshStatus');
const refreshStatusText=$('appRefreshStatusText');
function showRefreshStatus(state){
 if(!refreshStatus)return;
 refreshStatus.hidden=false;
 refreshStatus.classList.toggle('is-complete',state==='complete');
 refreshStatus.classList.toggle('is-error',state==='error');
 if(refreshStatusText)refreshStatusText.textContent=state==='complete'?'Page refreshed successfully':state==='error'?'Refresh could not be completed. Please try again.':'Refreshing YETI Flight Trial…';
 if(refreshButton){refreshButton.disabled=state==='loading';refreshButton.setAttribute('aria-busy',String(state==='loading'));refreshButton.textContent=state==='loading'?'↻ Refreshing…':'↻ Refresh';}
}
refreshButton?.addEventListener('click',()=>{
 if(refreshButton.disabled)return;
 showRefreshStatus('loading');
 try{sessionStorage.setItem(REFRESH_STATUS_KEY,'1')}catch(_error){}
 window.location.reload();
});
function completePendingRefresh(){
 let pending=false;try{pending=sessionStorage.getItem(REFRESH_STATUS_KEY)==='1';if(pending)sessionStorage.removeItem(REFRESH_STATUS_KEY)}catch(_error){}
 if(!pending)return;
 showRefreshStatus('complete');
 if(refreshButton){refreshButton.disabled=false;refreshButton.removeAttribute('aria-busy');refreshButton.textContent='↻ Refresh';}
 window.setTimeout(()=>{if(refreshStatus)refreshStatus.hidden=true;},3200);
}
if(document.readyState==='complete')completePendingRefresh();
else window.addEventListener('load',completePendingRefresh,{once:true});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js?v=25',{updateViaCache:'none'}).catch(err=>console.error('Service worker registration failed',err)));
