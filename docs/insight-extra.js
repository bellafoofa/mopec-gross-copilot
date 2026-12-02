/* Mopec Insight workstation: browser-local review, QC, segmentation and data intake.
   Separate source labels, model suggestions, PA annotations, and expert reference standards. */
(()=>{'use strict';
const M=window.MopecInsightBridge;if(!M)return;
const S=M.state,$=id=>document.getElementById(id),q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const DATA_SOURCES=[
  {title:'CDC Public Health Image Library',detail:'Public-health gross photographs. Verify individual file rights and label descriptions; source captions are not segmentation ground truth.',url:'https://phil.cdc.gov/'},
  {title:'Wikimedia Commons · Gross pathology',detail:'Public gross photographs with per-file licensing and attribution. Heterogeneous image quality, no uniform reference masks.',url:'https://commons.wikimedia.org/wiki/Category:Gross_pathology'},
  {title:'Ed Uthman, MD · Specimens',detail:'Pathologist-curated gross and microscopic images, generally CC BY with attribution. Check each image license and image-level labels.',url:'https://www.flickr.com/photos/euthman/sets/72057594114099781'},
  {title:'Johns Hopkins · Surgical Pathology Photo Website',detail:'Curated, annotated gross specimen teaching images. Educational reference; automated training and bulk redistribution rights must be requested.',url:'https://apps.pathology.jhu.edu/specimen-images/'},
  {title:'GrandQC reference masks · H&E whole-slide QC',detail:'Research benchmark for histology artifact segmentation, not a gross photography dataset. Useful for QC methodology, not direct gross-image validation.',url:'https://www.nature.com/articles/s41467-024-54769-y'}
];
const REFERENCES=[
{"title":"Gross photography · University of Chicago Department of Pathology · Gross Pathology Manual","detail":"Image acquisition — educational context; not a local SOP.","url":"https://voices.uchicago.edu/grosspathology/sample-page/gross-photography/"},
{"title":"Neoplastic nephrectomy · University of Chicago Department of Pathology · Gross Pathology Manual","detail":"Renal gross examination — educational context; not a local SOP.","url":"https://voices.uchicago.edu/grosspathology/gu-renal/nephrectomy-neoplastic/"},
{"title":"Gross reporting of adult kidney tumor specimens · Gross reporting of adult kidney tumor specimens: A comprehensive evidence-based review","detail":"Peer-reviewed renal pathology review — educational context; not a local SOP.","url":"https://pubmed.ncbi.nlm.nih.gov/34975095/"},
{"title":"Modern pathologic diagnosis of renal oncocytoma · Modern Pathologic Diagnosis of Renal Oncocytoma","detail":"Peer-reviewed diagnostic pathology — educational context; not a local SOP.","url":"https://pmc.ncbi.nlm.nih.gov/articles/PMC5634396/"},
{"title":"Educational case: renal cell and urothelial carcinoma · Educational Case: Renal Cell and Urothelial Carcinoma","detail":"Peer-reviewed teaching case — educational context; not a local SOP.","url":"https://pmc.ncbi.nlm.nih.gov/articles/PMC8851164/"},
{"title":"ISUP consensus on renal cell carcinoma specimen handling · Handling and staging of renal cell carcinoma: ISUP consensus conference recommendations","detail":"Professional consensus literature — educational context; not a local SOP.","url":"https://pubmed.ncbi.nlm.nih.gov/24025521/"},
{"title":"Renal oncocytoma gross photo teaching case · University of Rochester Department of Pathology · Pathology Now","detail":"University pathology teaching case — educational context; not a local SOP.","url":"https://www.urmc.rochester.edu/pathology-labs/education/pathology-now/gross-photo-case-4/diagnosis"},
 {title:'Digital Pathology Association · AI Validation Recommendations (2026)',detail:'Reference standards, human-review roles and validation scope.',url:'https://journals.sagepub.com/doi/full/10.1177/2993091X261455975'},
 {title:'CLAIM 2024 · Medical Imaging AI Reporting Checklist',detail:'Reference standard design, internal/external testing, model transparency.',url:'https://pubs.rsna.org/doi/10.1148/ryai.240300'},
 {title:'STARD-AI (2025) · Diagnostic accuracy reporting',detail:'Patient selection, device acquisition, annotation, splits, performance reporting.',url:'https://www.nature.com/articles/s41591-025-03953-8'},
 {title:'GrandQC (2025) · Image artifact detection',detail:'Quality-control research on whole-slide histology; not yet validated on gross photographs.',url:'https://www.nature.com/articles/s41467-024-54769-y'},
 {title:'MedSAM (2024) · Promptable medical segmentation',detail:'Strong published baseline on several modalities; requires target-domain validation for gross photographs.',url:'https://www.nature.com/articles/s41467-024-44824-z'},
 {title:'FDA · Transparent AI-enabled medical-device design',detail:'Human–AI team, intended use, risks and meaningful performance information.',url:'https://www.fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/transparency-machine-learning-enabled-medical-devices-guiding-principles'},
 {title:'CAP · Cancer protocol usage & licensing',detail:'Institution-specific approved versions and permission required for AI ingestion.',url:'https://www.cap.org/protocols-and-guidelines/cancer-protocols/current-cancer-protocols/'}
];
let view='capture', extTool=null,mask=null,maskWidth=0,maskHeight=0,overlay=null,overlayCtx=null;
let paint=null,dragBox=null,qcHotspots=[],manualQuality=null,manifest=null,manifestAudit=null,originalPreview=false;
let qrStream=null,qrTimer=0,qrScannerBusy=false,lastImageId=null;
function status(text){M.setStatus(text);}
function toast(t){M.toast(t);}
function selectView(name,activate=true){
 view=name;
 qa('.nav-link[data-view]').forEach(b=>{const a=b.dataset.view===name;b.classList.toggle('active',a);b.setAttribute('aria-current',a?'page':'false');});
 const inspector=$('inspector'),active=['quality','preprocess','vision','measure','dataset','reference','review','resources'].includes(name);
 if(active&&activate)M.setPanel('tools');else if(!active&&S.activePanel==='tools')M.setPanel(null);
 inspector.hidden=!active||S.activePanel!=='tools';
 qa('[data-inspector]').forEach(el=>el.hidden=el.dataset.inspector!==name);
 const titles={measure:['Image tools','Measurements'],quality:['IMAGE QC','Image quality'],preprocess:['Image review','Image adjustments'],vision:['Image tools','Drawing tools'],dataset:['DATA CURATION','Dataset quality'],reference:['Research studio','Reference annotations'],review:['HUMAN VERIFICATION','Review & export'],resources:['DOCUMENT LIBRARY','Reference library']};
 if(active){$('inspectorEyebrow').textContent=titles[name][0];$('inspectorTitle').textContent=titles[name][1];}
 $('leftNav').classList.remove('open');M.resize();renderPanel();redrawOverlay();
}
function renderPanel(){
 if(view==='measure')M.renderMeasurementList();
 if(view==='quality')renderQuality();
 if(view==='dataset')renderDataset();
 if(view==='reference')renderReference();
 if(view==='review')renderReview();
 if(view==='vision'){refreshMaskLink();renderClassification();const tool=extTool;for(const id of ['saveRegionMask','loadRegionMask','maskLinkStatus'])$(id).hidden=!(tool==='brush'||tool==='erase'||tool==='wand');$('clearMask').hidden=!(tool==='brush'||tool==='erase'||tool==='wand');$('exportMaskCombined').hidden=!(tool==='brush'||tool==='erase'||tool==='wand');$('visionIntro').textContent=tool==='brush'||tool==='erase'?'Paint or erase the selected mask.':tool==='wand'?'Tap similar colors; verify the region.':tool==='detect'?'Drag across the visible feature.':'Drawing and classification tools';for(const [id,visible] of [['brushSize',!tool||tool==='brush'||tool==='erase'],['wandTolerance',!tool||tool==='wand'],['annotationLabel',!tool||tool==='detect']])$(id).closest('.field').hidden=!visible;}
 if(view==='preprocess')renderPreprocess();
}
function currentId(){return S.entry?.id||null;}
function newImageLoaded(){
 if(!S.image||lastImageId===S.image)return;
 lastImageId=S.image;extTool=null;qa('[data-ext-tool]').forEach(t=>{t.classList.remove('active');t.setAttribute('aria-pressed','false');});mask=null;previewRecord=null;previewCanvas=null;qcHotspots=[];manualQuality=null;
 S.humanClassification=null;S.qcDecision=null;$('qualityNote').value='';$('showQualityRegions').checked=false;$('qcVisualConfirm').checked=false;dragBox=null;paint=null;S.viewAdjustment={brightness:0,contrast:100,saturation:100};
 S.previewProcessed=false;S.useProcessedForAI=false;
 for(const [id,v] of [['brightness',0],['contrast',100],['saturation',100]])$(id).value=v;
 $('previewProcessed').checked=false;$('useProcessedForAI').checked=false;
 maskCanvas();redrawOverlay();renderPanel();
 if(view==='capture'&&S.activePanel==='tools')M.setPanel(null);
 try{M.qc({show:false});detailedQuality();}catch(err){toast('Automatic quality screen could not run.');}
}
function maskCanvas(){
 if(!S.image){mask=null;return;}
 const fact=Math.min(1,1440/Math.max(S.naturalWidth,S.naturalHeight));
 maskWidth=Math.max(1,Math.round(fact*S.naturalWidth));
 maskHeight=Math.max(1,Math.round(fact*S.naturalHeight));
 mask=document.createElement('canvas');mask.width=maskWidth;mask.height=maskHeight;
}
function maskHasPaint(){
 if(!mask)return false;
 const d=mask.getContext('2d',{willReadFrequently:true}).getImageData(0,0,maskWidth,maskHeight).data;
 for(let i=3;i<d.length;i+=4)if(d[i]>40)return true;
 return false;
}
function redrawOverlay(){
 const e=$('annotationOverlay');if(!e||!S.image){if(e)e.getContext('2d').clearRect(0,0,e.width,e.height);return;}
 const r=e.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
 const cw=Math.max(1,Math.round(r.width*dpr)),ch=Math.max(1,Math.round(r.height*dpr));
 if(e.width!==cw||e.height!==ch){e.width=cw;e.height=ch;}
 const g=M.geom(),c=e.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,r.width,r.height);
 if(mask&&S.layerOptions?.mask!==false){const editing=['brush','erase','wand'].includes(extTool);const r=selectedMaskRegion();const visible=editing?mask:(r?.mask_rle?maskPreview(r.mask_rle):null);if(visible){c.save();c.globalAlpha=(S.layerOptions?.opacity??28)/100;c.drawImage(visible,g.x,g.y,g.width,g.height);c.restore();}}
 if(qcHotspots.length&&$('showQualityRegions').checked){
   c.save();c.strokeStyle='#f9b253';c.fillStyle='#f6a23d25';c.setLineDash([7,5]);c.lineWidth=2;
   for(const [nx,ny,nw,nh] of qcHotspots){const x=g.x+nx*g.width,y=g.y+ny*g.height,w=nw*g.width,h=nh*g.height;
     c.strokeRect(x,y,w,h);c.fillRect(x,y,w,h);}
   c.restore();
 }
 if(dragBox){const a=dragBox.a,b=dragBox.b||a;
  c.save();c.setLineDash([6,4]);c.strokeStyle='#d7e767';c.lineWidth=2;
  c.strokeRect(g.x+Math.min(a.x,b.x)*g.scale,g.y+Math.min(a.y,b.y)*g.scale,
    Math.abs(a.x-b.x)*g.scale,Math.abs(a.y-b.y)*g.scale);c.restore();}
}
function selectExtraTool(name){
 if(!S.image){toast('Select or import a specimen image first.');return;}
 const chosen=extTool===name?'move':name;M.setTool(chosen);extTool=chosen==='move'?null:chosen;
 qa('[data-ext-tool]').forEach(b=>{const a=b.dataset.extTool===extTool;b.classList.toggle('active',a);b.setAttribute('aria-pressed',String(a));});
 qa('[data-tool]').forEach(b=>{if(extTool){b.classList.remove('active');b.setAttribute('aria-pressed','false');}});
 $('measureHint').textContent=extTool==='brush'?'Drag to paint a segmentation region · touch/pencil supported'
   :extTool==='erase'?'Drag to erase from the segmentation mask'
   :extTool==='detect'?'Drag to define a feature detection box'
   :extTool==='wand'?'Select a point to grow a similar-color region; inspect the mask carefully':'';
 const cv=$('imageCanvas');cv.style.cursor=extTool==='detect'||extTool==='wand'?'crosshair':extTool?'cell':'grab';
}
function maskPoint(p){return {x:p.x*maskWidth/S.naturalWidth,y:p.y*maskHeight/S.naturalHeight};}
function paintTo(p,starting){
 const cp=maskPoint(p),c=mask.getContext('2d');
 c.save();c.globalCompositeOperation=extTool==='erase'?'destination-out':'source-over';
 c.strokeStyle='rgba(50,211,197,.92)';c.fillStyle='rgba(50,211,197,.92)';
 c.lineCap='round';c.lineJoin='round';c.lineWidth=Number($('brushSize').value)*2*maskWidth/S.naturalWidth;
 if(starting){c.beginPath();c.arc(cp.x,cp.y,Math.max(1,c.lineWidth/2),0,2*Math.PI);c.fill();}
 else if(paint){const prev=maskPoint(paint);c.beginPath();c.moveTo(prev.x,prev.y);c.lineTo(cp.x,cp.y);c.stroke();}
 c.restore();paint=p;redrawOverlay();
}
function growAt(p){
 if(!mask||!S.image)return;
 const max=600,fact=Math.min(1,max/Math.max(S.naturalWidth,S.naturalHeight));
 const w=Math.max(1,Math.round(S.naturalWidth*fact)),h=Math.max(1,Math.round(S.naturalHeight*fact));
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(S.image,0,0,w,h);
 const pixels=g.getImageData(0,0,w,h).data;
 const seedX=Math.max(0,Math.min(w-1,Math.round(p.x*fact))),seedY=Math.max(0,Math.min(h-1,Math.round(p.y*fact)));
 const start=seedY*w+seedX,si=start*4;const r=pixels[si],gr=pixels[si+1],b=pixels[si+2];
 const tol=Number($('wandTolerance').value)*2.8,limit=Math.floor(w*h*.48);
 const seen=new Uint8Array(w*h),selected=new Uint8Array(w*h),queue=new Int32Array(w*h);
 let head=0,tail=1,border=0;queue[0]=start;seen[start]=1;
 while(head<tail&&tail<limit){
  const i=queue[head++],j=i*4;
  const dr=pixels[j]-r,dg=pixels[j+1]-gr,db=pixels[j+2]-b;
  if(Math.sqrt(dr*dr+dg*dg+db*db)>tol)continue;
  selected[i]=1;const x=i%w,y=(i/w)|0;
  if(x===0||x===w-1||y===0||y===h-1)border++;
  const neighbors=[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1];
  for(const n of neighbors){if(n>=0&&!seen[n]){seen[n]=1;queue[tail++]=n;if(tail>=limit)break;}}
 }
 if(border>15||tail>=limit){toast('Color selection reached the background or image boundary. Use lower sensitivity or a manual brush.');return;}
 const cm=document.createElement('canvas');cm.width=w;cm.height=h;
 const m=cm.getContext('2d');const img=m.createImageData(w,h);
 let pixelsN=0;for(let i=0;i<selected.length;i++)if(selected[i]){
  const k=i*4;img.data[k]=50;img.data[k+1]=211;img.data[k+2]=197;img.data[k+3]=235;pixelsN++;
 }
 if(pixelsN<8){toast('No coherent area selected. Choose another seed or increase sensitivity.');return;}
 m.putImageData(img,0,0);
 mask.getContext('2d').drawImage(cm,0,0,maskWidth,maskHeight);
 redrawOverlay();
 toast('Color-based region created ('+pixelsN+' processing-grid pixels). Manually refine; this is not trained segmentation.');
}
function inputStart(e){
 if(!extTool||!S.image)return;
 const p=M.point(e);if(!p.within)return;
 M.rememberEdit(extTool==='brush'||extTool==='erase'||extTool==='wand');
 e.preventDefault();e.stopImmediatePropagation();
 try{$('imageCanvas').setPointerCapture(e.pointerId);}catch{}
 if(extTool==='brush'||extTool==='erase'){paint=null;paintTo(p,true);}
 if(extTool==='detect'){dragBox={a:p,b:p};redrawOverlay();}
 if(extTool==='wand'){growAt(p);}
}
function inputMove(e){
 if(!extTool||!S.image)return;
 if(!paint&&!dragBox)return;
 e.preventDefault();e.stopImmediatePropagation();
 const p=M.point(e);
 if(extTool==='brush'||extTool==='erase')paintTo(p,false);
 if(extTool==='detect'&&dragBox){dragBox.b=p;redrawOverlay();}
}
function inputEnd(e){
 if(!extTool||!S.image)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(extTool==='detect'&&dragBox){
  const b=M.point(e),a=dragBox.a;dragBox=null;
  const x=Math.max(0,Math.min(a.x,b.x)),y=Math.max(0,Math.min(a.y,b.y));
  const w=Math.min(S.naturalWidth-x,Math.abs(a.x-b.x)),h=Math.min(S.naturalHeight-y,Math.abs(a.y-b.y));
  if(w>=6&&h>=6){
   const box=[1000*x/S.naturalWidth,1000*y/S.naturalHeight,1000*w/S.naturalWidth,1000*h/S.naturalHeight].map(z=>+z.toFixed(2));
   S.regions.push({id:'MAN-'+Date.now(),label:$('annotationLabel').value.trim()||'Visible region',rationale:'Human-drawn bounding box; class and pathology require verification.',box,status:'Pending',source:'Manual'});
   M.chooseRegion(S.regions.at(-1).id);M.setReviewView('regions');M.draw();M.renderResults();status('Bounding box added. Check its label and placement.');}
 }
 paint=null;
 redrawOverlay();
}

function encodeWorkingMask(){
 const pixels=mask.getContext('2d',{willReadFrequently:true}).getImageData(0,0,maskWidth,maskHeight).data,runs=[];
 let start=-1,area=0;for(let i=0;i<maskWidth*maskHeight;i++){const on=pixels[i*4+3]>70;if(on){area++;if(start<0)start=i;}else if(start>=0){runs.push(start,i-start);start=-1;}}
 if(start>=0)runs.push(start,maskWidth*maskHeight-start);
 if(runs.length>120000)throw Error('Mask is too complex for an in-browser annotation record.');
 return {width:maskWidth,height:maskHeight,runs,pixels:area,encoding:'row-major binary start,length pairs',source:'operator-refined color/brush mask'};
}
let previewRecord=null,previewCanvas=null;
function maskPreview(record){if(previewRecord===record)return previewCanvas;const cv=document.createElement('canvas');cv.width=record.width;cv.height=record.height;try{paintRecord(cv,record);previewRecord=record;previewCanvas=cv;return cv;}catch{return null;}}
function paintRecord(canvas,record){
 if(!record||record.width!==maskWidth||record.height!==maskHeight||!Array.isArray(record.runs)||record.runs.length%2)throw Error('Mask dimensions do not match this image.');
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(maskWidth,maskHeight);
 for(let j=0;j<record.runs.length;j+=2){const a=record.runs[j],n=record.runs[j+1];if(!Number.isInteger(a)||!Number.isInteger(n)||a<0||n<1||a+n>maskWidth*maskHeight)throw Error('Invalid mask geometry');for(let i=a;i<a+n;i++){const k=i*4;img.data[k]=50;img.data[k+1]=211;img.data[k+2]=197;img.data[k+3]=235;}}
 ctx.putImageData(img,0,0);
}
function decodeWorkingMask(record){paintRecord(mask,record);}
function selectedMaskRegion(){return M.availableRegions().find(r=>r.id===S.selected);}
function refreshMaskLink(){const r=selectedMaskRegion();$('maskLinkStatus').textContent=r?'Selected: '+M.regionName(r)+' · '+r.label+(r.mask_rle?' · attached mask exists':''):'Select a region in Findings before attaching a working mask.';}
function attachWorkingMask(){
 const r=selectedMaskRegion();if(!r||!maskHasPaint())return toast('Select an active region and paint a working mask first.');
 let record;try{record=encodeWorkingMask();}catch(err){return toast(err.message);}
 if(!confirm('Attach the visible working mask to '+M.regionName(r)+'? The region will require review again.'))return;
 M.rememberEdit(true);r.mask_rle=record;r.mask_geometry_review_required=false;r.status='Edited';M.renderResults();M.draw();refreshMaskLink();toast('Mask attached to '+M.regionName(r)+'; review the boundary.');
}
function editMaskFor(id){const r=M.availableRegions().find(x=>x.id===id);if(!r||!mask)return toast('Open an image and select a current region.');if(maskHasPaint()&&!confirm('Replace the working mask? Any already attached region mask is preserved.'))return;M.chooseRegion(id);M.rememberEdit(true);mask.getContext('2d').clearRect(0,0,maskWidth,maskHeight);if(r.mask_rle){try{decodeWorkingMask(r.mask_rle);}catch(err){return toast(err.message);}}M.setTool('brush');selectView('vision');redrawOverlay();refreshMaskLink();toast('Refine the boundary, then Attach mask to region.');}
function loadWorkingMask(){
 const r=selectedMaskRegion();if(!r?.mask_rle)return toast('The selected region has no attached mask.');
 if(maskHasPaint()&&!confirm('Replace the current working mask with the selected region mask?'))return;
 M.rememberEdit(true);try{decodeWorkingMask(r.mask_rle);redrawOverlay();refreshMaskLink();toast('Loaded attached mask. Refine it, then attach the updated mask.');}catch(err){toast(err.message);}
}

function processMaskExport(){
 if(!S.image){toast('Load an image first.');return;}
 if(!maskHasPaint()){toast('Paint or select a region before exporting a mask.');return;}
 if(S.naturalWidth*S.naturalHeight>16e6){toast('High-resolution mask export needs offline tiled processing.');return;}
 const target=document.createElement('canvas');target.width=S.naturalWidth;target.height=S.naturalHeight;
 const c=target.getContext('2d',{willReadFrequently:true});
 c.imageSmoothingEnabled=false;c.drawImage(mask,0,0,S.naturalWidth,S.naturalHeight);
 const img=c.getImageData(0,0,target.width,target.height);
 for(let i=0;i<img.data.length;i+=4){const a=img.data[i+3]>70?255:0;
  img.data[i]=a;img.data[i+1]=a;img.data[i+2]=a;img.data[i+3]=255;}
 c.putImageData(img,0,0);
 target.toBlob(blob=>{if(!blob){toast('Mask generation failed');return;}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='mopec-'+currentId()+'-candidate-mask.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);
  toast('Candidate binary mask exported. Independent reference review remains required.');
 },'image/png');
}
function renderPreprocess(){
 const v=S.viewAdjustment;
 for(const [id,key,suffix] of [['brightness','brightness',''],['contrast','contrast','%'],['saturation','saturation','%']]){
  $(id).value=v[key];$(id+'Val').textContent=v[key]+suffix;
 }
 $('previewProcessed').checked=S.previewProcessed;
 $('useProcessedForAI').checked=S.useProcessedForAI;
 $('preprocessStatus').textContent=S.useProcessedForAI?'AI analysis will use an adjusted copy; original preserved.':'Original source preserved · AI defaults to original';
}
function wirePreprocess(){
 for(const id of ['brightness','contrast','saturation'])$(id).oninput=()=>{
  S.viewAdjustment[id]=Number($(id).value);S.previewProcessed=true;$('previewProcessed').checked=true;renderPreprocess();M.renderResults();M.draw();redrawOverlay();
 };
 $('previewProcessed').onchange=()=>{S.previewProcessed=$('previewProcessed').checked;M.draw();};
 $('useProcessedForAI').onchange=()=>{S.useProcessedForAI=$('useProcessedForAI').checked;renderPreprocess();M.renderResults();M.draw();};
 $('resetAdjustments').onclick=()=>{S.viewAdjustment={brightness:0,contrast:100,saturation:100};S.previewProcessed=false;S.useProcessedForAI=false;renderPreprocess();M.renderResults();M.draw();};
 const compare=$('compareOriginal');const down=()=>{originalPreview=S.previewProcessed;S.previewProcessed=false;M.draw();};
 const up=()=>{S.previewProcessed=originalPreview;M.draw();};
 compare.addEventListener('pointerdown',down);['pointerup','pointercancel','pointerleave'].forEach(event=>compare.addEventListener(event,up));
 compare.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();down();}});
 compare.addEventListener('keyup',up);
}
function detailedQuality(){
 if(!S.image)return;
 if(!S.qc)M.qc({show:false});
 const base=S.qc;
 const c=document.createElement('canvas'),f=Math.min(1,480/Math.max(S.naturalWidth,S.naturalHeight));
 const w=Math.max(1,Math.round(S.naturalWidth*f)),h=Math.max(1,Math.round(S.naturalHeight*f));
 c.width=w;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(S.image,0,0,w,h);
 const p=g.getImageData(0,0,w,h).data;
 const grid=6,tileW=w/grid,tileH=h/grid,corners=[];
 // A uniform mat can be used to estimate background. Do not mistake tissue/background
 // contrast for uneven illumination or classify bright mounting cards as specimen glare.
 const cornerSamples=[[.025,.025],[.975,.025],[.025,.975],[.975,.975]];
 for(const [nx,ny] of cornerSamples){
  let red=0,green=0,blue=0,count=0;
  const x0=Math.max(0,Math.floor(nx*w-w*.018)),x1=Math.min(w,Math.ceil(nx*w+w*.018));
  const y0=Math.max(0,Math.floor(ny*h-h*.018)),y1=Math.min(h,Math.ceil(ny*h+h*.018));
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*w+x)*4;red+=p[i];green+=p[i+1];blue+=p[i+2];count++;}
  corners.push([red/count,green/count,blue/count]);
 }
 const colDist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 const backgroundConsistent=corners.every(col=>colDist(col,corners[0])<58);
 const bg=corners[0].map((v,i)=>corners.reduce((sum,c)=>sum+c[i],0)/corners.length);
 const backgroundLums=corners.map(c=>.2126*c[0]+.7152*c[1]+.0722*c[2]);
 const lightingSpread=backgroundConsistent?
  +(Math.max(...backgroundLums)-Math.min(...backgroundLums)).toFixed(1):null;
 let tissueArea=0,clippedTissue=0;
 const hotspots=[];
 for(let ty=0;ty<grid;ty++)for(let tx=0;tx<grid;tx++){
   const x0=Math.floor(tx*tileW),x1=Math.min(w,Math.ceil((tx+1)*tileW));
   const y0=Math.floor(ty*tileH),y1=Math.min(h,Math.ceil((ty+1)*tileH));
   let count=0,whiteTissue=0;
   for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
     const i=(y*w+x)*4;
     const rgb=[p[i],p[i+1],p[i+2]],lum=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
     const likelyForeground=!backgroundConsistent||colDist(rgb,bg)>64;
     if(!likelyForeground)continue;
     count++;tissueArea++;
     if(lum>247&&Math.max(...rgb)-Math.min(...rgb)<30){whiteTissue++;clippedTissue++;}
   }
   if(count>30&&whiteTissue/count>.075)hotspots.push([tx/grid,ty/grid,1/grid,1/grid]);
 }
 const flags=[];
 if(S.naturalWidth<700||S.naturalHeight<480)flags.push('Low pixel dimensions — inspect the original at full resolution');
 if(base.bright_fraction>7)flags.push('Substantial bright clipping — verify whether tissue detail is obscured');
 if(base.dark_fraction>35)flags.push('Substantial dark clipping — review exposure and shadow detail');
 if(base.laplacian_variance<24)flags.push('Low edge-detail proxy — check focus with original image');
 if(lightingSpread!==null&&lightingSpread>34)flags.push('Possible uneven illumination across the background');
 if(hotspots.length)flags.push('Bright low-color areas detected — check highlighted tiles for possible glare');
 qcHotspots=hotspots;
 S.insightQc={flags,background_estimation:backgroundConsistent?'consistent corner mat':'unreliable',
   lighting_spread:lightingSpread,highlight_tiles:hotspots.length,
   approximate_foreground_fraction:+(tissueArea/(w*h)).toFixed(3),
   approximate_clipped_foreground_fraction:tissueArea?+(clippedTissue/tissueArea).toFixed(4):null,
   method:'rule_based_image_screen_not_clinically_validated',
   image_source:'unaltered_original',reviewer_action_required:true,
   camera_characteristics_and_diagnostic_adequacy_not_verified:true,checked_at:new Date().toISOString()};
 S.qc.flags=[...flags];S.qc.reviewer_assessment=S.qcDecision?.status||'Not assessed';M.renderResults();status('Image quality · '+flags.length+' review prompt(s)');renderQuality();redrawOverlay();
}
function renderQuality(){
 const b=$('qualityScore'),d=$('qualityDetails');
 if(!S.qc){b.textContent='NOT ASSESSED';b.className='quality-status';d.textContent='Run QC to check visible technical features. You must also review framing, scale, labels, color fidelity, completeness and orientation.';return;}
 const x=S.insightQc||{flags:S.qc.flags||[],lighting_spread:null,highlight_tiles:0},q=S.qc;
 b.textContent=S.qcDecision?(S.qcDecision.status==='accepted'?'REVIEWED · IMAGE RETAINED':'REVIEWED · '+S.qcDecision.status.toUpperCase()):(x.flags.length?'REVIEW REQUIRED · '+x.flags.length+' technical prompt(s)':'SCREENED · visual reviewer check still required');
 b.className='quality-status '+(S.qcDecision?.status==='accepted'?'ok':x.flags.length?'warn':'ok');
 d.innerHTML=(x.flags.length?'<ul>'+x.flags.map(f=>'<li>'+safe(f)+'</li>').join('')+'</ul>':'<p>No automated flags. Inspect focus, framing, scale and orientation.</p>')+'<details><summary>Technical measurements</summary><div class="metric"><span>Image dimensions</span><b>'+q.dimensions.join(' × ')+' px</b></div><div class="metric"><span>Bright / dark clipped</span><b>'+q.bright_fraction+'% / '+q.dark_fraction+'%</b></div><div class="metric"><span>Focus/edge indicator</span><b>'+q.laplacian_variance+'</b></div><div class="metric"><span>Lighting spread</span><b>'+(x.lighting_spread??'not measured')+'</b></div><div class="metric"><span>Potential glare tiles</span><b>'+(x.highlight_tiles??0)+'</b></div><small>Unvalidated pixel heuristics; not a clinical accept/reject.</small></details>';
 const qc=S.qcDecision;
 $('qualityDisposition').textContent=qc?'Operator decision: '+qc.status+' · '+(qc.reason||'no note supplied'):'No reviewer decision recorded.';
}
function qualityDecision(value){
 if(!S.image){toast('Open a source image before reviewing QC.');return;}
 if(!S.qc){toast('Run QC before recording a disposition.');return;}
 if(value==='accepted'){if(S.previewProcessed){toast('Inspect the unchanged original first. Restore original view before retaining.');return;}$('qcVisualConfirm').checked=true;}
 if(value!=='accepted'&&!$('qualityNote').value.trim()){toast('Provide a brief reason before flagging or excluding.');return;}
 S.qcDecision={status:value,reason:$('qualityNote').value.slice(0,500),operator_attested:true,expert_credentials_verified:false,
    time:new Date().toISOString(),source_image_id:currentId(),source_preserved:true};
 S.qc.reviewer_assessment=value;M.renderResults();renderQuality();toast(value==='accepted'?'Reviewer disposition recorded.':'Image flagged; original preserved, not removed from case history.');
}
function sourcesHtml(items){
 return items.map(s=>'<a href="'+s.url+'" target="_blank" rel="noopener noreferrer"><strong>'+safe(s.title)+'</strong><small>'+safe(s.detail)+'</small></a>').join('');
}
function renderDataset(){
 const catalog=S.catalog||[];
 $('datasetStats').textContent=catalog.length+' public gross-photo examples · not independently segmentation-labeled · permission must be checked per source';
 if(manifestAudit){
  const m=manifestAudit;
  $('datasetChecks').innerHTML='<strong>'+m.rows+' records · '+m.errors.length+' problem(s) · '+m.warnings.length+' warning(s)</strong>'+
  '<p>Split overlap: '+m.overlapping_cases+' · Mask labels pending independent review: '+m.masks_unverified+'</p>'+
  (m.errors.length?'<ul>'+m.errors.slice(0,8).map(z=>'<li>'+safe(z)+'</li>').join('')+'</ul>':'')+
  (m.warnings.length?'<ul>'+m.warnings.slice(0,5).map(z=>'<li>'+safe(z)+'</li>').join('')+'</ul>':'');
 }
}
function auditManifest(rows){
 const problems=[],warnings=[],cases=new Map(),bySource=new Set(),byFingerprint=new Map();
 let unverified=0,dups=0,missingSources=0;
 rows.forEach((r,i)=>{
   if(!r||typeof r!=='object'){problems.push('Row '+(i+1)+' is not an object');return;}
   const id=String(r.case_id||r.caseId||'').trim();
   const split=String(r.split||'').toLowerCase();
   const imageKey=String(r.image||r.image_url||r.source_url||'').trim();
   if(!id)problems.push('Row '+(i+1)+': missing anonymous case_id');
   if(!imageKey){problems.push('Row '+(i+1)+': missing image path');missingSources++;}
   if(!r.license)warnings.push('Row '+(i+1)+': unspecified license/rights');
   if(!r.source_url)warnings.push('Row '+(i+1)+': missing provenance link');
   if(!r.width||!r.height)warnings.push('Row '+(i+1)+': pixel dimensions unknown');
   if(!r.sha256)warnings.push('Row '+(i+1)+': no immutable file hash');
   if(!['train','validation','test'].includes(split))problems.push('Row '+(i+1)+': split not defined');
   if(id){if(cases.has(id)&&cases.get(id)!==split)problems.push('Case '+id+' appears in '+cases.get(id)+' and '+split);else cases.set(id,split);}
   if(imageKey&&bySource.has(imageKey)){dups++;warnings.push('Duplicate image source: '+imageKey.slice(0,80));}
   if(imageKey)bySource.add(imageKey);
   if(r.sha256){if(byFingerprint.has(r.sha256)&&byFingerprint.get(r.sha256)!==id)warnings.push('Same image hash used for multiple case IDs');byFingerprint.set(r.sha256,id);}
   if(r.mask&&!(r.expert_review==='reviewed'||r.annotation_status==='reviewed'))unverified++;
   if(r.mask&&r.mask_sha256===undefined)warnings.push('Row '+(i+1)+': reference mask fingerprint missing');
 });
 return {checked_at:new Date().toISOString(),rows:rows.length,errors:problems,warnings,
  overlapping_cases:problems.filter(z=>z.includes('appears in')).length,
  masks_unverified:unverified,duplicate_sources:dups,missing_images:missingSources,
  training_ready:false,
  note:'Metadata-only audit; cannot confirm image bytes, license permission, expert qualifications, masks, de-identification or clinical accuracy.'};
}
function auditCatalog(){
 const arr=(S.catalog||[]).map(x=>({case_id:'PUBLIC-'+x.id,image:x.url,source_url:x.url,license:x.license,
    organ:x.organ,split:null,expert_review:'not reviewed'}));
 manifestAudit=auditManifest(arr);
 // Missing splits and expert masks on a teaching catalog are expected and important.
 renderDataset();toast('Catalog metadata audited. Public teaching images are NOT a verified training set.');
}
function manifestFile(file){
 if(!file)return;
 if(file.size>1_500_000){toast('Manifest must be under 1.5 MB.');return;}
 const rd=new FileReader();rd.onload=()=>{
  try{
   const body=JSON.parse(String(rd.result));
   const rows=Array.isArray(body)?body:Array.isArray(body.cases)?body.cases:Array.isArray(body.records)?body.records:null;
   if(!rows||!rows.length)throw Error('Expected an array, cases, or records array');
   manifest=rows;manifestAudit=auditManifest(rows);renderDataset();toast('Manifest reviewed locally. '+manifestAudit.errors.length+' issue(s) found.');
  }catch(e){toast('Unable to read manifest: '+e.message);}
 };rd.readAsText(file);
}
function renderReference(){
 const maskLoaded=S.refFile?'User-supplied mask, provenance not independently checked':'No independent reference mask loaded';
 $('referenceState').textContent=maskLoaded+' · '+(S.manual.length+' manually drawn contour(s), '+S.regions.length+' rectangular proposal(s)');
}
function renderReview(){
 const ids=[...S.regions,...S.manual].filter(x=>x.status!=='Superseded');
 $('reviewSnapshot').innerHTML='<div class="metric"><span>Case ID</span><b>'+safe(currentId()||'none')+'</b></div>'+
 '<div class="metric"><span>Total current regions</span><b>'+ids.length+'</b></div>'+
 '<div class="metric"><span>Accepted</span><b>'+ids.filter(x=>x.status==='Accepted').length+'</b></div>'+
 '<div class="metric"><span>Edited / awaiting acceptance</span><b>'+ids.filter(x=>x.status==='Edited').length+'</b></div>'+'<div class="metric"><span>Rejected</span><b>'+ids.filter(x=>x.status==='Rejected').length+'</b></div>'+'<div class="metric"><span>Pending review</span><b>'+ids.filter(x=>x.status==='Pending').length+'</b></div>'+
 '<div class="metric"><span>Image QC</span><b>'+safe(S.qcDecision?.status||'Not reviewed')+'</b></div>'+
 '<div class="metric"><span>Segmentation overlay</span><b>'+(maskHasPaint()?'Manual candidate':'None')+'</b></div>'+
 '<p>Accepted annotations are not verified biological counts. Review the image and save a working description.</p>';
}
function renderClassification(){
 const c=S.humanClassification;$('classificationStatus').textContent=c?
  'Human reviewer selected: '+c.organ+' · '+c.finding+' (reviewer credentials not verified)':
  'No human classification recorded. Source captions and AI hypotheses are not reference standards.';
}
function saveClass(){
 if(!S.image){toast('Open a specimen first.');return;}
 const organ=$('organClass').value,finding=$('visualClass').value;
 if(!organ&&!finding){toast('Select at least one category.');return;}
 S.humanClassification={organ:organ||'unverified',finding:finding||'unspecified',human_review:true,reviewer_verified:false,time:new Date().toISOString()};
 renderClassification();toast('Human-supplied category recorded separately from model prediction.');
}
function stopQr(){
 if(qrTimer)cancelAnimationFrame(qrTimer);qrTimer=0;
 if(qrStream){qrStream.getTracks().forEach(t=>t.stop());qrStream=null;}
 const v=$('qrVideo');v.pause();v.srcObject=null;v.hidden=true;$('stopQrCamera').hidden=true;$('startQrCamera').hidden=false;
 qrScannerBusy=false;
}
function openQr(){
 $('qrDialog').showModal();$('qrStatus').textContent='Scan a DEMO code, or use a keyboard/USB QR scanner. Hospital-case lookup is not connected.';
 $('qrManual').focus();
}
function parseDemoCode(value){
 const raw=String(value||'').trim();
 let id=null;
 if(/^DEMO:/i.test(raw))id=raw.slice(5);
 if(/^mopec-demo:/i.test(raw))id=raw.slice(11);
 try{const u=new URL(raw);if(u.origin===location.origin&&u.searchParams.has('case'))id=u.searchParams.get('case');}catch{}
 if(!id||!S.catalog.some(v=>v.id===id))return null;
 return id;
}
function acceptQr(raw){
 const id=parseDemoCode(raw);
 if(!id){$('qrStatus').textContent='Only approved DEMO specimen IDs in the public catalog can be opened here. No patient/LIS access.';return;}
 stopQr();$('qrDialog').close();$('specimenSelect').value=id;
 $('specimenSelect').dispatchEvent(new Event('change',{bubbles:true}));
 selectView('capture');toast('Opened linked public demo specimen. No clinical case record was retrieved.');
}
async function startQr(){
 if(!navigator.mediaDevices?.getUserMedia){$('qrStatus').textContent='Camera unavailable. Use a keyboard/USB scanner or type the demo case ID.';return;}
 const native=typeof BarcodeDetector!=='undefined',local=typeof jsQR==='function';
 if(!native&&!local){$('qrStatus').textContent='QR decoder unavailable. Use keyboard/USB scanner or enter DEMO:case-id.';return;}
 try{
  qrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
  const v=$('qrVideo');v.hidden=false;v.srcObject=qrStream;await v.play();$('stopQrCamera').hidden=false;$('startQrCamera').hidden=true;
  let detector=null;try{if(native)detector=new BarcodeDetector({formats:['qr_code']});}catch{}
  if(!detector&&!local){stopQr();$('qrStatus').textContent='Native QR scanning is unsupported. Type DEMO:case-id.';return;}
  const scanCanvas=document.createElement('canvas'),scanCtx=scanCanvas.getContext('2d',{willReadFrequently:true});
  let last=0;
  async function tick(time){
   if(!qrStream)return;
   if(time-last>430&&!qrScannerBusy&&v.readyState>=2){last=time;qrScannerBusy=true;
     try{
      let raw=null;
      if(detector){
       const results=await detector.detect(v);raw=results?.[0]?.rawValue||null;
      }
      if(!raw&&local&&v.videoWidth&&v.videoHeight){
       const width=Math.min(640,v.videoWidth),height=Math.max(1,Math.round(width*v.videoHeight/v.videoWidth));
       if(scanCanvas.width!==width||scanCanvas.height!==height){scanCanvas.width=width;scanCanvas.height=height;}
       scanCtx.drawImage(v,0,0,width,height);
       const frame=scanCtx.getImageData(0,0,width,height);
       raw=jsQR(frame.data,width,height,{inversionAttempts:'attemptBoth'})?.data||null;
      }
      if(raw){acceptQr(raw);return;}
     }catch(e){$('qrStatus').textContent='QR not detected. Change angle, reduce glare, or enter the case code manually.';}
     finally{qrScannerBusy=false;}
   }
   if(qrStream)qrTimer=requestAnimationFrame(tick);
  }
  qrTimer=requestAnimationFrame(tick);
  $('qrStatus').textContent='Scanner active. Place the QR code fully inside the view. Decoding occurs locally in this browser.';
 }catch(e){stopQr();$('qrStatus').textContent='Camera permission denied or unavailable. Keyboard scanner/manual entry still works.';}
}

const DEMO_QR=[
"00000000000000000000000000000",
"00000000000000000000000000000",
"00111111100001010100111111100",
"00100000100101111110100000100",
"00101110101010110000101110100",
"00101110101100001110101110100",
"00101110101010100010101110100",
"00100000101111000100100000100",
"00111111101010101010111111100",
"00000000001010101110000000000",
"00101111100100000110111110000",
"00000110000100011010010010100",
"00101101110011111111101001100",
"00110111011100010001111001100",
"00011011111011101111101101100",
"00111000011100000011010010100",
"00100101110011100110000011100",
"00101001001101001101110100100",
"00101100110111000011111011100",
"00000000001010111010001110100",
"00111111100010011010101111100",
"00100000101010110010001001100",
"00101110101100101111111110100",
"00101110101100000010101111100",
"00101110101011100100010010100",
"00100000100001001111010000100",
"00111111101001000001101111100",
"00000000000000000000000000000",
"00000000000000000000000000000"
];
function demoQrSvg(){
 const bits=DEMO_QR.flatMap((row,y)=>[...row].map((c,x)=>c==='1'?'<rect x="'+x+'" y="'+y+'" width="1" height="1"/>':'' )).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" role="img" aria-label="QR code containing DEMO:kidney-cysts"><rect width="29" height="29" fill="#fff"/><g fill="#172e40">'+bits+'</g></svg>';
}
let captureStream=null,captureBlobUrl=null;
async function cameraStart(){
 if(!navigator.mediaDevices?.getUserMedia){$('captureStatus').textContent='Camera unavailable; use Import image.';return;}
 try{
  captureStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}}});
  const v=$('captureVideo');v.hidden=false;v.srcObject=captureStream;await v.play();
  $('captureStatus').textContent='Camera active. Review framing and position a verified physical scale if measurements will be needed.';
  $('takePhoto').disabled=!$('captureRights').checked;
 }catch(e){cameraStop();$('captureStatus').textContent='Camera permission denied or unsupported. Use Import image.';}
}
function cameraStop(){
 if(captureStream){captureStream.getTracks().forEach(t=>t.stop());captureStream=null;}
 const v=$('captureVideo');v.pause();v.srcObject=null;v.hidden=true;
 $('takePhoto').disabled=true;
}
async function cameraCapture(){
 if(!captureStream||!$('captureRights').checked){toast('Confirm research-image permission and start the camera first.');return;}
 const v=$('captureVideo');if(!v.videoWidth||!v.videoHeight){toast('Camera preview is not ready.');return;}
 const canvas=document.createElement('canvas');
 canvas.width=v.videoWidth;canvas.height=v.videoHeight;canvas.getContext('2d').drawImage(v,0,0);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93));
 if(!blob){toast('Unable to capture image.');return;}
 if(S.image&&(S.manual.length||S.regions.length||S.measurements.length)&&!confirm('Discard unexported annotations to open the camera image?'))return;
 const url=URL.createObjectURL(blob);
 const meta={id:'CAMERA-'+Date.now(),name:'Camera research capture',organ:'Unverified',origin:'Local device camera',
  license:'Operator-attested permission, unverified',kind:'local'};
 try{
  await M.loadImage(url,meta);
  if(captureBlobUrl)URL.revokeObjectURL(captureBlobUrl);
  captureBlobUrl=url;S.localConsent=false;
  cameraStop();$('captureDialog').close();selectView('quality');
  toast('Photograph captured locally. Run QC and verify scale before use.');
 }catch(e){URL.revokeObjectURL(url);toast('Capture failed: '+e.message);}
}
function init(){
 overlay=$('annotationOverlay');overlayCtx=overlay.getContext('2d');M.showLastTool=()=>{if(view==='capture')selectView('quality',false);};M.syncTool=tool=>{extTool=['brush','erase','wand','detect'].includes(tool)?tool:null;dragBox=null;paint=null;qa('[data-ext-tool]').forEach(t=>{const active=t.dataset.extTool===extTool;t.classList.toggle('active',active);t.setAttribute('aria-pressed',String(active));});};M.showMeasure=()=>selectView('measure');M.refreshMaskLink=refreshMaskLink;M.editMaskFor=editMaskFor;
 const cv=$('imageCanvas');cv.addEventListener('pointerdown',inputStart,true);cv.addEventListener('pointermove',inputMove,true);
 cv.addEventListener('pointerup',inputEnd,true);cv.addEventListener('pointercancel',event=>{if(!extTool)return;event.stopImmediatePropagation();dragBox=null;paint=null;redrawOverlay();},true);
 qa('[data-ext-tool]').forEach(b=>b.onclick=()=>{selectExtraTool(b.dataset.extTool);if(S.image)selectView('vision');});
 qa('[data-tool]').forEach(b=>b.addEventListener('click',()=>{
  extTool=null;qa('[data-ext-tool]').forEach(t=>{t.classList.remove('active');t.setAttribute('aria-pressed','false');});
  setTimeout(()=>{updatePolygonButtons();redrawOverlay();if(S.tool==='measure'&&!S.calibrating)selectView('measure');else if(S.tool==='polygon')selectView('vision');},10);
 }));
 const updatePolygonButtons=()=>{
  const active=S.tool==='polygon'&&!!S.image;
  $('finishOutlineBtn').hidden=!active;$('cancelOutlineBtn').hidden=!active;
 };
 $('finishOutlineBtn').onclick=()=>{M.finishOutline();updatePolygonButtons();};
 $('cancelOutlineBtn').onclick=()=>{if(S.drawing.length)M.rememberEdit();S.drawing=[];S.replacingId=null;M.setTool('move');M.draw();updatePolygonButtons();};
 $('undoBtn').addEventListener('click',()=>setTimeout(()=>{updatePolygonButtons();redrawOverlay();},20));
 M.highlightPanel=kind=>{qa('.nav-link[data-view]').forEach(b=>{const active=kind==='results'&&b.dataset.view==='vision';b.classList.toggle('active',active);b.setAttribute('aria-current',active?'page':'false');});};
 qa('.nav-link[data-view]').forEach(b=>b.onclick=()=>{if(b.dataset.view==='vision'){extTool=null;document.querySelector('[data-tool=select]').click();M.openResults();$('leftNav').classList.remove('open');}else{M.setTool('move');selectView(b.dataset.view);}});
 $('sidebarHelp').onclick=()=>{$('leftNav').classList.remove('open');M.helpDialog();};
 M.snapshotMask=()=>{if(!mask)return null;const copy=document.createElement('canvas');copy.width=mask.width;copy.height=mask.height;copy.getContext('2d').drawImage(mask,0,0);return copy;};M.restoreMask=copy=>{if(!mask)return;const ctx=mask.getContext('2d');ctx.clearRect(0,0,mask.width,mask.height);if(copy)ctx.drawImage(copy,0,0);redrawOverlay();};M.refreshOverlay=redrawOverlay;M.hasMask=maskHasPaint;
 $('themeToggle').onclick=()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';try{localStorage.setItem('insight-theme',dark?'dark':'light');}catch{}$('moreMenu').hidden=true;};try{const saved=localStorage.getItem('insight-theme');if(saved)document.documentElement.dataset.theme=saved;}catch{}
 $('closeInspector').onclick=()=>{M.setTool('move');selectView('capture');};
 $('navToggle').onclick=()=>$('leftNav').classList.toggle('open');
 $('assistantDock').onclick=()=>{if($('sidePanel').hidden)$('clippyBtn').click();else if($('chatView').hidden)$('clippyBtn').click();};
 $('scanCase').onclick=openQr;$('caseQrInline').onclick=openQr;
 $('capturePhoto').onclick=()=>{$('captureRights').checked=false;$('captureStatus').textContent='Confirm that the scene contains no restricted or patient-identifying data.';$('captureDialog').showModal();};
 $('openCaptureCamera').onclick=cameraStart;
 $('stopCaptureCamera').onclick=cameraStop;
 $('closeCapture').onclick=()=>{cameraStop();$('captureDialog').close();};
 $('takePhoto').onclick=cameraCapture;
 $('captureRights').onchange=()=>$('takePhoto').disabled=!$('captureRights').checked||!captureStream;
 $('captureDialog').addEventListener('close',cameraStop);
 $('demoQr').innerHTML=demoQrSvg();
 $('downloadDemoQr').onclick=()=>{
  const blob=new Blob([demoQrSvg()],{type:'image/svg+xml'}),url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='mopec-demo-kidney-qr.svg';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
 };

 $('closeQr').onclick=()=>{stopQr();$('qrDialog').close();};$('startQrCamera').onclick=startQr;
 $('stopQrCamera').onclick=stopQr;
 $('qrDialog').addEventListener('close',stopQr);
 $('resolveQr').onclick=()=>acceptQr($('qrManual').value);
 $('qrManual').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();acceptQr(e.target.value);}};
 $('qualityScan').onclick=()=>{if(!S.image)return toast('Open an image first.');M.qc({show:false});detailedQuality();};
 $('qcBtn').onclick=()=>{M.setTool('move');selectView('quality');if(!S.image)return toast('Open an image first.');M.qc({show:false});detailedQuality();};
 $('showQualityRegions').onchange=redrawOverlay;
 qa('[data-qc-decision]').forEach(b=>b.onclick=()=>qualityDecision(b.dataset.qcDecision));
 wirePreprocess();
 $('analysisNow').onclick=()=>$('aiBtn').click();
 $('brushSize').oninput=()=>$('brushVal').textContent=$('brushSize').value+' px';
 $('wandTolerance').oninput=()=>$('wandVal').textContent=$('wandTolerance').value;
 $('clearMask').onclick=()=>{if(!mask)return;if(maskHasPaint()&&!confirm('Clear the current manual segmentation overlay?'))return;
   M.rememberEdit(true);mask.getContext('2d').clearRect(0,0,maskWidth,maskHeight);redrawOverlay();toast('Manual paint mask cleared.');};
 $('exportMaskCombined').onclick=processMaskExport;$('saveRegionMask').onclick=attachWorkingMask;$('loadRegionMask').onclick=loadWorkingMask;
 $('saveClassification').onclick=saveClass;
 $('datasetSources').innerHTML=sourcesHtml(DATA_SOURCES);
 $('referenceResources').innerHTML=sourcesHtml(REFERENCES);
 $('datasetAudit').onclick=auditCatalog;
 $('manifestFile').onchange=e=>manifestFile(e.target.files?.[0]);
 $('auditManifest').onclick=()=>{if(!manifest)return toast('Import a JSON manifest first.');manifestAudit=auditManifest(manifest);renderDataset();};
 $('exportDatasetAudit').onclick=()=>{if(!manifestAudit)return toast('Run a dataset audit first.');M.downloadJson('mopec-dataset-screen.json',manifestAudit);};
 $('openTrainingDialog').onclick=()=>M.trainingDialog();
 $('downloadHandoff').onclick=()=>{if(!S.image)return toast('Open a case first.');
  const record=M.buildRecord();record.insight={qc_disposition:S.qcDecision,classification:S.humanClassification,enhancement:S.viewAdjustment,
   browser_segmentation_mask_present:maskHasPaint(),mask_not_expert_ground_truth:true};M.downloadJson('mopec-insight-case.json',record);};
 $('reviewAndExport').onclick=()=>M.reviewDialog();
 $('reviewRegions').onclick=()=>{M.setReviewView('regions');M.openResults();};
 $('specimenSelect').addEventListener('change',()=>{setTimeout(newImageLoaded,250);});
 const observer=new MutationObserver(()=>{newImageLoaded();renderPanel();});
 observer.observe($('caseName'),{childList:true,subtree:true,characterData:true});
 new ResizeObserver(()=>{redrawOverlay();}).observe($('imageStage'));
 selectView('capture');
 // On laptop the assistant is persistent; mobile uses the bottom right launcher.
 // Assistant stays available from the header; preserve the image area on first load.
 status('Choose a public specimen or import an authorized research image');
}
document.addEventListener('DOMContentLoaded',init,{once:true});
})();