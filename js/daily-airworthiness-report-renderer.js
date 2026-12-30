/* Live, source-independent Daily Airworthiness report renderer.
 * Checklist state and report share the same JSON/runtime data.
 */
(() => {
 'use strict';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const statusClass=value=>value==='Pass'?'pass':value==='Fail'?'fail':value==='Not Available'?'na':'blank';
 function render(host,{sections,answers,trialInfo,photos,observations}){
  if(!host)throw Error('Report preview host is missing.');
  const all=sections.flatMap(section=>section.items.map(item=>({section,item,answer:answers[item.id]||{}})));
  const active=all.filter(x=>x.item.enabled!==false&&!x.item.archived);
  const count=active.length,answered=active.filter(x=>String(x.answer.status||'').trim()||String(x.answer.remarks||'').trim()||Object.values(x.answer.values||{}).some(v=>String(v??'').trim())).length;
  const pass=active.filter(x=>x.answer.status==='Pass').length,fail=active.filter(x=>x.answer.status==='Fail').length,na=active.filter(x=>x.answer.status==='Not Available').length;
  const logo='<div class="yeti-report-logo">ideaForge <span>YETI</span></div>';
  const meta=[['Trial Phase',trialInfo.phase],['Trial Stage',trialInfo.stage],['Flight Place',trialInfo.place],['Flight Date',trialInfo.date]];
  const pages=[];
  const makeHeader=(page,total)=>'<header class="yeti-report-header">'+logo+'<div><div class="yeti-report-kicker">FLIGHT OPERATIONS · AIRWORTHINESS ASSURANCE</div><h1>DAILY AIRWORTHINESS CHECKLIST</h1><p>Inspection record and flight readiness assessment</p></div><div class="yeti-report-page">PAGE '+page+' / '+total+'</div></header>';
  const rows=sections.filter(s=>s.enabled!==false).sort((a,b)=>a.order-b.order).map(section=>{
   const items=section.items.filter(i=>i.enabled!==false&&!i.archived).sort((a,b)=>a.order-b.order);
   if(!items.length)return '';
   return '<tr class="section-row"><th colspan="5">'+esc(section.title)+'</th></tr>'+items.map(item=>{
    const a=answers[item.id]||{},values=Object.entries(a.values||{}).filter(([,v])=>String(v??'').trim()).map(([k,v])=>k+': '+v).join(' · ');
    return '<tr><td class="serial">'+esc(item.displayId||item.id)+'</td><td><strong>'+esc(item.title)+'</strong>'+(item.criteria?.length?'<div class="criteria">'+item.criteria.map(esc).join('<br>')+'</div>':'')+(values?'<div class="values">'+esc(values)+'</div>':'')+'</td><td><span class="status '+statusClass(a.status)+'">'+esc(a.status||'—')+'</span></td><td>'+esc(a.remarks||'')+'</td><td class="check">'+(a.status==='Pass'?'✓':a.status==='Fail'?'✕':a.status==='Not Available'?'N/A':'')+'</td></tr>';
   }).join('');
  }).join('');
  const trial='<section class="yeti-report-meta">'+meta.map(([k,v])=>'<div><span>'+k+'</span><strong>'+esc(v||'—')+'</strong></div>').join('')+'</section>';
  const summary='<section class="yeti-report-summary"><div><b>'+count+'</b><span>Total checkpoints</span></div><div><b>'+answered+'</b><span>Recorded</span></div><div><b>'+pass+'</b><span>Pass</span></div><div><b>'+fail+'</b><span>Fail</span></div><div><b>'+na+'</b><span>Not Available</span></div></section>';
  const table='<table class="yeti-report-table"><colgroup><col style="width:12%"><col style="width:43%"><col style="width:13%"><col style="width:26%"><col style="width:6%"></colgroup><thead><tr><th>NO.</th><th>INSPECTION CHECKPOINT / ACCEPTANCE CRITERIA</th><th>RESULT</th><th>REMARKS / OBSERVATIONS</th><th>✓</th></tr></thead><tbody>'+rows+'</tbody></table>';
  const sig=answers['9.0']?.signature||'';
  const signature='<section class="yeti-report-signatures"><div><b>CHECKER</b>'+(sig?'<img src="'+sig+'" alt="Checker signature">':'<div class="signature-space"></div>')+'<span>Name / Signature / Date</span></div><div><b>REVIEWER</b><div class="signature-space"></div><span>Name / Signature / Date</span></div></section>';
  const obs=observations?.length?'<section class="yeti-report-observations"><h2>POST-FLIGHT OBSERVATIONS</h2>'+observations.map((o,i)=>'<article><b>Observation '+(i+1)+'</b><p>'+esc(o.text||'')+'</p>'+((photos||[]).filter(p=>p.category==='post-flight'&&p.observationId===o.id).map(p=>'<figure><img src="'+p.data+'" alt="'+esc(p.name)+'"><figcaption>'+esc(p.name)+'</figcaption></figure>').join(''))+'</article>').join('')+'</section>':'';
  const evidence=(photos||[]).filter(p=>(p.category||'daily')==='daily');
  const evidenceHtml=evidence.length?'<section class="yeti-report-evidence"><h2>PHOTO EVIDENCE</h2><div class="evidence-grid">'+evidence.map(p=>'<figure><img src="'+p.data+'" alt="'+esc(p.name)+'"><figcaption><b>'+esc(p.name)+'</b><br>'+esc(p.remarks||'')+'</figcaption></figure>').join('')+'</div></section>':'';
  const body='<div class="yeti-report-document"><div class="yeti-report-page">'+makeHeader(1,1)+trial+summary+table+signature+obs+evidenceHtml+'<footer>CONTROLLED FLIGHT TRIAL RECORD · REVISION '+esc(window.YETI_DAILY_CHECKLIST_STORE?.revision||'—')+'</footer></div></div>';
  host.innerHTML=body;
  const page=host.querySelector('.yeti-report-page');if(page)page.dataset.checkpointCount=String(count);
  host.dispatchEvent(new CustomEvent('yeti:report-rendered',{bubbles:true,detail:{count,answered,pass,fail,na}}));
 }
 window.YETI_DAC_REPORT_RENDERER=Object.freeze({render});
})();
