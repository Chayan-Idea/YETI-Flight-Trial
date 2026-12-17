const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const sandbox={window:{},console,Map,JSON,Object,Number,Array,String,Error,Math};
sandbox.window.YETI_DAILY_AIRWORTHINESS_PDF_MANIFEST={templateId:'legacy',version:'3',sourcePages:1,page:{width:612,height:792},rows:{'old.1':[1,100]}};
sandbox.window.YETI_DAILY_AIRWORTHINESS_TEMPLATE=[{title:'Legacy',items:[{id:'old.1',title:'Legacy checkpoint',criteria:[]}]}];
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('js/pdf-template-manager.js','utf8'),sandbox);
vm.runInContext(fs.readFileSync('js/pdf-template-package-loader.js','utf8'),sandbox);
vm.runInContext(fs.readFileSync('js/pdf-coordinate-mapper.js','utf8'),sandbox);
const sections=[{title:'New PDF Section',items:Array.from({length:64},(_,i)=>({id:(i+1)+'.1',title:'Checkpoint '+(i+1),criteria:[]}))}];
const rows=Object.fromEntries(sections[0].items.map((item,i)=>[item.id,[Math.floor(i/24)+1,80+(i%24)*12]]));
const pkg={packageVersion:1,activation:{status:'approved'},document:{templateId:'IF_YETI_TD0_FTR_CKT_005',version:'v-dynamic',pageCount:3,pageWidth:612,pageHeight:792},
 sourcePdf:{path:'assets/templates/new.pdf',sha256:'a'.repeat(64)},
 template:{templateId:'IF_YETI_TD0_FTR_CKT_005',version:'v-dynamic',sourcePages:3,page:{width:612,height:792},rows,rowGeometry:{heights:{}},columns:{},signatureMode:'append-signature-page'},sections};
const validation=sandbox.window.YETI_PDF_TEMPLATE_PACKAGE.validatePackage(pkg);
assert.equal(validation.valid,true,validation.errors.join(' '));
assert.equal(validation.checkpointCount,64);
const anchors=sandbox.window.YETI_PDF_COORDINATE_MAPPER.getCheckpointAnchors({page:{width:612,height:792},rows:{'1.1':[1,100]},columns:{}},'1.1');
assert.equal(anchors.pass,null);
assert.equal(anchors.remarksBounds,null);
const template={...pkg.template};
const registration=sandbox.window.YETI_PDF_TEMPLATE_MANAGER.register(template,sections);
assert.equal(registration.validation.valid,true,registration.validation.errors.join(' '));
assert.equal(registration.validation.checkpointCount,64);
assert.equal(sandbox.window.YETI_PDF_TEMPLATE_MANAGER.activate(registration,true).template.checklistSections[0].items.length,64);
console.log('Dynamic PDF package loader and template manager accept 64 checkpoints without legacy columns or profile dependencies.');
