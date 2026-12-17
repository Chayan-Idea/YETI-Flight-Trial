const fs=require('fs'),assert=require('assert');
const source=fs.readFileSync('js/flight-preparation.js','utf8');
const helper=source.split('\\n').find(line=>line.startsWith('function isItemRecorded('));
assert(helper,'Daily Airworthiness must define the shared recorded-checkpoint predicate.');
const body=helper.slice(helper.indexOf('{')+1,helper.lastIndexOf('}'));
function recorded(answer){const predicate=new Function('answers','return function(item){'+body+'}')(answer?{'1.1':answer}:{});return predicate({id:'1.1'});}
for(const [label,answer,expected] of [
 ['untouched checkpoint',null,false],['Pass status',{status:'Pass'},true],['Fail status',{status:'Fail'},true],['N/A status',{status:'Not Available'},true],
 ['text value',{values:{weight:'512'}},true],['text remarks',{remarks:'Verified'},true],
 ['blank text',{values:{weight:'  '},remarks:'  '},false],['mixed values',{values:{weight:'',cg:'  ',notes:'OK'}},true]
]) assert.strictEqual(recorded(answer),expected,label+' should map to recorded counter correctly.');
assert(source.includes('let n=s.items.filter(isItemRecorded).length;'),'Section header must count any recorded field.');
assert(source.includes('const recorded=sec.items.filter(isItemRecorded).length;'),'Live section counter must use the shared predicate.');
assert(source.includes('saveChecklistState();refreshDailyChecklistCounters();scheduleLivePdfPreview(false)'),'Typing in a text field must refresh counters immediately.');
assert(source.includes("saveChecklistState();scheduleLivePdfPreview(t.dataset.k==='status');refreshDailyChecklistCounters()"),'Changing a field must refresh counters immediately.');
console.log('Daily Airworthiness text-input and section-record-counter checks passed.');
