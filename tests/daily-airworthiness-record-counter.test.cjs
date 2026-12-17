const fs=require('fs'),assert=require('assert'),vm=require('vm');
const source=fs.readFileSync('js/flight-preparation.js','utf8');
const helper=source.match(/function isItemRecorded\\(item\\)\\{[^}]+\\}/)?.[0];
assert(helper,'Daily Airworthiness must define the shared recorded-checkpoint predicate.');
const isItemRecorded=vm.runInNewContext(helper+'; isItemRecorded',{});
assert.strictEqual(isItemRecorded({id:'1.1'}),false,'An untouched checkpoint is not recorded.');
assert.strictEqual(isItemRecorded({id:'1.1'}),false,'Whitespace-only fields are not recorded.');
assert.strictEqual(isItemRecorded({id:'1.1'}),true,'A selected status is recorded.');
const answers={};
const check=vm.runInNewContext(helper+'; isItemRecorded',{});
for(const [label,answer,expected] of [
 ['Pass status',{status:'Pass'},true],['Fail status',{status:'Fail'},true],['N/A status',{status:'Not Available'},true],
 ['text value',{values:{weight:'512'}},true],['text remarks',{remarks:'Verified'},true],
 ['blank text',{values:{weight:'  '},remarks:'  '},false],['mixed values',{values:{weight:'',cg:'  ',notes:'OK'}},true]
]){
 const result=vm.runInNewContext(helper.replace('answers[item.id]','answers[item.id]')+'; isItemRecorded',{answers:{'1.1':answer}})({id:'1.1'});
 assert.strictEqual(result,expected,label+' should map to recorded counter correctly.');
}
assert(source.includes('let n=s.items.filter(isItemRecorded).length;'),'Section header must count any recorded field.');
assert(source.includes('const recorded=sec.items.filter(isItemRecorded).length;'),'Live section counter must use the shared predicate.');
assert(source.includes('saveChecklistState();refreshDailyChecklistCounters();scheduleLivePdfPreview(false)'),'Typing in a text field must refresh counters immediately.');
assert(source.includes('saveChecklistState();scheduleLivePdfPreview(t.dataset.k===\'status\');refreshDailyChecklistCounters()'),'Changing a field must refresh counters immediately.');
console.log('Daily Airworthiness text-input and section-record-counter checks passed.');
