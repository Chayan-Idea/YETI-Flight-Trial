const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8');
const js=fs.readFileSync('js/flight-preparation.js','utf8');
const nav=html.slice(html.indexOf('id="checklistSidebar"'),html.indexOf('</nav>',html.indexOf('id="checklistSidebar"')));
const ids=['flightTrialPreparationSopTab','loadingTabBtn','dailyTabBtn','flightTrialInputTabBtn'];
const positions=ids.map(id=>nav.indexOf('id="'+id+'"'));
assert(positions.every(x=>x>=0),'All four checklist tabs must exist.');
assert(positions.every((x,i)=>i===0||x>positions[i-1]),'Checklist tabs must remain ordered 01A through 01D.');
assert(nav.includes('01D')&&nav.includes('Flight Trial Inspection &amp; Observation Record'));
assert(html.includes('id="flightTrialInputPanel"')&&html.includes('aria-labelledby="flightTrialInputHeading"'));
assert(js.includes("trialInput=which==='trialInput'"));
assert(js.includes("$('flightTrialInputPanel').hidden=!trialInput"));
assert(js.includes("$('flightTrialInputTabBtn').addEventListener('click',()=>setChecklistTab('trialInput'))"));
assert(js.includes("'trialInput'].includes(savedChecklistTab)"));
console.log('Flight Trial Input 01D tab and panel integration checks passed.');

assert(nav.includes('Flight Trial Inspection &amp; Observation Record'));
