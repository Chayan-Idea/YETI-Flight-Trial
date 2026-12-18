const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('js/pdf-overlay-renderer.js','utf8');
const context={window:{}};
vm.runInNewContext(source,context);
const renderer=context.window.YETI_PDF_OVERLAY_RENDERER;
assert(renderer&&typeof renderer.buildPhotoEvidenceLayout==='function','Shared renderer must expose deterministic photo layout planning for regression checks.');
const photos=count=>Array.from({length:count},(_,i)=>({name:'photo-'+(i+1),data:'data:image/png;base64,AA=='}));
const ul={
 sourcePages:2,page:{width:842,height:595},
 rows:{'p001-r0021':[1,514.83]},
 rowGeometry:{heights:{'p001-r0021':18.02}},
 header:{loadingUavNameId:{page:2,x:583,y:43,width:206,height:10}},
 specialFields:{checkerReviewer:{page:2,x:106,y:111.48,width:683,height:47.06}}
};
const ulSeven=renderer.buildPhotoEvidenceLayout(ul,photos(7));
assert.equal(ulSeven.length,2,'Seven photos must form one six-photo grid and one overflow grid.');
assert.equal(ulSeven[0].pageIndex,1,'Loading-Unloading evidence must flow onto the existing second source page when its lower region is available.');
assert.equal(ulSeven[0].photos.length,6,'Each evidence page must contain at most six photos.');
assert.equal(ulSeven[1].pageIndex,2,'Photos beyond six must continue on a newly appended page.');
assert.equal(ulSeven[1].photos.length,1,'The overflow page must contain the remaining photo.');
assert(ulSeven[0].top>158,'Inline evidence must begin below the protected signature region.');
const dac={
 sourcePages:2,page:{width:842,height:595},
 rows:{'p002-r0063':[2,404.56]},
 rowGeometry:{heights:{'p002-r0063':9.7}},
 specialFields:{checkerReviewer:{page:2,x:107.22,y:424.32,width:682.8,height:48.3}}
};
const dacOne=renderer.buildPhotoEvidenceLayout(dac,photos(1));
assert.equal(dacOne.length,1);
assert.equal(dacOne[0].pageIndex,2,'DAC evidence must append a new page when the existing final page has insufficient safe space.');
assert.equal(dacOne[0].top,28,'Appended evidence pages must use the standard safe top margin.');
const ulSix=renderer.buildPhotoEvidenceLayout(ul,photos(6));
assert.equal(ulSix.length,1);
assert.equal(ulSix[0].photos.length,6);
console.log('PASS: shared 2x3 photo layout planner respects checklist end, signature keep-out zones, six-photo capacity and overflow pages.');
