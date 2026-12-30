const fs=require('fs'),assert=require('assert');
const master=JSON.parse(fs.readFileSync('data/daily-airworthiness-checklist.json','utf8'));
const packagePath='assets/templates/IF_YETI_TD0_FTR_CKT_005/v-76bd0ec023cd-g13/template-package.json';
const source=JSON.parse(fs.readFileSync(packagePath,'utf8'));
assert.strictEqual(master.schemaVersion,1);
assert.strictEqual(master.checklistId,'IF_YETI_TD0_FTR_CKT_005');
assert.strictEqual(master.publication.policy,'preview-and-publish');
assert.strictEqual(master.lifecycle.deletionPolicy,'disable-archive');
assert.strictEqual(master.sections.length,source.sections.length,'All source sections must be retained.');
assert.strictEqual(master.sections.reduce((n,s)=>n+s.checkpoints.length,0),source.sections.reduce((n,s)=>n+s.items.length,0),'All source checkpoints must be retained.');
const ids=new Set();
for(const [si,section] of master.sections.entries()){
 assert(section.id&&section.title,'Every section needs a stable ID and title.');
 assert.strictEqual(section.order,si+1,'Initial section order must match source package.');
 assert.strictEqual(section.enabled,true);
 for(const [ci,item] of section.checkpoints.entries()){
  assert(item.id&&item.displayId&&item.description,'Every checkpoint needs stable identity, display number and description.');
  assert(!ids.has(item.id),'Checkpoint IDs must be unique.');
  ids.add(item.id);
  assert.strictEqual(item.description,source.sections[si].items[ci].title,'Checkpoint descriptions must be migrated without alteration.');
  assert.strictEqual(item.displayId,source.sections[si].items[ci].displayId,'Printed checkpoint numbers must be preserved.');
  assert.strictEqual(item.enabled,true);
  assert.strictEqual(item.archived,false);
  assert.strictEqual(item.order,ci+1);
  assert(Array.isArray(item.acceptanceCriteria));
 }
}
assert.strictEqual(ids.size,63);
console.log('Dynamic Daily Airworthiness master baseline validated: 16 sections, 63 checkpoints, stable IDs and archive lifecycle.');
