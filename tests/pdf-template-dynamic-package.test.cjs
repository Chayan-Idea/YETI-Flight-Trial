const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const sandbox={window:{},console,Map,JSON,Object,Number,Array,String,Error,Math};
sandbox.window.YETI_DAILY_AIRWORTHINESS_PDF_MANIFEST={templateId:'legacy',version:'3',sourcePages:1,page:{width:612,height:792},rows:{'old.1':[1,100]}};
sandbox.window.YETI_DAILY_AIRWORTHINESS_TEMPLATE=[{title:'Legacy',items:[{id:'old.1',title:'Legacy checkpoint',criteria:[]}]}];
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('js/pdf-template-manager.js','utf8'),sandbox);
vm.runInContext(fs.readFileSync('js/pdf-template-package-loader.js','utf8'),sandbox);
vm.runInContext(fs.readFileSync('js/pdf-coordinate-mapper.js','utf8'),sandbox);
const appSource=fs.readFileSync('js/flight-preparation.js','utf8');
const staticTemplate=fs.readFileSync('js/daily-airworthiness-template.js','utf8');
const activeManifest=fs.readFileSync('js/daily-airworthiness-pdf-manifest.js','utf8');
assert(!appSource.includes('const BASE=['),'Runtime must not carry a hardcoded checklist baseline.');
assert(staticTemplate.includes('YETI_DAILY_AIRWORTHINESS_TEMPLATE=[]'),'Static checklist schema must remain empty.');
assert(activeManifest.includes('YETI_DAILY_AIRWORTHINESS_PDF_MANIFEST=null'),'Manifest must not retain previous checkpoint geometry.');
const sections=[{title:'New PDF Section',items:Array.from({length:64},(_,i)=>({id:(i+1)+'.1',title:'Checkpoint '+(i+1),criteria:[]}))}];
const rows=Object.fromEntries(sections[0].items.map((item,i)=>[item.id,[Math.floor(i/24)+1,80+(i%24)*12]]));
const pkg={packageVersion:1,activation:{status:'approved'},document:{templateId:'IF_YETI_TD0_FTR_CKT_005',version:'v-dynamic',pageCount:3,pageWidth:612,pageHeight:792},
 sourcePdf:{path:'assets/templates/new.pdf',sha256:'a'.repeat(64)},
 template:{templateId:'IF_YETI_TD0_FTR_CKT_005',version:'v-dynamic',sourcePages:3,page:{width:612,height:792},rows,rowGeometry:{heights:{}},columns:{passCenterX:500,failCenterX:530,notAvailableCenterX:560,remarksLeft:590,remarksRight:612},signatureMode:'append-signature-page'},sections};
sections[0].items[0].valueFields=[{key:'totalWeight',label:'UAV Total Weight',type:'number'}];
pkg.template.fieldBoxes={totalWeight:{page:1,x:300,y:100,width:200,height:12}};
const validation=sandbox.window.YETI_PDF_TEMPLATE_PACKAGE.validatePackage(pkg);
assert.equal(validation.dynamicFieldCount,1);
const broken=JSON.parse(JSON.stringify(pkg));delete broken.template.fieldBoxes.totalWeight;
const brokenValidation=sandbox.window.YETI_PDF_TEMPLATE_PACKAGE.validatePackage(broken);
assert.equal(brokenValidation.valid,false,'A dynamic field without a verified PDF cell must be rejected.');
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

// Mixed-size and rotated source pages publish in web-checklist fallback mode.
// They retain their exact source PDF preview but deliberately carry no guessed
// overlay coordinates.
const fallbackPkg={
 packageVersion:1,activation:{status:'approved'},
 document:{templateId:'IF_YETI_TD0_FTR_CKT_005',version:'v-fallback',pageCount:2,pageWidth:612,pageHeight:792,
  pageGeometries:[{page:1,width:612,height:792,rotation:0},{page:2,width:842,height:595,rotation:90}]},
 sourcePdf:{path:'assets/templates/fallback.pdf',sha256:'b'.repeat(64)},
 template:{templateId:'IF_YETI_TD0_FTR_CKT_005',version:'v-fallback',sourcePages:2,mappingMode:'web-checklist-fallback',
  page:{width:612,height:792},pageGeometries:[{page:1,width:612,height:792,rotation:0},{page:2,width:842,height:595,rotation:90}],
  rows:{},rowGeometry:{heights:{}},columns:{},header:{},fieldBoxes:{},specialFields:{},signatureMode:'append-signature-page'},
 sections:[{title:'Mixed layout',items:[{id:'p001-r0001',displayId:'1.1',title:'Safe fallback item',criteria:[]}]}]
};
const fallbackValidation=sandbox.window.YETI_PDF_TEMPLATE_PACKAGE.validatePackage(fallbackPkg);
assert.equal(fallbackValidation.valid,true,fallbackValidation.errors.join(' '));
const fallbackRegistration=sandbox.window.YETI_PDF_TEMPLATE_MANAGER.register(fallbackPkg.template,fallbackPkg.sections);
assert.equal(fallbackRegistration.validation.valid,true,fallbackRegistration.validation.errors.join(' '));
const pageTwoBounds=sandbox.window.YETI_PDF_COORDINATE_MAPPER.getRowCellBounds({
 page:{width:612,height:792},pageGeometries:fallbackPkg.template.pageGeometries,
 rows:{'row-p2':[2,100]},rowGeometry:{heights:{'row-p2':10}}
},'row-p2');
assert.equal(pageTwoBounds.width,842);
console.log('Dynamic PDF package loader supports 64 checkpoints, mixed-page geometry and safe web-checklist fallback.');
