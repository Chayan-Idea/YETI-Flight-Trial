/* Original-PDF renderer with shared live overlays for preview and export. */
(function(root){
 'use strict';
 let pdfJsPromise=null,pdfJsLibrary=null,pdfLibPromise=null,previewZoom=1,pdfJsWorkerUrl='';
  // Preview cancellation is scoped per container so one checklist cannot cancel the other.
  const previewRevisions=new WeakMap();
  function advancePreviewRevision(container){if(!container||typeof container!=='object')return 0;const next=(previewRevisions.get(container)||0)+1;previewRevisions.set(container,next);return next;}
  function isCurrentPreview(container,revision){return !!container&&previewRevisions.get(container)===revision;}
  const MIN_PREVIEW_ZOOM=.75,MAX_PREVIEW_ZOOM=3;
  function clampZoom(value){return Math.min(MAX_PREVIEW_ZOOM,Math.max(MIN_PREVIEW_ZOOM,Number(value)||1))}
  function applyPreviewZoom(container){
   const stage=container?.querySelector('.yeti-pdf-preview-stage');if(!stage)return;
   stage.style.zoom=String(previewZoom);container.dataset.previewZoom=String(previewZoom);
   const label=container.closest('.preview-panel')?.querySelector('.pdf-zoom-level')||document.getElementById('pdfPreviewZoomLevel');if(label)label.textContent=Math.round(previewZoom*100)+'%';
  }
  function zoomAround(container,value,clientX,clientY){
   if(!container)return previewZoom;
   const rect=container.getBoundingClientRect(),old=previewZoom;
   const localX=Number.isFinite(clientX)?clientX-rect.left:container.clientWidth/2;
   const localY=Number.isFinite(clientY)?clientY-rect.top:container.clientHeight/2;
   const focalX=(container.scrollLeft+localX)/old,focalY=(container.scrollTop+localY)/old;
   previewZoom=clampZoom(value);applyPreviewZoom(container);
   container.scrollLeft=Math.max(0,focalX*previewZoom-localX);
   container.scrollTop=Math.max(0,focalY*previewZoom-localY);
   return previewZoom;
  }
  function bindTouchZoom(container){
   if(!container||container.dataset.touchZoomBound==='1')return;container.dataset.touchZoomBound='1';container.style.touchAction='none';
   const pointers=new Map();let gesture=null;
   const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
   const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
   const point=e=>({x:e.clientX,y:e.clientY});
   container.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    try{container.setPointerCapture?.(e.pointerId)}catch(_error){}
    pointers.set(e.pointerId,point(e));const pts=[...pointers.values()];
    if(pts.length===1){gesture={type:'pan',x:pts[0].x,y:pts[0].y,left:container.scrollLeft,top:container.scrollTop};container.classList.add('pdf-pan-active')}
    else if(pts.length===2){const center=mid(pts[0],pts[1]),rect=container.getBoundingClientRect();gesture={type:'pinch',distance:Math.max(1,dist(pts[0],pts[1])),zoom:previewZoom,midX:center.x,midY:center.y,focalX:(container.scrollLeft+center.x-rect.left)/previewZoom,focalY:(container.scrollTop+center.y-rect.top)/previewZoom};container.classList.remove('pdf-pan-active')}
    e.preventDefault();
   });
   container.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,point(e));const pts=[...pointers.values()];
    if(pts.length>=2&&gesture?.type==='pinch'){
     const center=mid(pts[0],pts[1]),rect=container.getBoundingClientRect();
     previewZoom=clampZoom(gesture.zoom*dist(pts[0],pts[1])/gesture.distance);applyPreviewZoom(container);
     container.scrollLeft=Math.max(0,gesture.focalX*previewZoom-(center.x-rect.left));
     container.scrollTop=Math.max(0,gesture.focalY*previewZoom-(center.y-rect.top));e.preventDefault();
    }else if(pts.length===1&&gesture?.type==='pan'){
     container.scrollLeft=gesture.left-(pts[0].x-gesture.x);container.scrollTop=gesture.top-(pts[0].y-gesture.y);e.preventDefault();
    }
   });
   const finish=e=>{pointers.delete(e.pointerId);if(pointers.size===0){gesture=null;container.classList.remove('pdf-pan-active')}else if(pointers.size===1){const p=[...pointers.values()][0];gesture={type:'pan',x:p.x,y:p.y,left:container.scrollLeft,top:container.scrollTop};}};
   container.addEventListener('pointerup',finish);container.addEventListener('pointercancel',finish);container.addEventListener('lostpointercapture',finish);
  }
  function setPreviewZoom(container,value,anchorX,anchorY){return zoomAround(container,value,anchorX,anchorY)}
  function getPreviewZoom(){return previewZoom}
 function pdfRuntimeError(code,message,cause){
  const error=new Error(message);error.code=code;if(cause)error.cause=cause;return error;
 }
 function withTimeout(promise,milliseconds,code,label){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(pdfRuntimeError(code,label+' exceeded '+Math.round(milliseconds/1000)+' seconds.')),milliseconds)})]).finally(()=>clearTimeout(timer));
 }
 async function loadLocalScript(path,test,label){
  if(test())return;
  const url=new URL(path,document.baseURI).href;
  await new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src=url;script.async=true;script.dataset.yetiPdfRuntime=label;
   let settled=false;
   const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);if(error){script.remove();reject(error)}else resolve()};
   const timer=setTimeout(()=>finish(pdfRuntimeError('PDF_RUNTIME_ASSET_TIMEOUT',label+' did not load from the same-origin asset '+path+'.')),15000);
   script.onload=()=>test()?finish():finish(pdfRuntimeError('PDF_RUNTIME_API_MISSING',label+' loaded but its expected browser API was not registered.'));
   script.onerror=()=>finish(pdfRuntimeError('PDF_RUNTIME_ASSET_LOAD_FAILED','Could not load '+label+' from '+path+'. Check the GitHub Pages asset response and service-worker cache.'));
   document.head.appendChild(script);
  });
  if(!test())throw pdfRuntimeError('PDF_RUNTIME_API_MISSING',label+' is unavailable after loading '+path+'.');
 }
 async function loadIsolatedPdfJs(){
  const existingDescriptor=Object.getOwnPropertyDescriptor(root,'pdfjsLib');
  const existingLibrary=root.pdfjsLib;
  if(existingLibrary&&existingLibrary.version==='3.11.174'){
   const workerUrl=new URL('./vendor/pdf-runtime/pdf.worker.min.js',document.baseURI);
   if(workerUrl.origin!==root.location.origin)throw pdfRuntimeError('PDFJS_WORKER_ORIGIN_MISMATCH','PDF.js worker must be served from the YETI application origin.');
   existingLibrary.GlobalWorkerOptions.workerSrc=workerUrl.href;
   existingLibrary.GlobalWorkerOptions.workerPort=null;
   pdfJsWorkerUrl=workerUrl.href;
   pdfJsLibrary=existingLibrary;
   return existingLibrary;
  }
  const url=new URL('./vendor/pdf-runtime/pdf.min.js',document.baseURI);
  if(url.origin!==root.location.origin)throw pdfRuntimeError('PDFJS_LIBRARY_ORIGIN_MISMATCH','PDF.js library must be served from the YETI application origin.');
  let timer=null,script=null,isolatedLibrary=null,loadError=null;
  try{
   try{delete root.pdfjsLib}catch(_deleteError){}
   root.pdfjsLib=undefined;
   await new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(error)=>{if(settled)return;settled=true;if(timer!==null)clearTimeout(timer);if(error)reject(error);else resolve()};
    timer=setTimeout(()=>finish(pdfRuntimeError('PDF_RUNTIME_ASSET_TIMEOUT','PDF.js 3.11.174 did not load from the same-origin local asset.')),15000);
    script=document.createElement('script');
    script.src=url.href;script.async=true;script.dataset.yetiPdfRuntime='daily-airworthiness-pdfjs-3.11.174';
    script.onload=()=>finish();
    script.onerror=()=>finish(pdfRuntimeError('PDF_RUNTIME_ASSET_LOAD_FAILED','Could not load PDF.js 3.11.174 from '+url.pathname+'.'));
    document.head.appendChild(script);
   });
   isolatedLibrary=root.pdfjsLib;
   if(!isolatedLibrary||isolatedLibrary.version!=='3.11.174')throw pdfRuntimeError('PDFJS_VERSION_MISMATCH','The locally loaded Daily Airworthiness PDF.js runtime must be 3.11.174; received '+(isolatedLibrary?.version||'no registered version')+'.');
  }catch(error){loadError=error}
  finally{
   if(existingDescriptor)Object.defineProperty(root,'pdfjsLib',existingDescriptor);
   else{try{delete root.pdfjsLib}catch(_restoreError){root.pdfjsLib=existingLibrary}}
  }
  if(loadError){script?.remove();throw loadError}
  const workerUrl=new URL('./vendor/pdf-runtime/pdf.worker.min.js',document.baseURI);
  if(workerUrl.origin!==root.location.origin)throw pdfRuntimeError('PDFJS_WORKER_ORIGIN_MISMATCH','PDF.js worker must be served from the YETI application origin.');
  isolatedLibrary.GlobalWorkerOptions.workerSrc=workerUrl.href;
  isolatedLibrary.GlobalWorkerOptions.workerPort=null;
  pdfJsWorkerUrl=workerUrl.href;
  pdfJsLibrary=isolatedLibrary;
  return isolatedLibrary;
 }
 async function libraries(){
  if(!pdfJsPromise)pdfJsPromise=loadIsolatedPdfJs().catch(error=>{pdfJsPromise=null;throw error});
  if(!pdfLibPromise)pdfLibPromise=loadLocalScript('./vendor/pdf-runtime/pdf-lib.min.js',()=>!!root.PDFLib&&!!root.PDFLib.PDFDocument,'pdf-lib 1.17.1').then(()=>root.PDFLib).catch(error=>{pdfLibPromise=null;throw error});
  try{return await Promise.all([pdfJsPromise,pdfLibPromise])}
  catch(error){throw pdfRuntimeError(error.code||'PDF_RUNTIME_LOAD_FAILED','The locally hosted Daily Airworthiness PDF runtime could not be initialized. '+error.message,error)}
 }
 async function openPdfDocument(pdfjs,pdfBytes){
  if(!(pdfBytes instanceof ArrayBuffer)&&!ArrayBuffer.isView(pdfBytes))throw pdfRuntimeError('PDF_SOURCE_BYTES_INVALID','The approved PDF source did not provide readable binary data.');
  const bytes=pdfBytes instanceof ArrayBuffer?new Uint8Array(pdfBytes.slice(0)):new Uint8Array(pdfBytes.buffer.slice(pdfBytes.byteOffset,pdfBytes.byteOffset+pdfBytes.byteLength));
  if(bytes.length<100||new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw pdfRuntimeError('PDF_SOURCE_HEADER_INVALID','The approved source asset does not begin with a valid PDF header.');
  let task=null;
  try{
   task=pdfjs.getDocument({data:bytes.slice(),isEvalSupported:false,useWorkerFetch:false});
   return await withTimeout(task.promise,30000,'PDF_DOCUMENT_LOAD_TIMEOUT','PDF document parsing');
  }catch(workerError){
   try{await task?.destroy?.()}catch(_cleanupError){}
   // Controlled fallback: render on the main thread only if the same-origin worker cannot start.
   try{
    const fallback=pdfjs.getDocument({data:bytes.slice(),disableWorker:true,isEvalSupported:false,useWorkerFetch:false});
    return await withTimeout(fallback.promise,30000,'PDF_DOCUMENT_LOAD_TIMEOUT','PDF document parsing without a worker');
   }catch(fallbackError){
    throw pdfRuntimeError('PDF_DOCUMENT_LOAD_FAILED','PDF.js could not decode the approved source PDF. Worker attempt: '+workerError.message+'; main-thread fallback: '+fallbackError.message,fallbackError);
   }
  }
 }
 function dataBytes(data){const raw=String(data||'').split(',')[1];if(!raw)throw new Error('Invalid image data.');const binary=atob(raw),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return bytes}
 function mimeOf(data){return /^data:image\/jpe?g/i.test(data)?'jpg':/^data:image\/png/i.test(data)?'png':null}
 function safePhotos(photos){/* Scope is owned by the checklist caller: DAC passes daily-only photos; Loading-Unloading passes loading-only photos. The shared renderer must not silently discard a valid non-DAC evidence category. */return (Array.isArray(photos)?photos:[]).filter(p=>p&&typeof p.data==='string'&&mimeOf(p.data))}
 function signatureBox(manifest){return manifest?.specialFields?.checkerReviewer||null}
 const STATUS_STYLE={Pass:{label:'PASS',fill:'#16834a',width:20},Fail:{label:'FAIL',fill:'#b42332',width:20},'Not Available':{label:'N/A',fill:'#737373',width:29}};
 const VALUE_LABELS={totalWeight:'UAV Weight',cgX:'CG X',cgY:'CG Y',cgZ:'CG Z',setupDescription:'Setup',lvVoltage:'LV V',hvPreInstallVoltage:'HV Pre-install V'};
 function rowValueText(a,id,m){return Object.entries(a?.values||{}).filter(([k,v])=>!m?.fieldBoxes?.[k]&&!m?.specialFields?.[k]&&!(k==='minCellVoltage'&&m?.specialFields?.minimumCellVoltage)&&v!==''&&v!==null&&v!==undefined).map(([k,v])=>(VALUE_LABELS[k]||k)+': '+String(v)).join(' | ')}
 function answerRemark(a,id,m){return [a?.remarks,rowValueText(a,id,m)].filter(Boolean).join(' | ')}
 function fitSingleLine(text,maxWidth,baseSize,measure,minSize){let value=String(text),size=baseSize;while(size>minSize&&measure(value,size)>maxWidth)size=Math.max(minSize,size-.25);if(measure(value,size)>maxWidth){const suffix='…';while(value.length&&measure(value+suffix,size)>maxWidth)value=value.slice(0,-1);value=value?value+suffix:suffix}return {text:value,size}}
 function centeredTextPlacement(bounds,scaleX,scaleY){if(!bounds||![bounds.x,bounds.y,bounds.width,bounds.height].every(Number.isFinite)||bounds.width<=0||bounds.height<=0)return null;const padding=Math.min(3,Math.max(1.5,bounds.width*.035));return {x:(bounds.x+bounds.width/2)*scaleX,y:(bounds.y+bounds.height/2)*scaleY,maxWidth:Math.max(1,(bounds.width-padding*2)*scaleX),padding};}
 function drawCenteredCellPreview(ctx,bounds,value,scaleX,scaleY,baseSize=5.5,minSize=3.4){
  if(value===undefined||value===null||String(value)==='')return;
  const p=centeredTextPlacement(bounds,scaleX,scaleY);if(!p)return;
  const fit=fitSingleLine(String(value),p.maxWidth,baseSize*scaleY,(v,size)=>{ctx.font=size+'px Arial';return ctx.measureText(v).width},minSize*scaleY);
  ctx.save();ctx.font=fit.size+'px Arial';ctx.fillStyle='#111';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(fit.text,p.x,p.y,p.maxWidth);ctx.restore();
 }
 function drawCenteredCellExport(page,bounds,value,scaleX,scaleY,PDFLib,regular,baseSize=5.5,minSize=3.4){
  if(value===undefined||value===null||String(value)==='')return;
  const p=centeredTextPlacement(bounds,scaleX,scaleY);if(!p)return;
  const fit=fitSingleLine(String(value),p.maxWidth,baseSize*scaleY,(v,size)=>regular.widthOfTextAtSize(v,size),minSize*scaleY);
  const width=regular.widthOfTextAtSize(fit.text,fit.size);
  page.drawText(fit.text,{x:p.x-width/2,y:page.getHeight()-p.y-regular.heightAtSize(fit.size)/2,size:fit.size,font:regular,color:PDFLib.rgb(.05,.05,.05),maxWidth:p.maxWidth});
 }

 function wrapCellText(value,maxWidth,maxLines,measure,baseSize,minSize){
  const paragraphs=String(value??'').replace(/\r/g,'').split('\n'),lines=[];
  let size=baseSize;
  const build=currentSize=>{
   const output=[];
   for(const paragraph of paragraphs){
    const words=paragraph.split(/\s+/).filter(Boolean);let line='';
    if(!words.length){output.push('');continue}
    for(const word of words){
     const next=line?line+' '+word:word;
     if(line&&measure(next,currentSize)>maxWidth){output.push(line);line=word}else line=next;
    }
    if(line)output.push(line);
   }
   return output;
  };
  let result=build(size);
  while(size>minSize&&(result.length>maxLines||result.some(line=>measure(line,size)>maxWidth))){
   size=Math.max(minSize,size-.25);result=build(size);
  }
  if(result.length>maxLines){result=result.slice(0,maxLines);const last=result[maxLines-1]||'';let clipped=last;while(clipped&&measure(clipped+'…',size)>maxWidth)clipped=clipped.slice(0,-1);result[maxLines-1]=clipped+'…'}
  return {lines:result,size};
 }
 function drawSpecialTextPreview(ctx,bounds,value,scaleX,scaleY){
  if(!bounds||value===undefined||value===null||String(value)==='')return;
  const pad=2,width=Math.max(1,(bounds.width-pad*2)*scaleX),height=Math.max(1,(bounds.height-pad*2)*scaleY);
  const centerX=(bounds.x+bounds.width/2)*scaleX,top=(bounds.y+pad)*scaleY;
  const base=4.8*scaleY,lineHeight=5.5*scaleY,maxLines=Math.max(1,Math.floor(height/lineHeight));
  const layout=wrapCellText(value,width,maxLines,(text,size)=>{ctx.font=size+'px Arial';return ctx.measureText(text).width},base,3.2*scaleY);
  const blockHeight=layout.lines.length*lineHeight,startY=top+Math.max(0,(height-blockHeight)/2);
  ctx.save();ctx.font=layout.size+'px Arial';ctx.fillStyle='#111';ctx.textAlign='center';ctx.textBaseline='top';
  layout.lines.forEach((line,index)=>ctx.fillText(line,centerX,startY+index*lineHeight,width));ctx.restore();
 }
 function drawSpecialTextExport(page,bounds,value,scaleX,scaleY,PDFLib,regular){
  if(!bounds||value===undefined||value===null||String(value)==='')return;
  const pad=2,width=Math.max(1,(bounds.width-pad*2)*scaleX),height=Math.max(1,(bounds.height-pad*2)*scaleY);
  const centerX=(bounds.x+bounds.width/2)*scaleX,top=(bounds.y+pad)*scaleY;
  const base=4.8*scaleY,lineHeight=5.5*scaleY,maxLines=Math.max(1,Math.floor(height/lineHeight));
  const layout=wrapCellText(value,width,maxLines,(text,size)=>regular.widthOfTextAtSize(text,size),base,3.2*scaleY);
  const blockHeight=layout.lines.length*lineHeight,startY=top+Math.max(0,(height-blockHeight)/2),size=layout.size;
  layout.lines.forEach((line,index)=>{const textWidth=regular.widthOfTextAtSize(line,size);page.drawText(line,{x:centerX-textWidth/2,y:page.getHeight()-(startY+index*lineHeight)-regular.heightAtSize(size),size,font:regular,color:PDFLib.rgb(.05,.05,.05),maxWidth:width});});
 }
 function drawLivePreview(ctx,m,answers,trial,scaleX,scaleY,pageIndex){
  const c=m?.columns||{},mapper=root.YETI_PDF_COORDINATE_MAPPER;
  for(const [id,a] of Object.entries(answers||{})){
   if(!a||id==='9.0')continue;
   const anchors=mapper?.getCheckpointAnchors(m,id);if(!anchors||anchors.page!==pageIndex)continue;
   const centerY=anchors.row.centerY,st=STATUS_STYLE[a.status];
   if(st){
    const anchor=a.status==='Pass'?anchors.pass:a.status==='Fail'?anchors.fail:a.status==='Not Available'?anchors.notAvailable:null;
    if(anchor){const w=st.width*scaleX,h=6.7*scaleY,x=(anchor.x-st.width/2)*scaleX,y=(centerY-3.35)*scaleY;
     ctx.save();ctx.fillStyle=st.fill;ctx.fillRect(x,y,w,h);ctx.fillStyle='#fff';ctx.font='bold '+(a.status==='Not Available'?3.7:4.7)*scaleY+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(st.label,x+w/2,y+h/2,w-2);ctx.restore();
    }
   }
   const remark=answerRemark(a,id,m);
   if(remark&&Number.isFinite(c.remarksLeft)&&Number.isFinite(c.remarksRight)){
    drawCenteredCellPreview(ctx,anchors.remarksBounds,remark,scaleX,scaleY,4.5,3.4);
   }
   for(const [key,value] of Object.entries(a.values||{})){
    const b=m?.fieldBoxes?.[key]||m?.specialFields?.[key]||(key==='minCellVoltage'?m?.specialFields?.minimumCellVoltage:null);
    if(b&&b.page===pageIndex&&value!==''&&value!==null&&value!==undefined)drawCenteredCellPreview(ctx,b,value,scaleX,scaleY,5.5,3.4);
   }
  }
  const otherDetails=m?.specialFields?.otherDetails;if(otherDetails?.page===pageIndex)drawSpecialTextPreview(ctx,otherDetails,answers?.['9.0']?.remarks,scaleX,scaleY);
  const h=[...Object.entries(m?.header||{}),...(m?.headerPages||[]).flatMap(group=>Object.entries(group.fields||{}))],meta={trialPhase:trial?.phase,trialStage:trial?.stage,flightPlace:trial?.place,flightDate:trial?.date,...(trial||{})};
  for(const [key,b] of h){const value=meta[key];if(b&&Number(b.page)===pageIndex&&value)drawCenteredCellPreview(ctx,b,value,scaleX,scaleY,5.5,3.4);}
  const continuation=m?.specialFields?.continuationDetails;
  if(continuation&&Number(continuation.page)===pageIndex)drawContinuationDetailsPreview(ctx,continuation,trial,scaleX,scaleY);
 }
 function continuationDetailRows(trial){
  return [
   {label:'UAV Name / ID',value:trial?.loadingUavNameId||'',column:0,row:0},
   {label:'Loading Date',value:trial?.loadingDate||'',column:1,row:0},
   {label:'Loading From',value:trial?.loadingFrom||'',column:0,row:1},
   {label:'Unloading Date',value:trial?.unloadingDate||'',column:1,row:1},
   {label:'Unloading At',value:trial?.unloadingAt||'',column:0,row:2}
  ];
 }
 function drawContinuationDetailsPreview(ctx,box,trial,scaleX,scaleY){
  const x=Number(box.x)||0,y=Number(box.y)||0,w=Number(box.width)||0;
  if(!(w>0))return;
  ctx.save();ctx.fillStyle='#111';ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.font='bold '+(8*scaleY)+'px Arial';
  ctx.fillText('UAV IDENTIFICATION & LOADING / UNLOADING DETAILS',(x+5)*scaleX,(y+11)*scaleY,w*scaleX-10*scaleX);
  const colWidth=(w-20)/2;
  for(const item of continuationDetailRows(trial)){
   if(!item.value)continue;
   const left=x+5+item.column*(colWidth+10),top=y+29+item.row*20;
   const fit=fitSingleLine(item.label+': '+String(item.value),colWidth*scaleX,7.2*scaleY,(v,size)=>{ctx.font='7.2px Arial';ctx.font=size+'px Arial';return ctx.measureText(v).width},5.2*scaleY);
   ctx.font=fit.size+'px Arial';ctx.fillText(fit.text,left*scaleX,top*scaleY,colWidth*scaleX);
  }
  ctx.restore();
 }
 function drawLiveExport(doc,m,answers,trial,PDFLib,bold,regular){
  const pages=doc.getPages(),c=m?.columns||{},baseW=m?.page?.width||pages[0]?.getWidth()||1,baseH=m?.page?.height||pages[0]?.getHeight()||1,mapper=root.YETI_PDF_COORDINATE_MAPPER;
  for(const [id,a] of Object.entries(answers||{})){
   if(!a||id==='9.0')continue;
   const anchors=mapper?.getCheckpointAnchors(m,id);if(!anchors||!pages[anchors.page-1])continue;
   const page=pages[anchors.page-1],pw=page.getWidth(),ph=page.getHeight(),sx=pw/baseW,sy=ph/baseH,centerY=anchors.row.centerY*sy,st=STATUS_STYLE[a.status];
   if(st){
    const anchor=a.status==='Pass'?anchors.pass:a.status==='Fail'?anchors.fail:a.status==='Not Available'?anchors.notAvailable:null;
    if(anchor){const x=(anchor.x-st.width/2)*sx,boxHeight=6.7*sy,boxY=ph-centerY-boxHeight/2,fill=a.status==='Pass'?PDFLib.rgb(.086,.514,.29):a.status==='Fail'?PDFLib.rgb(.706,.137,.196):PDFLib.rgb(.451,.451,.451);
     page.drawRectangle({x,y:boxY,width:st.width*sx,height:boxHeight,color:fill,borderColor:fill,borderWidth:.3*sx});
     const size=(a.status==='Not Available'?3.7:4.7)*sy,textWidth=bold.widthOfTextAtSize(st.label,size),textHeight=bold.heightAtSize(size);
     page.drawText(st.label,{x:x+(st.width*sx-textWidth)/2,y:boxY+(boxHeight-textHeight)/2+textHeight*.12,size,font:bold,color:PDFLib.rgb(1,1,1)});
    }
   }
   const remark=answerRemark(a,id,m);
   if(remark&&Number.isFinite(c.remarksLeft)&&Number.isFinite(c.remarksRight)){
    drawCenteredCellExport(page,anchors.remarksBounds,remark,sx,sy,PDFLib,regular,4.5,3.4);
   }
   for(const [key,value] of Object.entries(a.values||{})){
    const b=m?.fieldBoxes?.[key]||m?.specialFields?.[key]||(key==='minCellVoltage'?m?.specialFields?.minimumCellVoltage:null);
    if(b&&b.page===anchors.page&&value!==''&&value!==null&&value!==undefined)drawCenteredCellExport(page,b,value,sx,sy,PDFLib,regular,5.5,3.4);
   }
  }
  const otherDetails=m?.specialFields?.otherDetails;if(otherDetails&&pages[otherDetails.page-1]){const page=pages[otherDetails.page-1];drawSpecialTextExport(page,otherDetails,answers?.['9.0']?.remarks,page.getWidth()/baseW,page.getHeight()/baseH,PDFLib,regular)}
  const h=[...Object.entries(m?.header||{}),...(m?.headerPages||[]).flatMap(group=>Object.entries(group.fields||{}))],meta={trialPhase:trial?.phase,trialStage:trial?.stage,flightPlace:trial?.place,flightDate:trial?.date,...(trial||{})};
  for(const [key,b] of h){const value=meta[key];if(b&&Number(b.page)>0&&value){const page=pages[b.page-1];if(!page)continue;const sx=page.getWidth()/baseW,sy=page.getHeight()/baseH;drawCenteredCellExport(page,b,value,sx,sy,PDFLib,regular,5.5,3.4);}}
  const continuation=m?.specialFields?.continuationDetails;
  if(continuation&&pages[Number(continuation.page)-1]){
   const page=pages[Number(continuation.page)-1],sx=page.getWidth()/baseW,sy=page.getHeight()/baseH,x=continuation.x*sx,y=continuation.y*sy,w=continuation.width*sx;
   const title='UAV IDENTIFICATION & LOADING / UNLOADING DETAILS',titleSize=8*sy;
   page.drawText(title,{x:x+5* sx,y:page.getHeight()-(y+11*sy)-bold.heightAtSize(titleSize)/2,size:titleSize,font:bold,color:PDFLib.rgb(.05,.05,.05),maxWidth:w-10*sx});
   const colWidth=(w-20*sx)/2;
   for(const item of continuationDetailRows(trial)){
    if(!item.value)continue;
    const left=x+5*sx+item.column*(colWidth+10*sx),top=y+(29+item.row*20)*sy,size=7.2*sy;
    const fit=fitSingleLine(item.label+': '+String(item.value),colWidth,size,(v,s)=>regular.widthOfTextAtSize(v,s),5.2*sy);
    page.drawText(fit.text,{x:left,y:page.getHeight()-top-regular.heightAtSize(fit.size)/2,size:fit.size,font:regular,color:PDFLib.rgb(.05,.05,.05),maxWidth:colWidth});
   }
  }
 }
 function drawSignaturePreview(ctx,signature,manifest,pageIndex,scale){
  const box=signatureBox(manifest);if(!signature||!box||box.page!==pageIndex)return Promise.resolve();
  return new Promise(resolve=>{const img=new Image();img.onload=()=>{const maxW=box.width*scale,maxH=box.height*scale,fit=Math.min(maxW/img.width,maxH/img.height),w=img.width*fit,h=img.height*fit;ctx.drawImage(img,(box.x*scale)+(maxW-w)/2,(box.y*scale)+(maxH-h)/2,w,h);resolve()};img.onerror=resolve;img.src=signature});
 }
 function photoEvidenceBoxes(manifest){
  const header=[...Object.entries(manifest?.header||{}),...(manifest?.headerPages||[]).flatMap(group=>Object.entries(group.fields||{}))].map(([,box])=>box);
  return [...header,...Object.values(manifest?.fieldBoxes||{}),...Object.values(manifest?.specialFields||{})]
   .filter(box=>box&&Number.isFinite(Number(box.page))&&Number.isFinite(Number(box.y))&&Number.isFinite(Number(box.height))&&Number(box.height)>0);
 }
 function buildPhotoEvidenceLayout(manifest,photos){
  const clean=safePhotos(photos).filter(photo=>photo.category!=='post-flight');if(!clean.length)return [];
  const rows=Object.entries(manifest?.rows||{}).map(([id,row])=>{
   const page=Number(row?.[0]),top=Number(row?.[1]),height=Number(manifest?.rowGeometry?.heights?.[id]||manifest?.rowGeometry?.defaultHeight||9.58);
   return {page,top,height};
  }).filter(row=>Number.isFinite(row.page)&&row.page>0&&Number.isFinite(row.top)&&Number.isFinite(row.height)&&row.height>0);
  rows.sort((a,b)=>a.page-b.page||a.top-b.top);
  const lastRow=rows[rows.length-1],sourcePages=Math.max(1,Number(manifest?.sourcePages||manifest?.pageCount||manifest?.page?.count||1));
  const lastTablePage=lastRow?.page||sourcePages,lastTableBottom=lastRow?lastRow.top+lastRow.height:28;
  const boxes=photoEvidenceBoxes(manifest),pageHeight=Number(manifest?.page?.height||595),pageWidth=Number(manifest?.page?.width||842);
  let first=null;
  for(let page=lastTablePage;page<=sourcePages;page++){
   let top=page===lastTablePage?lastTableBottom:28;
   const protectedBottom=boxes.filter(box=>Number(box.page)===page).reduce((bottom,box)=>Math.max(bottom,Number(box.y)+Number(box.height)),0);
   if(protectedBottom>top)top=protectedBottom+12;
   const height=pageHeight-28-top;
   // Keep a complete, legible 2-row × 3-column block together. Never squeeze it
   // into the footer or overprint signatures just to avoid a page break.
   if(height>=220){first={pageIndex:page-1,top,height};break;}
  }
  if(!first)first={pageIndex:sourcePages,top:28,height:pageHeight-56};
  const groups=[];
  for(let offset=0;offset<clean.length;offset+=6){
   const groupIndex=offset/6;
   groups.push({pageIndex:groupIndex===0?first.pageIndex:sourcePages+groupIndex-1,top:groupIndex===0?first.top:28,height:groupIndex===0?first.height:pageHeight-56,startIndex:offset,photos:clean.slice(offset,offset+6)});
  }
  return groups.map(group=>({...group,pageWidth}));
 }
 function photoPage(container,photos,width,height,layout={}){
  const page=document.createElement('section');page.className='yeti-pdf-photo-page';
  const inline=layout.inline===true,scale=Number(layout.scale)||1,margin=28*scale,blockHeight=(Number(layout.height)||height)*scale;
  page.style.cssText=inline
   ?'position:absolute;z-index:4;box-sizing:border-box;top:'+(Number(layout.top)||0)*scale+'px;left:'+margin+'px;width:calc(100% - '+(margin*2)+'px);height:'+blockHeight+'px;padding:0;background:#fff;color:#111;font-family:Arial,sans-serif;overflow:hidden'
   :'position:relative;box-sizing:border-box;width:'+width+'px;height:'+height+'px;max-width:100%;margin:0 auto 18px;padding:'+margin+'px;background:#fff;border:1px solid #bbb;box-shadow:0 2px 12px #0002;color:#111;font-family:Arial,sans-serif;overflow:hidden';
  const title=document.createElement('div');title.textContent='PHOTO EVIDENCE';title.style.cssText='height:'+(20*scale)+'px;box-sizing:border-box;font-size:'+(inline?12:16)*scale+'px;font-weight:700;text-align:center;margin:0 0 '+(6*scale)+'px';
  const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:2%;height:calc(100% - '+(26*scale)+'px);min-height:0';
  photos.forEach((photo,index)=>{const cell=document.createElement('div');cell.style.cssText='border:1px solid #777;min-width:0;min-height:0;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;padding:1.5%;overflow:hidden';const img=document.createElement('img');img.src=photo.data;img.alt=photo.name||'Photo evidence '+(index+1);img.style.cssText='width:100%;height:62%;min-height:0;object-fit:contain;flex:0 0 62%';const remark=document.createElement('div');remark.className='yeti-photo-remarks';remark.textContent='Remarks: '+(photo.remarks||'—');remark.style.cssText='font-size:'+(inline?7:9)*scale+'px;line-height:1.2;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left;padding:3px 1px 1px;min-height:0;flex:1;overflow:hidden';const caption=document.createElement('div');caption.textContent=photo.name||('Photo '+(index+1));caption.style.cssText='font-size:'+(inline?6:8)*scale+'px;text-align:center;max-width:100%;overflow-wrap:anywhere;padding-top:2px;border-top:1px solid #ddd';cell.append(img,remark,caption);grid.appendChild(cell)});
  page.append(title,grid);container.appendChild(page);
 }
 function appendSignaturePreview(container,signature,width,height,trialInfo={}){
  const page=document.createElement('section');page.className='yeti-pdf-signature-page';
  page.style.cssText='box-sizing:border-box;width:'+width+'px;height:'+height+'px;max-width:100%;margin:0 auto 18px;padding:4%;background:#fff;border:1px solid #bbb;box-shadow:0 2px 12px #0002;color:#111;font-family:Arial,sans-serif;display:flex;flex-direction:column';
  const title=document.createElement('h2');title.textContent='LOADING / UNLOADING DETAILS & SIGNATURE';title.style.cssText='text-align:center;font-size:17px;margin:0 0 3%';
  const details=document.createElement('div');details.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:11px;margin:0 0 3%';
  [['UAV Name / ID',trialInfo.loadingUavNameId],['Loading From',trialInfo.loadingFrom],['Unloading At',trialInfo.unloadingAt]].filter(x=>x[1]).forEach(([label,value])=>{const row=document.createElement('div');const strong=document.createElement('b');strong.textContent=label+': ';const span=document.createElement('span');span.textContent=String(value);row.append(strong,span);details.appendChild(row)});
  const slot=document.createElement('div');slot.style.cssText='flex:1;min-height:120px;border:1px solid #777;display:flex;align-items:center;justify-content:center;padding:4%';
  if(signature){const image=document.createElement('img');image.src=signature;image.alt='Saved Checker / Reviewer signature';image.style.cssText='max-width:90%;max-height:90%;object-fit:contain';slot.appendChild(image)}else{slot.textContent='Signature not provided';slot.style.color='#777'}
  const note=document.createElement('p');note.textContent='Supplementary details and signature record. The source PDF does not contain a designated signature cell.';note.style.cssText='font-size:9px;text-align:center;color:#555;margin:2% 0 0';
  page.append(title,details,slot,note);container.appendChild(page);
 }
 function invalidatePreview(container,message='Updating PDF preview…'){
  const revision=advancePreviewRevision(container);
  if(container){const status=document.createElement('div');status.className='yeti-pdf-preview-status';status.setAttribute('role','status');status.textContent=message;container.replaceChildren(status)}
  return revision;
 }
 async function renderPreview(container,candidate,manifest,signature,photos,answers={},trialInfo={},postFlightObservations=[]){
  const revision=advancePreviewRevision(container);bindTouchZoom(container);
  const [pdfjs]=await libraries();if(!isCurrentPreview(container,revision))return;
  const stage=document.createElement('div');stage.className='yeti-pdf-preview-stage';
  const pdf=await openPdfDocument(pdfjs,candidate.pdfBytes);
  if(!isCurrentPreview(container,revision)){await pdf.destroy?.();return}
  const expectedPages=Number(manifest?.sourcePages||manifest?.pageCount||0);
  if(expectedPages&&pdf.numPages!==expectedPages){await pdf.destroy?.();throw pdfRuntimeError('PDF_PAGE_COUNT_MISMATCH','Approved package expects '+expectedPages+' pages, but the source PDF decoded as '+pdf.numPages+'. Preview activation was stopped.')}
  let pageWidth=0,pageHeight=0;
  const sourcePageWraps=[],sourcePageScales=[];
  for(let index=1;index<=pdf.numPages;index++){
   const page=await withTimeout(pdf.getPage(index),15000,'PDF_PAGE_DECODE_TIMEOUT','PDF page '+index+' decoding');if(!isCurrentPreview(container,revision)){await pdf.destroy?.();return}
   const base=page.getViewport({scale:1});
   const pageGeometry=(manifest?.pageGeometries||[]).find(entry=>Number(entry.page)===index);
   const expectedWidth=Number(pageGeometry?.width||manifest?.page?.width||0),expectedHeight=Number(pageGeometry?.height||manifest?.page?.height||0);
   if(expectedWidth&&expectedHeight&&(Math.abs(base.width-expectedWidth)>1||Math.abs(base.height-expectedHeight)>1)){await pdf.destroy?.();throw pdfRuntimeError('PDF_PAGE_GEOMETRY_MISMATCH','PDF page '+index+' dimensions ('+base.width.toFixed(2)+' × '+base.height.toFixed(2)+' pt) do not match the approved package ('+expectedWidth+' × '+expectedHeight+' pt).');}
   const width=Math.max(600,container.clientWidth||1000),scale=width/base.width,viewport=page.getViewport({scale});
   // Keep each source/overlay canvas below conservative browser limits. A fixed 3x
   // multiplier exceeded Chromium's canvas area limit on wide desktop screens.
   const MAX_CANVAS_PIXELS=8000000,MAX_CANVAS_SIDE=8192,MAX_RENDER_RATIO=2;
   const cssPixels=Math.max(1,viewport.width*viewport.height);
   let renderPixelRatio=Math.min(MAX_RENDER_RATIO,Math.sqrt(MAX_CANVAS_PIXELS/cssPixels),MAX_CANVAS_SIDE/Math.max(viewport.width,viewport.height));
   renderPixelRatio=Math.max(0.5,renderPixelRatio);
   if(index===1){pageWidth=viewport.width;pageHeight=viewport.height;}
   const wrap=document.createElement('div');wrap.className='yeti-pdf-source-page';wrap.style.cssText='position:relative;width:100%;max-width:'+viewport.width+'px;margin:0 auto 18px;background:#fff;box-shadow:0 2px 12px #0002';
   const canvas=document.createElement('canvas');canvas.style.cssText='display:block;width:100%;height:auto';
   const overlay=document.createElement('canvas');overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
   wrap.append(canvas,overlay);stage.appendChild(wrap);
   sourcePageWraps[index-1]=wrap;sourcePageScales[index-1]=scale;
   async function paintSource(ratio){
    const pixelWidth=Math.ceil(viewport.width*ratio),pixelHeight=Math.ceil(viewport.height*ratio);
    canvas.width=pixelWidth;canvas.height=pixelHeight;overlay.width=pixelWidth;overlay.height=pixelHeight;
    const context=canvas.getContext('2d');if(!context)throw new Error('Browser could not allocate the PDF preview canvas.');
    const renderTask=page.render({canvasContext:context,viewport,transform:[ratio,0,0,ratio,0,0]});
    try{await withTimeout(renderTask.promise,45000,'PDF_PAGE_RENDER_TIMEOUT','PDF page '+index+' rendering')}
    catch(error){renderTask.cancel?.();throw error}
   }
   try{await paintSource(renderPixelRatio)}
   catch(firstError){
    if(!isCurrentPreview(container,revision))return;
    renderPixelRatio=Math.max(0.5,renderPixelRatio/2);
    try{await paintSource(renderPixelRatio)}
    catch(retryError){throw new Error('PDF page '+index+' could not be rasterized within browser canvas limits. Initial: '+firstError.message+'; retry: '+retryError.message)}
   }
   if(!isCurrentPreview(container,revision))return;
   const overlayContext=overlay.getContext('2d');if(!overlayContext)throw new Error('Browser could not allocate the PDF overlay canvas.');overlayContext.save();overlayContext.scale(renderPixelRatio,renderPixelRatio);
   drawLivePreview(overlayContext,manifest,answers,trialInfo,viewport.width/(manifest?.page?.width||base.width),viewport.height/(manifest?.page?.height||base.height),index);
   if(signature&&signatureBox(manifest)?.page===index)await drawSignaturePreview(overlayContext,signature,manifest,index,scale);
   overlayContext.restore();
  }
  const appendixDetails=Boolean(trialInfo?.loadingUavNameId||trialInfo?.loadingFrom||trialInfo?.unloadingAt);if((signature||appendixDetails)&&!signatureBox(manifest)&&manifest?.signatureMode==='append-signature-page')appendSignaturePreview(stage,signature,pageWidth,pageHeight,trialInfo);
  const evidenceGroups=buildPhotoEvidenceLayout(manifest,photos),previewScale=pageWidth/(manifest?.page?.width||842);
  evidenceGroups.forEach(group=>{if(group.pageIndex<sourcePageWraps.length){photoPage(sourcePageWraps[group.pageIndex],group.photos,pageWidth,pageHeight,{inline:true,top:group.top,height:group.height,scale:sourcePageScales[group.pageIndex]||previewScale})}else{photoPage(stage,group.photos,pageWidth,pageHeight,{top:28,height:group.height,scale:previewScale})}});
  for(let index=0;index<(Array.isArray(postFlightObservations)?postFlightObservations.length:0);index++){const item=postFlightObservations[index],attached=safePhotos(photos.filter(p=>p.category==='post-flight'&&p.observationId===item.id));const page=document.createElement('section');page.className='yeti-pdf-photo-page';page.style.cssText='position:relative;box-sizing:border-box;width:'+pageWidth+'px;height:'+pageHeight+'px;max-width:100%;margin:0 auto 18px;padding:28px;background:#fff;border:1px solid #bbb;color:#111;font-family:Arial,sans-serif;overflow:hidden';const title=document.createElement('h3');title.textContent='POST FLIGHT OBSERVATION '+String(index+1).padStart(2,'0');title.style.cssText='font-size:16px;margin:0 0 14px';const remark=document.createElement('p');remark.textContent=String(item.text||'No observation text entered');remark.style.cssText='font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5;margin:0 0 16px';page.append(title,remark);if(attached.length){const label=document.createElement('b');label.textContent='PHOTO EVIDENCE ('+attached.length+')';page.append(label);const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:10px';for(const photo of attached){const card=document.createElement('div');card.style.cssText='border:1px solid #aaa;padding:6px;min-width:0';const img=document.createElement('img');img.src=photo.data;img.alt=photo.name||'Observation photo';img.style.cssText='width:100%;height:130px;object-fit:contain';const cap=document.createElement('div');cap.textContent=photo.name||'Photo';cap.style.cssText='font-size:9px;overflow-wrap:anywhere';card.append(img,cap);grid.append(card)}page.append(grid)}stage.append(page)}
  if(isCurrentPreview(container,revision)){container.replaceChildren(stage);applyPreviewZoom(container)}
  await pdf.destroy?.();
 }
 async function exportPdf(candidate,manifest,signature,photos,answers={},trialInfo={},postFlightObservations=[]){
  const [,PDFLib]=await libraries(),doc=await PDFLib.PDFDocument.load(candidate.pdfBytes.slice(0)),pages=doc.getPages();
  const bold=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold),regular=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  drawLiveExport(doc,manifest,answers,trialInfo,PDFLib,bold,regular);
  if(signature){
   const box=signatureBox(manifest);
   if(box&&pages[box.page-1]){
    const image=await doc.embedPng(dataBytes(signature)),fit=Math.min(box.width/image.width,box.height/image.height);
    const width=image.width*fit,height=image.height*fit;
    pages[box.page-1].drawImage(image,{x:box.x+(box.width-width)/2,y:manifest.page.height-box.y-box.height+(box.height-height)/2,width,height});
   }
  }
  const appendixDetails=Boolean(trialInfo?.loadingUavNameId||trialInfo?.loadingFrom||trialInfo?.unloadingAt);
  if((signature||appendixDetails)&&!signatureBox(manifest)&&manifest?.signatureMode==='append-signature-page'){
   const page=doc.addPage([manifest.page.width,manifest.page.height]);
   const font=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold),regular=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
   page.drawText('LOADING / UNLOADING DETAILS & SIGNATURE',{x:28,y:manifest.page.height-38,size:13,font});
   let y=manifest.page.height-68;
   for(const [label,value] of [['UAV Name / ID',trialInfo.loadingUavNameId],['Loading From',trialInfo.loadingFrom],['Unloading At',trialInfo.unloadingAt]]){
    if(value){page.drawText(label+': '+String(value).slice(0,150),{x:30,y,size:9,font:regular});y-=17;}
   }
   const boxY=manifest.page.height*.20,boxH=Math.max(100,manifest.page.height*.45);
   page.drawRectangle({x:28,y:boxY,width:manifest.page.width-56,height:boxH,borderWidth:.8,borderColor:PDFLib.rgb(.35,.35,.35)});
   if(signature){const image=await doc.embedPng(dataBytes(signature)),maxW=manifest.page.width-100,maxH=boxH-24,fit=Math.min(maxW/image.width,maxH/image.height),width=image.width*fit,height=image.height*fit;page.drawImage(image,{x:(manifest.page.width-width)/2,y:boxY+(boxH-height)/2,width,height});}
   else page.drawText('Signature not provided',{x:40,y:boxY+boxH/2,size:10,font:regular,color:PDFLib.rgb(.4,.4,.4)});
   page.drawText('Supplementary details/signature page. No signature cell exists in the source PDF.',{x:28,y:18,size:7,font:regular});
  }
  const evidenceGroups=buildPhotoEvidenceLayout(manifest,photos),pageWidth=Number(manifest?.page?.width||pages[0]?.getWidth()||842),pageHeight=Number(manifest?.page?.height||pages[0]?.getHeight()||595);
  const photoBold=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold),photoRegular=await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  for(const group of evidenceGroups){
   const page=group.pageIndex<doc.getPages().length?doc.getPages()[group.pageIndex]:doc.addPage([pageWidth,pageHeight]);
   const margin=28,gap=10,top=group.top,blockHeight=group.height,titleSize=12;
   page.drawText('PHOTO EVIDENCE',{x:margin,y:pageHeight-top-titleSize,size:titleSize,font:photoBold});
   const gridTop=top+28,gridHeight=blockHeight-34,cellW=(pageWidth-2*margin-2*gap)/3,cellH=(gridHeight-gap)/2;
   for(let k=0;k<group.photos.length;k++){
    const photo=group.photos[k],col=k%3,row=Math.floor(k/3),x=margin+col*(cellW+gap),cellTop=gridTop+row*(cellH+gap),y=pageHeight-cellTop-cellH;
    page.drawRectangle({x,y,width:cellW,height:cellH,borderWidth:.7,borderColor:PDFLib.rgb(.35,.35,.35)});
    const bytes=dataBytes(photo.data),mime=mimeOf(photo.data),image=mime==='png'?await doc.embedPng(bytes):await doc.embedJpg(bytes);
    const maxW=cellW-14,maxH=Math.max(24,cellH-52),fit=Math.min(maxW/image.width,maxH/image.height),w=image.width*fit,h=image.height*fit;
    page.drawImage(image,{x:x+(cellW-w)/2,y:y+40+(maxH-h)/2,width:w,height:h});
    const remark=String(photo.remarks||'—').replace(/\r/g,'').slice(0,420),words=remark.split(/\s+/),lines=[];let line='';
    for(const word of words){const next=line?line+' '+word:word;if(regular.widthOfTextAtSize(next,6.2)>cellW-14&&line){lines.push(line);line=word}else line=next;}
    if(line)lines.push(line);if(lines.length>3){lines.length=3;lines[2]=lines[2].replace(/\s+$/,'')+'…';}
    page.drawText('Remarks: '+lines.join('\n'),{x:x+7,y:y+20,size:6.2,font:photoRegular,lineHeight:7.2,maxWidth:cellW-14});
    const caption=String(photo.name||('Photo '+(group.startIndex+k+1))).slice(0,90);
    page.drawText(caption,{x:x+6,y:y+7,size:6,font:photoRegular,maxWidth:cellW-12});
   }
  }
  for(let index=0;index<(Array.isArray(postFlightObservations)?postFlightObservations.length:0);index++){const item=postFlightObservations[index],attached=safePhotos(photos.filter(p=>p.category==='post-flight'&&p.observationId===item.id));let page=doc.addPage([pageWidth,pageHeight]);const heading=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);page.drawText('POST FLIGHT OBSERVATION '+String(index+1).padStart(2,'0'),{x:28,y:pageHeight-42,size:14,font:heading});let y=pageHeight-68;for(const paragraph of String(item.text||'No observation text entered').replace(/\r/g,'').split('\n')){let line=paragraph;while(line.length){let n=line.length;while(n>1&&regular.widthOfTextAtSize(line.slice(0,n),9)>pageWidth-56)n--;page.drawText(line.slice(0,n),{x:28,y,size:9,font:regular});line=line.slice(n);y-=13;if(y<pageHeight*.48)break}if(y<pageHeight*.48)break;y-=3}if(attached.length){page.drawText('PHOTO EVIDENCE ('+attached.length+')',{x:28,y:y-10,size:10,font:heading});y-=30;for(let k=0;k<attached.length;k++){const photo=attached[k],col=k%3;let row=Math.floor(k/3);const cellW=(pageWidth-76)/3,cellH=130;if(y-row*(cellH+12)-cellH<25){page=doc.addPage([pageWidth,pageHeight]);page.drawText('POST FLIGHT OBSERVATION '+String(index+1).padStart(2,'0')+' — PHOTOS CONTINUED',{x:28,y:pageHeight-42,size:11,font:heading});y=pageHeight-65;row=0}const x=28+col*(cellW+10),top=y-row*(cellH+12),bytes=dataBytes(photo.data),image=mimeOf(photo.data)==='png'?await doc.embedPng(bytes):await doc.embedJpg(bytes),fit=Math.min((cellW-12)/image.width,(cellH-28)/image.height),w=image.width*fit,h=image.height*fit;page.drawRectangle({x,y:top-cellH,width:cellW,height:cellH,borderWidth:.7,borderColor:PDFLib.rgb(.4,.4,.4)});page.drawImage(image,{x:x+(cellW-w)/2,y:top-cellH+22+(cellH-28-h)/2,width:w,height:h});page.drawText(String(photo.name||'Photo').slice(0,50),{x:x+5,y:top-cellH+7,size:6,font:regular,maxWidth:cellW-10})}}}
  return await doc.save();
 }
 root.YETI_PDF_OVERLAY_RENDERER=Object.freeze({libraries,renderPreview,invalidatePreview,exportPdf,safePhotos,buildPhotoEvidenceLayout,setPreviewZoom,getPreviewZoom,diagnostics:()=>({pdfjsVersion:pdfJsLibrary?.version||null,pdfLibAvailable:!!root.PDFLib,workerUrl:pdfJsWorkerUrl,workerOrigin:pdfJsWorkerUrl?new URL(pdfJsWorkerUrl).origin:null})});
})(window);
