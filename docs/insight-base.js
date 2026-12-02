/* Mopec Gross Copilot Focus: public/synthetic research only.
   No clinical claims, no implicit ground truth, no automatic AI actions. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const edits=[],redoes=[];
let editImage=null;
function snapshot(withMask=false){const fields=['drawing','measuring','measurements','manual','regions','selected','replacingId','mmPerPixel','scaleVerified','calibrationRecord'];const data={};for(const f of fields)data[f]=state[f]===undefined?null:JSON.parse(JSON.stringify(state[f]));return {data,analysisKey:state.analysisKey,mask:withMask?window.MopecInsightBridge?.snapshotMask?.():undefined,withMask};}
function rememberEdit(withMask=false){if(!state.image)return;if(editImage!==state.image){edits.length=redoes.length=0;editImage=state.image;}edits.push(snapshot(withMask));if(edits.length>14)edits.shift();while(edits.filter(x=>x.withMask).length>5)edits.splice(0,edits.findIndex(x=>x.withMask)+1);redoes.length=0;}
function restoreEdit(entry){const data=JSON.parse(JSON.stringify(entry.data));if(entry.analysisKey!==state.analysisKey)data.regions=[...data.regions.filter(x=>x.source==='Manual'),...state.regions.filter(x=>x.source!=='Manual')];Object.assign(state,data);if(state.tool!=='polygon'){state.drawing=[];state.replacingId=null;}if(state.tool!=='measure')state.measuring=[];if(entry.withMask)window.MopecInsightBridge?.restoreMask?.(entry.mask);renderResults();renderMeasurementList();draw();window.MopecInsightBridge?.refreshOverlay?.();}
function redo(){if(!redoes.length){toast('Nothing to redo.');return;}const entry=redoes.pop();edits.push(snapshot(entry.withMask));restoreEdit(entry);toast('Edit restored.');}

const state={
  catalog:[],entry:null,image:null,imageUrl:null,naturalWidth:0,naturalHeight:0,
  zoom:1,panX:0,panY:0,tool:'move',drawing:[],measuring:[],measurements:[],
  manual:[],regions:[],selected:null,qc:null,analysis:null,analysisKey:null,
  working:false,request:null,chatBusy:false,chatHistory:[],chatFeedback:[],
  refImage:null,refFile:null,maskMetrics:null,mmPerPixel:null,scaleVerified:false,
  localConsent:false,reviewStatus:'Pending',reviewNotes:'',researchId:'TEST-'+Date.now(),
  activePanel:null,showMenu:false,imageHash:null,modelMode:'scout',viewAdjustment:{brightness:0,contrast:100,saturation:100},previewProcessed:false,useProcessedForAI:false,qcDecision:null,humanClassification:null,detectorResults:[],trainingAudit:null
};
const canvas=$('imageCanvas'),ctx=canvas.getContext('2d',{alpha:false});
let geometry={x:0,y:0,width:0,height:0,scale:1},drag=null,toastTimeout=null,objectURL=null;
function toast(message){
 const el=$('toast');el.textContent=message;el.hidden=false;
 if(toastTimeout)clearTimeout(toastTimeout);
 toastTimeout=setTimeout(()=>el.hidden=true,3600);
}
function setStatus(message){$('statusText').textContent=message;}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));}
function safeUrl(v){try{const u=new URL(v);return u.protocol==='https:'?u.href:'#';}catch{return '#';}}
function openDialog(title,html,wire){
 $('dialogTitle').textContent=title;$('dialogContent').innerHTML=html;
 const d=$('dialog');if(!d.open)d.showModal();
 if(typeof wire==='function')wire();
}
function closeDialog(){$('dialog').close();}
function hideMenu(){$('moreMenu').hidden=true;$('moreBtn').setAttribute('aria-expanded','false');}
function setPanel(kind){
 if((kind==='results'||kind==='chat')&&state.image&&state.tool!=='select'&&state.tool!=='move')setTool('select');
 state.activePanel=kind;
 if(kind==='results'||kind==='chat')window.MopecInsightBridge?.highlightPanel?.(kind);
 if(kind==='tools'&&window.MopecInsightBridge?.showLastTool)window.MopecInsightBridge.showLastTool();
 $('inspector').hidden=kind!=='tools';
 $('sidePanel').hidden=!kind;
 $('resultsView').hidden=kind!=='results';
 $('chatView').hidden=kind!=='chat';
 $('panelTitle').textContent=kind==='chat'?'Mopec Insight':kind==='tools'?'Image tools':'Image findings';
 $('panelKicker').textContent=kind==='chat'?'Assistant':kind==='tools'?'Workspace':'Review';
 $('toolsTab').setAttribute('aria-pressed',String(kind==='tools'));
 $('clippyBtn').setAttribute('aria-expanded',kind==='chat'?'true':'false');
 $('resultsBtn').setAttribute('aria-expanded',kind==='results'?'true':'false');
 // Preserve conversation position when switching tabs.
 if(!kind)$('sidePanel').classList.remove('expanded');
 $('findingsTab')?.setAttribute('aria-pressed',String(kind==='results'));$('assistantTab')?.setAttribute('aria-pressed',String(kind==='chat'));
 resize();
}
function openResults(){setPanel('results');renderResults();}
function currentAnalysisKey(){return state.entry?.id+'|native-v5|'+(state.localizationProfile||'morphology')+'|'+JSON.stringify(state.useProcessedForAI?state.viewAdjustment:null);}
function analysisCurrent(){return !!state.analysis&&state.analysisKey===currentAnalysisKey();}
function resetCase(){
 state.regionSerial={AI:0,M:0};state.measureSerial=0;state.reviewView='assessment';state.linkMeasurement=false;state.measureRegionId=null;state.lastRegionId=null;state.suppressAutoRegion=false;state.selectedMeasurement=null;setReviewView('assessment');
 state.regionContextId=null;state.quantification=null;state.modelComparisons=[];state.grossDoc=null;state.calibrationRecord=null;state.localizationRuns=[];$('localizationAudit').hidden=true;state.calibrating=false;state.calibrationPoints=[];$('regionContext').hidden=true;
 state.isolateBox=false;$('isolateBox').checked=false;$('showBoxLabels').checked=state.layerOptions?.labels!==false;$('compareReference').hidden=true;state.analysisLatencyMs=null;state.analysisTiming=null;$('analysisClock').hidden=true;
 if(state.request)state.request.abort();
 if(state.chatRequest)state.chatRequest.abort();
 state.chatRequest=null;state.chatBusy=false;state.insightQc=null;state.replacingId=null;edits.length=redoes.length=0;editImage=null;
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
 Object.assign(state,{image:null,imageUrl:null,naturalWidth:0,naturalHeight:0,zoom:1,panX:0,panY:0,
 drawing:[],measuring:[],measurements:[],manual:[],regions:[],selected:null,qc:null,
 analysis:null,analysisKey:null,working:false,request:null,chatHistory:[],chatFeedback:[],
 refImage:null,refFile:null,maskMetrics:null,mmPerPixel:null,scaleVerified:false,
 reviewStatus:'Pending',reviewNotes:'',researchId:'TEST-'+Date.now()});
 $('sendBtn').disabled=false;$('cancelChat').hidden=true;$('aiBtn').disabled=false;$('aiBtn').innerHTML="<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"m15 15 3 3\"/></svg> Analyze image";$('rerunAnalysis').hidden=true;$('cancelAiBtn').hidden=true;
 $('qcSummary').hidden=true;$('modelSummary').hidden=true;
 $('imageContext').hidden=true;$('stageTools').hidden=true;
 $('emptyState').hidden=false;
 $('chatMessages').innerHTML='<div class="chat-intro">Ask about the image, visible structures, image quality, or research references. Answers are not approved clinical SOPs.</div>';
 $('regionCount').textContent='';$('resultsCount').textContent='';
 setPanel(null);resize();
}
function loadImage(src,meta){
 return new Promise((resolve,reject)=>{
  const img=new Image();img.crossOrigin=src.startsWith('blob:')?null:'anonymous';
  img.onload=()=>{
   resetCase();
   state.entry=meta;state.image=img;state.viewAdjustment={brightness:0,contrast:100,saturation:100};state.previewProcessed=false;state.useProcessedForAI=false;state.qcDecision=null;state.humanClassification=null;state.imageUrl=src;state.naturalWidth=img.naturalWidth;state.naturalHeight=img.naturalHeight;
   state.localConsent=meta.kind==='catalog';setTool('move');
   $('caseName').textContent=meta.name;
   $('caseSource').textContent=(meta.organ||'Organ not established')+' · '+(meta.origin||'Local image')+' · '+(meta.license||'Rights unverified');
   $('includeImage').checked=true; // Current image questions inspect the image by default; user can turn it off for text-only.
   $('emptyState').hidden=true;$('imageContext').hidden=false;$('stageTools').hidden=false;
   $('imageBadge').textContent=img.naturalWidth+' × '+img.naturalHeight+' px';
   $('underbarRight').textContent=meta.kind==='catalog'?'Public reference · research only':'Locally selected · do not upload patient data';
   setStatus('Image ready · QC not reviewed · no AI analysis');
   fit();renderResults();resolve(true);
  };
  img.onerror=()=>reject(new Error('Image could not be opened. Check that the source is available.'));
  img.src=src;
 });
}
async function catalog(){
 try{
  const res=await fetch('/api/catalog',{cache:'no-store'});
  if(!res.ok)throw Error('Public catalog unavailable');
  const items=await res.json();state.catalog=items.filter(x=>x.id&&x.name);
  const options='<option value="">Select a public specimen…</option>'+state.catalog.map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.organ+' · '+x.name)+'</option>').join('');
  $('specimenSelect').innerHTML=options;
  const id=new URLSearchParams(location.search).get('case');
  if(id&&state.catalog.some(x=>x.id===id))$('specimenSelect').value=id;
  if(new URLSearchParams(location.search).get('demo')==='1'){if(!$('specimenSelect').value)$('specimenSelect').value='kidney-cysts';await openSelected();return;}
  // Case selection and loading are deliberate user actions, never an automatic diagnosis.
  setStatus('Choose a specimen to begin');
 }catch(e){$('specimenSelect').innerHTML='<option value="">Public catalog unavailable</option>';toast(e.message);}
}
async function openSelected(){
 const selected=$('specimenSelect').value||'kidney-cysts';
 const item=state.catalog.find(x=>x.id===selected);
 if(!item){toast('Choose a public specimen or import an authorized image.');return;}
 if(hasUnsaved()&&!confirm('Opening another image will discard unsaved research annotations. Continue?'))return;
 try{
  setStatus('Opening sourced photograph…');
  await loadImage('/api/specimen?id='+encodeURIComponent(item.id),{...item,kind:'catalog'});
 }catch(e){setStatus('Cannot open public image');toast(e.message);}
}
function hasUnsaved(){return !!state.quantification||!!state.modelComparisons?.length||!!state.grossDoc|| state.manual.length>0||state.regions.length>0||state.drawing.length>0||!!state.qcDecision||!!state.humanClassification||!!window.MopecInsightBridge?.hasMask?.()||state.chatHistory.length>0||state.measurements.length>0;}
function openFileChooser(){$('fileInput').click();}
async function importImage(file){
 if(!file)return;
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>25_000_000){toast('Use a JPEG/PNG/WebP file under 25 MB.');return;}
 openDialog('Import research image',
  '<p>This public demo has no hospital authorization. Do not upload patient identifiers, specimen labels, restricted data or unapproved Mopec images.</p>'+
  '<p><strong>'+escapeHtml(file.name)+'</strong> · '+Math.round(file.size/1024)+' KB</p>'+
  '<label class="checkline"><input type="checkbox" id="importConsent">I confirm this image is public, synthetic, or explicitly approved for this demo and free of patient identifiers.</label>'+
  '<div class="action-row"><button type="button" class="button subtle" id="importCancel">Cancel</button><button type="button" class="button strong" id="importContinue" disabled>Open locally</button></div>',()=>{
   $('importConsent').onchange=()=>$('importContinue').disabled=!$('importConsent').checked;
   $('importCancel').onclick=closeDialog;
   $('importContinue').onclick=async()=>{
    closeDialog();if(hasUnsaved()&&!confirm('Discard current unsaved annotations?'))return;
    const url=URL.createObjectURL(file);
    try{await loadImage(url,{id:'LOCAL-'+Date.now(),name:'Imported research image',organ:'Unverified',origin:'Local browser',license:'User-asserted permission; not independently verified',kind:'local'});objectURL=url;state.localConsent=false;
      toast('Opened locally. Cloud AI remains disabled until separately authorized.');}
    catch(e){URL.revokeObjectURL(url);toast(e.message);}
   };
  });
}
function permissionThen(work){
 if(!state.image){toast('Open an image first.');return;}
 if(state.entry.kind==='catalog'||state.localConsent)return work();
 openDialog('Cloud AI permission',
  '<p>The requested analysis sends a resized copy of this image to the hosted model. This public research service must not receive patient data or proprietary images without authorization.</p>'+
  '<label class="checkline"><input type="checkbox" id="remotePermission">I have permission to send this public/synthetic or explicitly authorized de-identified research image to the provider.</label>'+
  '<div class="action-row"><button class="button subtle" id="remoteCancel">Cancel</button><button class="button strong" id="remoteContinue" disabled>Allow this image</button></div>',()=>{
  $('remotePermission').onchange=()=>$('remoteContinue').disabled=!$('remotePermission').checked;
  $('remoteCancel').onclick=closeDialog;
  $('remoteContinue').onclick=()=>{state.localConsent=true;closeDialog();work();};
 });
}
function resize(){
 const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
 const dpr=Math.min(2,window.devicePixelRatio||1);
 canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);draw();
}
function geom(){
 const w=canvas.clientWidth||500,h=canvas.clientHeight||500;
 if(!state.image)return {x:0,y:0,width:0,height:0,scale:1};
 const scale=Math.min((w-28)/state.naturalWidth,(h-28)/state.naturalHeight)*state.zoom;
 return {x:(w-state.naturalWidth*scale)/2+state.panX,y:(h-state.naturalHeight*scale)/2+state.panY,
 width:state.naturalWidth*scale,height:state.naturalHeight*scale,scale};
}
function fit(){state.zoom=1;state.panX=0;state.panY=0;draw();}
function zoomBy(factor){
 if(!state.image)return;
 state.zoom=Math.max(.2,Math.min(12,state.zoom*factor));draw();
}
function fitLabel(text,maxWidth,measure){let s=String(text||'Region').replace(/\s+/g,' ').trim();if(measure(s)<=maxWidth)return s;while(s.length>1&&measure(s+'…')>maxWidth)s=s.slice(0,-1);return s+'…';}
function draw(){
 const w=canvas.clientWidth||500,h=canvas.clientHeight||500;
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#353b40';ctx.fillRect(0,0,w,h);
 if(!state.image)return;
 geometry=geom();
 ctx.save();if(state.previewProcessed){const v=state.viewAdjustment;ctx.filter=`brightness(${100+v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%)`;}ctx.drawImage(state.image,geometry.x,geometry.y,geometry.width,geometry.height);ctx.restore();
 const display=(x,y)=>({x:geometry.x+x*geometry.scale,y:geometry.y+y*geometry.scale});
 const labels=[];
 for(const r of state.regions){
  if(state.layerOptions?.regions===false)continue;
  if(r.status==='Rejected'||r.status==='Superseded')continue;
  if(state.isolateBox&&state.selected&&state.selected!==r.id)continue;
  if(r.source==='AI'&&(!analysisCurrent()||(r.analysis_input&&r.analysis_input!==state.analysisKey)))continue;
  const x=geometry.x+r.box[0]/1000*geometry.width,y=geometry.y+r.box[1]/1000*geometry.height;
  const width=r.box[2]/1000*geometry.width,height=r.box[3]/1000*geometry.height;
  ctx.save();ctx.strokeStyle=r.status==='Accepted'?'#83e5c8':r.review_tier==='broad'?'#a6c9eb':r.review_tier==='uncertain'?'#f3b98c':'#f0cd78';ctx.lineWidth=state.selected===r.id?3:1.5;ctx.globalAlpha=state.selected&&state.selected!==r.id ? .62 : 1;
  ctx.setLineDash(r.status==='Accepted'?[]:r.review_tier==='broad'?[3,6]:[7,5]);ctx.strokeRect(x,y,width,height);ctx.setLineDash([]);
  if(state.layerOptions?.labels!==false&&x+width>0&&y+height>0&&x<w&&y<h)labels.push({r,x,y,width,height});
  if(state.selected===r.id&&state.tool==='select'){ctx.fillStyle='#fff';ctx.strokeStyle='#365e70';for(const [a,z] of [[x,y],[x+width,y],[x,y+height],[x+width,y+height]]){ctx.fillRect(a-4,z-4,8,8);ctx.strokeRect(a-4,z-4,8,8);}}ctx.restore();
 }
 // Render labels after the boxes, clipped to the viewer and prioritized by selection.
 const occupied=[];ctx.save();ctx.font='600 12px "Segoe UI",sans-serif';ctx.textBaseline='middle';
 labels.sort((a,b)=>Number(b.r.id===state.selected)-Number(a.r.id===state.selected));
 for(const a of labels){const {r,x,y,width,height}=a;const prefix=regionName(r);const text=fitLabel(($('allLabels').checked||state.selected===r.id)?prefix+' · '+r.label:prefix,Math.max(25,Math.min(230,w-24)),s=>ctx.measureText(s).width);const tw=ctx.measureText(text).width+16,th=24;if(tw>w-8)continue;const xx=Math.max(4,Math.min(w-tw-4,x));const options=[y-th-3,y+3,y+height+3,y+height-th-3].map(v=>Math.max(4,Math.min(h-th-4,v)));const yy=options.find(v=>!occupied.some(o=>xx<o.x+o.w&&xx+tw>o.x&&v<o.y+o.h&&v+th>o.y));if(yy===undefined)continue;occupied.push({x:xx,y:yy,w:tw,h:th});ctx.fillStyle='#17252deb';ctx.fillRect(xx,yy,tw,th);ctx.fillStyle=r.status==='Accepted'?'#83e5c8':'#f0cd78';ctx.fillRect(xx,yy,3,th);ctx.fillStyle='#fff';ctx.fillText(text,xx+9,yy+th/2);}
 ctx.restore();
 const polygon=(points,color,dashed)=>{
  if(!points.length)return;ctx.save();ctx.lineWidth=2.5;ctx.strokeStyle=color;ctx.fillStyle=color+'24';ctx.setLineDash(dashed?[6,5]:[]);
  ctx.beginPath();points.forEach((p,i)=>{const q=display(p.x,p.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});
  if(!dashed&&points.length>=3){ctx.closePath();ctx.fill();}ctx.stroke();ctx.restore();
 };
 if(state.layerOptions?.contours!==false)state.manual.forEach(r=>{if(r.status!=='Rejected'&&r.status!=='Superseded'&&(!state.isolateBox||!state.selected||state.selected===r.id)){polygon(r.points,r.status==='Accepted'?'#85e2c3':r.id===state.selected?'#f0cd78':'#73c6e7',false);if(state.layerOptions?.labels!==false){const q=display(r.points[0].x,r.points[0].y);const text=regionName(r)+(state.selected===r.id?' · '+r.label:'');ctx.save();ctx.font='600 12px sans-serif';const label=fitLabel(text,Math.max(25,Math.min(230,w-24)),s=>ctx.measureText(s).width),tw=ctx.measureText(label).width+12,xx=Math.max(0,Math.min(w-tw,q.x)),yy=Math.max(0,Math.min(h-22,q.y-22));ctx.fillStyle='#17252d';ctx.fillRect(xx,yy,tw,22);ctx.fillStyle='#fff';ctx.fillText(label,xx+6,yy+15);ctx.restore();}}});
 polygon(state.drawing,'#f8d19b',true);
 for(const m of state.measurements){
  if(state.layerOptions?.measurements===false||m.hidden)continue;
  const a=display(m.a.x,m.a.y),b=display(m.b.x,m.b.y);
  ctx.strokeStyle='#fff0ad';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='13px "Segoe UI",sans-serif';ctx.fillText((m.display_id?m.display_id+' · ':'')+labelMeasure(m),b.x+7,b.y-9);
 }
 if((state.calibrating?state.calibrationPoints:state.measuring).length===1){const p=(state.calibrating?state.calibrationPoints:state.measuring)[0];const a=display(p.x,p.y);
  ctx.strokeStyle='#fff0ad';ctx.beginPath();ctx.arc(a.x,a.y,5,0,2*Math.PI);ctx.stroke();}
 $('zoomLabel').textContent=state.zoom===1?'Fit':Math.round(geometry.scale*100)+'%';$('zoomLabel').title='Display scale: '+Math.round(geometry.scale*100)+'% of original pixels';window.MopecInsightBridge?.refreshOverlay?.();
}
function measurementSnapshot(){return state.measurements.map(m=>({id:m.id,name:m.name,region_id:m.region_id||null,length:labelMeasure(m),region_geometry_review_required:!!m.region_geometry_review_required,a:m.a,b:m.b}));}
function renderMeasurementList(){
 const list=$('measurementList');if(!list)return;$('measureStatus').textContent=state.scaleVerified&&state.mmPerPixel>0?'Operator-calibrated · '+state.mmPerPixel.toPrecision(4)+' mm/px':'Uncalibrated · lengths in pixels. Calibrate against a ruler in the tissue plane.';$('linkMeasurement').checked=!!state.linkMeasurement;const linked=availableRegions().find(r=>r.id===(state.measureRegionId||state.selected));$('measureLinkStatus').textContent=state.linkMeasurement?(linked?'Next line → '+regionName(linked)+' · '+linked.label:'Select a finding first.'):'Next line is unassigned.';
 list.replaceChildren();if(!state.measurements.length){list.textContent='No measurements. Select two points on the image.';return;}for(const m of state.measurements){const row=document.createElement('div');row.className='measurement-row';const title=document.createElement('strong');title.textContent=m.name||m.display_id||'Distance';const v=document.createElement('p');v.textContent=labelMeasure(m)+(m.region_geometry_review_required?' · region edited; verify endpoints':'');const r=availableRegions().find(r=>r.id===m.region_id);if(r)v.textContent+=' · '+regionName(r);else if(m.region_id)v.textContent+=' · linked region archived';row.append(title,v);const actions=document.createElement('div');actions.className='measurement-actions';for(const [label,fn] of [...(m.region_geometry_review_required?[['Confirm endpoints',()=>{rememberEdit();m.region_geometry_review_required=false;renderMeasurementList();draw();}]]:[]),['Rename',()=>{const name=prompt('Measurement name',m.name||'Distance');if(name?.trim()){rememberEdit();m.name=name.trim().slice(0,80);renderMeasurementList();draw();}}],[m.hidden?'Show':'Hide',()=>{rememberEdit();m.hidden=!m.hidden;renderMeasurementList();draw();}],['Delete',()=>{rememberEdit();state.measurements=state.measurements.filter(x=>x!==m);renderMeasurementList();draw();}]]){const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.onclick=fn;actions.append(btn);}row.append(actions);list.append(row);}
}
function labelMeasure(m){
 const pixels=Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y);
 return state.scaleVerified&&state.mmPerPixel? (pixels*state.mmPerPixel).toFixed(2)+' mm (manual calibration)':Math.round(pixels)+' px (uncalibrated)';
}
function point(e){
 const rect=canvas.getBoundingClientRect(),g=geom();
 const x=(e.clientX-rect.left-g.x)/g.scale,y=(e.clientY-rect.top-g.y)/g.scale;
 return {x,y,within:x>=0&&y>=0&&x<state.naturalWidth&&y<state.naturalHeight};
}
function setTool(tool){
 const old=state.tool;if(old!==tool){if(old==='polygon'&&state.drawing.length){state.drawing=[];state.replacingId=null;toast('Unfinished outline cleared.');}if(old==='measure')state.measuring=[];}
 state.tool=tool;window.MopecInsightBridge?.syncTool?.(tool);
 if(tool!=='measure'){state.calibrating=false;state.calibrationPoints=[];}
 if($('drawPicker'))$('drawPicker').value=['polygon','brush','erase','detect','wand'].includes(tool)?tool:'';
 canvas.style.cursor=tool==='select'?'default':tool==='move'?'grab':'crosshair';
 $('calibrateBtn').hidden=tool!=='measure';
 for(const el of document.querySelectorAll('[data-tool]')){
  const on=el.dataset.tool===tool;el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));
 }
 canvas.classList.toggle('tool-polygon',tool==='polygon');canvas.classList.toggle('tool-measure',tool==='measure');
 $('measureHint').textContent=tool==='polygon'?'Tap points, then press Enter or Finish outline.':tool==='measure'?'Choose two points; measurements are pixels until calibrated.':'';
 const btn=document.querySelector('[data-tool="polygon"]');btn.setAttribute('aria-label','Outline');$('finishOutlineBtn').hidden=tool!=='polygon';$('cancelOutlineBtn').hidden=tool!=='polygon';
 draw();
}
function finishOutline(){
 if(state.drawing.length<3||polygonArea(state.drawing)<=0){toast('Trace a nonzero area using at least three points.');return;}
 const previous=state.replacingId?[...state.regions,...state.manual].find(x=>x.id===state.replacingId&&x.status!=='Superseded'&&x.status!=='Rejected'):null;
 const name=prompt('Label this visible region (no diagnosis required):',previous?.label||'Visible region');
 if(name===null)return;
 rememberEdit();
 state.manual.push({id:'M'+Date.now(),label:name.trim().slice(0,70)||'Visible region',points:state.drawing.map(p=>({x:p.x,y:p.y})),status:'Pending',created_at:new Date().toISOString()});
 if(previous){const traced=state.manual.at(-1);traced.display_id=regionName(previous);if(previous.mask_rle)traced.previous_mask_reference=previous.id;traced.derived_from=previous.id;for(const m of state.measurements)if(m.region_id===previous.id){m.region_id=traced.id;m.region_geometry_review_required=true;}traced.trace_origin=previous.source==='AI'?'Human traced from AI proposal':'Human retrace';previous.prior_status=previous.status;previous.status='Superseded';state.replacingId=null;}
 chooseRegion(state.manual.at(-1).id);state.drawing=[];state.replacingId=null;setTool('move');setReviewView('regions');setStatus('Manual outline added · review before training');renderResults();openResults();
}
function undo(){if(!edits.length){toast('Nothing to undo.');return;}const entry=edits.pop();redoes.push(snapshot(entry.withMask));restoreEdit(entry);toast('Edit undone.');}
canvas.addEventListener('pointerdown',e=>{
 if(!state.image)return;
 const p=point(e);
 if(state.tool==='select'&&p.within){
  const g=geom(),nx=p.x/state.naturalWidth*1000,ny=p.y/state.naturalHeight*1000,tx=12/g.width*1000,ty=12/g.height*1000;
  const visible=state.regions.filter(r=>r.box&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey)))&&r.status!=='Rejected'&&r.status!=='Superseded'&&state.layerOptions?.regions!==false&&(!state.isolateBox||!state.selected||state.selected===r.id));
  const selected=visible.find(r=>r.id===state.selected);let handle=null;
  if(selected){const [x,y,w,h]=selected.box;for(const [a,z,k] of [[x,y,'nw'],[x+w,y,'ne'],[x,y+h,'sw'],[x+w,y+h,'se']])if(Math.abs(nx-a)<=tx&&Math.abs(ny-z)<=ty){handle=k;break;}}
  const hit=handle?selected:visible.filter(r=>nx>=r.box[0]&&nx<=r.box[0]+r.box[2]&&ny>=r.box[1]&&ny<=r.box[1]+r.box[3]).sort((a,b)=>a.box[2]*a.box[3]-b.box[2]*b.box[3])[0];
  if(hit)chooseRegion(hit.id);else{const contour=state.manual.filter(r=>r.status!=='Rejected'&&r.status!=='Superseded'&&state.layerOptions?.contours!==false&&(!state.isolateBox||r.id===state.selected)).find(r=>pointInContour(p,r.points));if(contour)chooseRegion(contour.id);else{state.regionContextId=null;state.suppressAutoRegion=true;syncRegionChip(null);}renderResults();draw();return;}draw();
  drag={kind:'box',id:hit.id,handle,start:[nx,ny],box:[...hit.box],status:hit.status,original:hit.original_box,changed:false};canvas.setPointerCapture(e.pointerId);renderResults();return;
 }
 if(state.tool==='move'){drag={x:e.clientX,y:e.clientY,px:state.panX,py:state.panY};canvas.setPointerCapture(e.pointerId);return;}
 if(!p.within)return;
 if(state.tool==='polygon'){rememberEdit();state.drawing.push(p);setTool('polygon');}
 if(state.tool==='measure'){
  if(state.calibrating){state.calibrationPoints.push(p);if(state.calibrationPoints.length===2){const [a,z]=state.calibrationPoints;state.calibrating=false;state.calibrationPoints=[];finishCalibration(a,z);}else setStatus('Select the second ruler mark');draw();return;}
  rememberEdit();state.measuring.push(p);
  if(state.measuring.length===2){
   if(Math.hypot(state.measuring[0].x-state.measuring[1].x,state.measuring[0].y-state.measuring[1].y)<1){state.measuring=[];draw();return toast('Choose two distinct endpoints.');}
   const linked=state.linkMeasurement?availableRegions().find(r=>r.id===(state.measureRegionId||state.selected)):null;const n=state.measureSerial=(state.measureSerial||0)+1;state.measurements.push({id:'MEAS-'+Date.now()+'-'+n,display_id:'D'+String(n).padStart(2,'0'),name:'Distance '+n,region_id:linked?.id||null,a:state.measuring[0],b:state.measuring[1]});state.measuring=[];renderMeasurementList();
   setStatus('Measurement recorded · '+labelMeasure(state.measurements.at(-1)));
  }
  draw();
 }
});
canvas.addEventListener('pointermove',e=>{
 if(!drag)return;if(drag.kind==='box'){
  const item=state.regions.find(r=>r.id===drag.id);if(!item)return;const p=point(e),dx=p.x/state.naturalWidth*1000-drag.start[0],dy=p.y/state.naturalHeight*1000-drag.start[1];
  if(!drag.changed&&Math.hypot(dx,dy)<2)return;if(!drag.changed){rememberEdit();drag.changed=true;item.original_box=item.original_box||[...item.box];}
  let [x,y,w,h]=drag.box;const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  if(!drag.handle){x=clamp(x+dx,0,1000-w);y=clamp(y+dy,0,1000-h);}else{let r=x+w,d=y+h;if(drag.handle.includes('w'))x=clamp(x+dx,0,r-12);else r=clamp(r+dx,x+12,1000);if(drag.handle.includes('n'))y=clamp(y+dy,0,d-12);else d=clamp(d+dy,y+12,1000);w=r-x;h=d-y;}
  item.box=[x,y,w,h];item.status='Edited';if(item.mask_rle)item.mask_geometry_review_required=true;for(const m of state.measurements)if(m.region_id===item.id)m.region_geometry_review_required=true;draw();return;
 }state.panX=drag.px+e.clientX-drag.x;state.panY=drag.py+e.clientY-drag.y;draw();
});
function finishDrag(){if(drag?.kind==='box'&&drag.changed){renderResults();setStatus('Box edited · review its location before export');}drag=null;}
canvas.addEventListener('pointerup',finishDrag);canvas.addEventListener('pointercancel',()=>{if(drag?.kind==='box'&&drag.changed){const r=state.regions.find(x=>x.id===drag.id);if(r){r.box=drag.box;r.status=drag.status;if(drag.original)r.original_box=drag.original;else delete r.original_box;}edits.pop();draw();renderResults();}drag=null;});
canvas.addEventListener('dblclick',e=>{if(state.tool==='polygon'){e.preventDefault();if(state.drawing.length>=3)finishOutline();}});
canvas.addEventListener('wheel',e=>{if(!state.image)return;e.preventDefault();zoomBy(e.deltaY>0?.9:1.1);},{passive:false});
document.addEventListener('keydown',e=>{
 if($('dialog').open)return;
 if($('qrDialog').open||$('captureDialog').open)return;
 if(e.key==='Escape'){if(state.calibrating){state.calibrating=false;state.calibrationPoints=[];draw();setStatus('Calibration cancelled');return;}if(state.activePanel){setPanel(null);return;}if(state.drawing.length){state.drawing=[];setTool('move');}}
 if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
 if(e.key==='Enter'&&state.tool==='polygon'){e.preventDefault();finishOutline();}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
 if(e.key.toLowerCase()==='f'&&state.image)fit();
 if(state.image&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('qrDialog').open&&!$('captureDialog').open){const k=e.key.toLowerCase();const selectors={v:'[data-tool=select]',h:'[data-tool=move]',b:'[data-ext-tool=detect]',p:'[data-tool=polygon]',m:'[data-tool=measure]'};if(selectors[k]){e.preventDefault();document.querySelector(selectors[k])?.click();}}
});
function encodeImage(maxDim=700){
 if(!state.image)return null;
 const scale=Math.min(1,maxDim/Math.max(state.naturalWidth,state.naturalHeight));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(state.naturalWidth*scale));c.height=Math.max(1,Math.round(state.naturalHeight*scale));
 const x=c.getContext('2d');if(state.useProcessedForAI){const v=state.viewAdjustment;x.filter=`brightness(${100+v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%)`;}x.drawImage(state.image,0,0,c.width,c.height);
 return c.toDataURL('image/jpeg',.73);
}
function encodeRegion(box){const [x,y,w,h]=box.map(v=>v/1000);const left=Math.max(0,x-w*.1),top=Math.max(0,y-h*.1),right=Math.min(1,x+w*1.1),bottom=Math.min(1,y+h*1.1);const sw=(right-left)*state.naturalWidth,sh=(bottom-top)*state.naturalHeight;const f=Math.min(1,1000/Math.max(sw,sh));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*f));c.height=Math.max(1,Math.round(sh*f));c.getContext('2d').drawImage(state.image,left*state.naturalWidth,top*state.naturalHeight,sw,sh,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.83);}

function exactDetectorCrop(box){
 const [x,y,w,h]=box.map(v=>v/1000);const sw=w*state.naturalWidth,sh=h*state.naturalHeight,f=Math.min(1,480/Math.max(sw,sh));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*f));c.height=Math.max(1,Math.round(sh*f));const ctx=c.getContext('2d');if(state.useProcessedForAI){const v=state.viewAdjustment;ctx.filter='brightness('+(100+v.brightness)+'%) contrast('+v.contrast+'%) saturate('+v.saturation+'%)';}ctx.drawImage(state.image,x*state.naturalWidth,y*state.naturalHeight,sw,sh,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82);
}
function boxIoU(a,b){const i=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));return i/(a[2]*a[3]+b[2]*b[3]-i||1);}
function repeatability(old,now){
 const pairs=[];for(let i=0;i<old.length;i++)for(let j=0;j<now.length;j++)if(old[i].target_id===now[j].target_id){const iou=boxIoU(old[i].box,now[j].box);if(iou>=.5)pairs.push({i,j,iou});}
 pairs.sort((a,b)=>b.iou-a.iou);const a=new Set(),b=new Set(),matched=[];for(const p of pairs)if(!a.has(p.i)&&!b.has(p.j)){a.add(p.i);b.add(p.j);matched.push(p.iou);}
 return {previous:old.length,current:now.length,matched:matched.length,mean_matched_iou:matched.length?matched.reduce((s,x)=>s+x,0)/matched.length:null,threshold:.5,not_accuracy:true};
}


function fastProposals(raw){
 const sorted=(raw||[]).filter(x=>geometryOK(x)&&!x.scope_warning&&x.crop_check!=='disagrees'&&x.crop_check!=='distributed').map(x=>{
  const label=String(x.label||'Visible structure').replace(/^Possible /i,'').replace(/Discrete nodular region/i,'Rounded structure');
  return {...x,label,review_tier:'uncertain',crop_check:'not_checked',rationale:x.model==='Local pixel contrast v1'?x.rationale:'AI-localized visible feature; confirm its location and identity.'};
 }).sort((a,b)=>Number(/cyst/i.test(b.label))-Number(/cyst/i.test(a.label))||a.box[1]-b.box[1]||a.box[0]-b.box[0]);
 const kept=[];for(const x of sorted){if(kept.some(y=>boxIoU(x.box,y.box)>.55))continue;kept.push(x);if(kept.length>=12)break;}
 return kept;
}
function mergeFastRegions(existing,candidates,key,model,now,retainPending=false){
 const active=existing.filter(r=>r.source==='AI'&&r.analysis_input===key&&!['Rejected','Superseded'].includes(r.status));
 const preserved=active.filter(r=>['Accepted','Edited'].includes(r.status));
 const used=new Set();const next=[];
 for(const x of candidates){if(preserved.some(r=>geometryOK(r)&&boxIoU(r.box,x.box)>.55))continue;
  const match=active.filter(r=>r.status==='Pending'&&!used.has(r.id)&&geometryOK(r)&&boxIoU(r.box,x.box)>.55).sort((a,b)=>boxIoU(b.box,x.box)-boxIoU(a.box,x.box))[0];
  if(match)used.add(match.id);
  next.push({id:match?.id||'AI-'+now+'-'+next.length,display_id:match?.display_id,label:x.label,rationale:x.rationale,box:[...x.box],original_box:[...x.box],status:'Pending',source:'AI',model:x.model||model,analysis_input:key,target_id:x.target_id,crop_check:'not_checked',review_tier:'uncertain'});
 }
 return [...existing.filter(r=>!used.has(r.id)).map(r=>r.source==='AI'&&r.status!=='Superseded'&&!preserved.includes(r)&&!(retainPending&&active.includes(r))?{...r,status:'Superseded',prior_status:r.status}:r),...next];
}
async function boundedInsight(path,payload,parent,ms,{diagnostics=false}={}){
 const child=new AbortController(),stop=()=>child.abort();if(parent.signal.aborted)stop();else parent.signal.addEventListener('abort',stop,{once:true});const timer=setTimeout(stop,ms);
 const failure=(type,error,http=0,searches=[])=>diagnostics?{status:'failed',type,error,http,searches,candidates:[],scope_excluded:[]}:null;
 try{const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:child.signal});const value=await response.json().catch(()=>null);return response.ok&&value?value:failure(value?.type||'http_error',value?.error||'AI endpoint did not return valid data.',response.status,value?.searches||[]);}catch{return failure(child.signal.aborted?'timeout':'network_error',child.signal.aborted?'AI request reached its deadline.':'Network request failed.');}finally{clearTimeout(timer);parent.signal.removeEventListener('abort',stop);}
}

function geometryOK(x){const a=x?.box;return Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&a[0]>=0&&a[1]>=0&&a[2]>0&&a[3]>0&&a[0]+a[2]<=1000.01&&a[1]+a[3]<=1000.01;}
function displayProposals(raw,broad=[]){
 const items=[];const add=x=>{if(!geometryOK(x))return;if(items.some(y=>boxIoU(x.box,y.box)>.72))return;items.push(x);};
 for(const x of raw.filter(x=>x.crop_check==='agrees'&&!x.scope_warning))add({...x,review_tier:'individual',rationale:'Detector and crop check agree; review the location and label.'});
 for(const x of raw.filter(x=>['uncertain','unavailable'].includes(x.crop_check)&&!x.scope_warning))add({...x,review_tier:'uncertain',label:'Possible '+String(x.label||'visible feature').toLowerCase(),rationale:'Detector located a candidate; crop verification '+(x.crop_check==='unavailable'?'was unavailable.':'was inconclusive.')+' Inspect before accepting.'});
 // Broad search areas are retained in localization audit only, never as ordinary findings.
 return items.slice(0,12);
}
function summarizeProposals(items){
 const individual=items.filter(x=>x.review_tier==='individual').length,uncertain=items.filter(x=>x.review_tier==='uncertain').length,broad=items.filter(x=>x.review_tier==='broad').length;
 return items.length?individual+' individual proposals, '+uncertain+' uncertain candidates, '+broad+' broad search regions.':'No usable coordinates returned by the detector.';
}
async function automaticTileSearch(result,ctrl,key,image){
 const broad=(result.scope_excluded||[]).filter(geometryOK);
 const narrow=(result.candidates||[]).filter(geometryOK);
 if(narrow.filter(x=>x.review_tier==='individual').length>=3&&!broad.length)return;
 if(result.localization_error)return;
 const counts={};for(const r of broad)counts[r.target_id]=(counts[r.target_id]||0)+1;
 const focus=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0]||'rounded';
 const profile=state.localizationProfile||'morphology';if(profile==='renal_landmarks'&&!broad.length)return;
 const tiles=splitRegionTiles([0,0,1000,1000]);
 const batches=await Promise.all(tiles.map(async tile=>{try{
 const r=await fetch('/api/insight/detect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:tileCrop(tile),profile,target_id:focus}),signal:ctrl.signal});if(!r.ok)throw Error('tile unavailable');const v=await r.json();
 return {status:v.status,items:(v.candidates||[]).filter(geometryOK).map(x=>({...x,box:mapTileBox(tile,x.box),refinement_source:tile})),broad_count:(v.scope_excluded||[]).length};
 }catch{return {status:'failed',items:[],broad_count:0};}}));
 if(ctrl.signal.aborted||state.image!==image||currentAnalysisKey()!==key)return;
 const kept=[];for(const x of batches.flatMap(x=>x.items)){if(!geometryOK(x)||narrow.some(y=>y.review_tier==='individual'&&boxIoU(x.box,y.box)>.55)||kept.some(y=>boxIoU(x.box,y.box)>.55))continue;kept.push(x);}
 const extra={status:batches.some(x=>x.status==='failed'||x.status==='partial')?'partial':'preliminary',candidates:kept.slice(0,8).map((x,i)=>({...x,id:'D'+(i+1)})),scope_excluded:[],searches:[],review_budget_excluded:Math.max(0,kept.length-8)};
 await reviewDetectorCrops(extra,ctrl,key,image);
 if(ctrl.signal.aborted||state.image!==image||currentAnalysisKey()!==key)return;
 result.auto_refinement={target:focus,tiles:batches.map(x=>({status:x.status,proposals:x.items.length,broad_count:x.broad_count})),raw_candidates:extra.raw_candidates,displayed:extra.candidates};
 const combined=[...narrow.filter(x=>x.review_tier==='individual'),...extra.candidates.filter(x=>x.review_tier==='individual'),...narrow.filter(x=>x.review_tier==='uncertain'),...extra.candidates.filter(x=>x.review_tier==='uncertain'),...narrow.filter(x=>x.review_tier==='broad'),...extra.candidates.filter(x=>x.review_tier==='broad')];
 result.candidates=combined.filter((x,i)=>!combined.slice(0,i).some(y=>boxIoU(x.box,y.box)>.72)).slice(0,12);
 result.status='partial';result.morphology=summarizeProposals(result.candidates)+' Finer-scale search attempted; review the complete image.';
}

async function reviewDetectorCrops(result,ctrl,key,image){
 const valid=(result.candidates||[]).filter(x=>x&&/^D\d{1,2}$/.test(x.id)&&Array.isArray(x.box)&&x.box.length===4&&x.box.every(Number.isFinite)&&x.box[0]>=0&&x.box[1]>=0&&x.box[2]>0&&x.box[3]>0&&x.box[0]+x.box[2]<=1000.01&&x.box[1]+x.box[3]<=1000.01).slice(0,12);
 const batches=[];for(let i=0;i<valid.length;i+=4)batches.push(valid.slice(i,i+4));
 const groups=await Promise.all(batches.map(async batch=>{if(ctrl.signal.aborted||state.image!==image||currentAnalysisKey()!==key)return [];try{const response=await fetch('/api/insight/check-crops',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({crops:batch.map(x=>({id:x.id,target_id:x.target_id,image:exactDetectorCrop(x.box)}))}),signal:ctrl.signal});if(!response.ok)throw Error('Crop check unavailable');const v=await response.json();return Array.isArray(v.checks)?v.checks:[];}catch{return batch.map(x=>({id:x.id,check:'unavailable'}));}}));
 const checks=groups.flat();result.raw_candidates=valid.map(x=>({...x,crop_check:checks.find(z=>z.id===x.id)?.check||'unavailable'}));result.crop_checks=result.raw_candidates.map(x=>({id:x.id,check:x.crop_check}));
 result.candidates=displayProposals(result.raw_candidates,result.scope_excluded||[]);
 for(const x of result.candidates){if(result.candidates.some(y=>x.id!==y.id&&x.target_id!==y.target_id&&boxIoU(x.box,y.box)>=.55)){x.overlap_warning=true;x.rationale+=' Overlaps another category; resolve during review.';}}
 const withheld=result.raw_candidates.filter(x=>x.crop_check==='disagrees').length;
 const incomplete=result.candidates.some(x=>x.review_tier!=='individual')||result.status==='partial'||result.review_budget_excluded>0||(result.scope_excluded||[]).length>0||result.searches?.some(x=>x.truncated||x.invalid_count>0)||result.crop_checks.some(x=>x.check==='uncertain'||x.check==='unavailable'||x.check==='distributed');
 result.status=incomplete?'partial':result.candidates.length?'preliminary':'no_localized_proposals';
 result.morphology=summarizeProposals(result.candidates)+' '+(withheld?withheld+' rejected by crop check. ':'');
 result.morphology+=(incomplete?'Search incomplete; review the whole photograph. ':'')+'This does not establish normal tissue or exclude other findings.';
}


function splitRegionTiles(box){
 const [x,y,w,h]=box,tw=w*.60,th=h*.60;return [[x,y,tw,th],[x+w-tw,y,tw,th],[x,y+h-th,tw,th],[x+w-tw,y+h-th,tw,th]];
}
function mapTileBox(tile,box){
 return [tile[0]+box[0]*tile[2]/1000,tile[1]+box[1]*tile[3]/1000,box[2]*tile[2]/1000,box[3]*tile[3]/1000];
}
function tileCrop(box){
 const [x,y,w,h]=box.map(v=>v/1000),sw=w*state.naturalWidth,sh=h*state.naturalHeight;
 const f=Math.min(1,960/Math.max(sw,sh)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(sw*f));cv.height=Math.max(1,Math.round(sh*f));const ctx=cv.getContext('2d');
 if(state.useProcessedForAI){const v=state.viewAdjustment;ctx.filter='brightness('+(100+v.brightness)+'%) contrast('+v.contrast+'%) saturate('+v.saturation+'%)';}
 ctx.drawImage(state.image,x*state.naturalWidth,y*state.naturalHeight,sw,sh,0,0,cv.width,cv.height);return cv.toDataURL('image/jpeg',.88);
}
function refineBroadDialog(){
 if(state.working||!analysisCurrent())return;
 const broad=(state.analysis.scope_excluded||[]).filter(x=>x.box?.length===4);
 if(!broad.length)return toast('No broad candidates available for refinement.');
 openDialog('Refine broad regions','<p>Search four overlapping crops of a broad candidate for smaller individual structures. Existing reviewed annotations remain unchanged. This experimental search is not a complete count.</p><div class="field"><label for="refineTarget">Search region</label><select id="refineTarget">'+broad.map((r,i)=>'<option value="'+i+'">'+escapeHtml(r.label)+' · broad candidate '+(i+1)+'</option>').join('')+'</select></div><div class="action-row"><button id="runRefine" class="button strong">Search smaller regions</button></div><p id="refineStatus" role="status"></p>',()=>{
 $('runRefine').onclick=()=>{const picked=broad[Number($('refineTarget').value)];permissionThen(()=>runRefine(picked));};
 });
}
async function runRefine(target){
 if(!target||state.working||!analysisCurrent())return;
 const ctrl=new AbortController(),key=currentAnalysisKey(),image=state.image,started=performance.now();state.request=ctrl;state.working=true;
 $('aiBtn').disabled=true;$('refineBroad').disabled=true;$('cancelAiBtn').hidden=false;
 const timer=setTimeout(()=>ctrl.abort('timeout'),12000);
 closeDialog();setStatus('Searching four smaller regions…');
 try{
  const tiles=splitRegionTiles(target.box);const batches=await Promise.all(tiles.map(async tile=>{try{const res=await fetch('/api/insight/detect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:tileCrop(tile),profile:state.localizationProfile||'morphology',target_id:target.target_id}),signal:ctrl.signal});if(!res.ok)throw Error('unavailable');const v=await res.json();return {tile,status:v.status,candidates:(v.candidates||[]).map(r=>({...r,box:mapTileBox(tile,r.box)})),scope_excluded:v.scope_excluded||[]};}catch{return {tile,status:'failed',candidates:[]};}}));
  if(ctrl.signal.aborted||state.image!==image||currentAnalysisKey()!==key||state.request!==ctrl)return;
  const existing=availableRegions().filter(r=>r.box);const kept=[];
  for(const candidate of batches.flatMap(x=>x.candidates)){if(!Array.isArray(candidate.box)||candidate.box.length!==4||!candidate.box.every(Number.isFinite)||candidate.box[0]<0||candidate.box[1]<0||candidate.box[2]<=0||candidate.box[3]<=0||candidate.box[0]+candidate.box[2]>1000.01||candidate.box[1]+candidate.box[3]>1000.01)continue;if(existing.some(x=>boxIoU(x.box,candidate.box)>.5)||kept.some(x=>boxIoU(x.box,candidate.box)>.5))continue;kept.push(candidate);}
  const raw=kept.slice(0,12).map((x,i)=>({...x,id:'D'+(i+1)}));const result={status:batches.some(x=>x.status==='failed'||x.status==='partial')?'partial':'preliminary',candidates:raw,searches:[],scope_excluded:[],review_budget_excluded:Math.max(0,kept.length-12)};
  result.raw_candidates=raw;result.candidates=fastProposals(raw);if(ctrl.signal.aborted||state.image!==image||currentAnalysisKey()!==key||state.request!==ctrl)return;
  const selected=result.candidates.map((x,i)=>({id:'AI-TILE-'+Date.now()+'-'+i,label:x.label,rationale:x.rationale,review_tier:x.review_tier||'uncertain',box:x.box,original_box:[...x.box],status:'Pending',source:'AI',model:state.analysis.model,analysis_input:key,target_id:x.target_id,crop_check:x.crop_check,refinement_source:target.box}));
  state.regions.push(...selected);ensureRegionNames();
  state.localizationRuns=[...(state.localizationRuns||[]),{at:new Date().toISOString(),input_key:key,method:'four overlapping tiles',target:target.target_id,parent_box:target.box,tiles:batches.map(x=>({tile:x.tile,status:x.status,raw:x.candidates.length,scope_excluded:x.scope_excluded?.length||0})),proposals:result.raw_candidates,displayed:result.candidates,status:result.status,elapsed_ms:Math.round(performance.now()-started)}].slice(-6);
  if(selected.length){chooseRegion(selected[0].id);state.analysis.refined_count=(state.analysis.refined_count||0)+selected.length;}setReviewView('regions');openResults();draw();setStatus(selected.length+' additional individual proposals · '+(result.status==='partial'?'incomplete search · ':'')+'review required');toast(selected.length?selected.length+' additional proposals added without replacing your review.':'No additional isolated regions passed the checks. Existing findings preserved.');
 }catch(err){if(state.request===ctrl)toast('Refinement failed. Original analysis preserved.');}
 finally{clearTimeout(timer);if(state.request===ctrl){state.request=null;state.working=false;$('aiBtn').disabled=false;$('cancelAiBtn').hidden=true;$('refineBroad').disabled=false;if(ctrl.signal.aborted)setStatus('Region refinement cancelled · existing work preserved');}}
}

function localContrastProposals(){
 try{if(!window.MopecLocalizer||!state.image)return {status:'unsupported',candidates:[],reason:'Local pixel engine unavailable'};const scale=Math.min(1,480/Math.max(state.naturalWidth,state.naturalHeight)),cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(state.naturalWidth*scale));cv.height=Math.max(1,Math.round(state.naturalHeight*scale));const ctx=cv.getContext('2d',{willReadFrequently:true});if(state.useProcessedForAI){const v=state.viewAdjustment;ctx.filter='brightness('+(100+v.brightness)+'%) contrast('+v.contrast+'%) saturate('+v.saturation+'%)';}ctx.drawImage(state.image,0,0,cv.width,cv.height);return window.MopecLocalizer.propose(ctx.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height);}catch{return {status:'unsupported',candidates:[],reason:'Image pixels could not be read locally'};}
}
function detectionDisposition(raw,previous){
 const cloud=Array.isArray(raw?.candidates)?fastProposals(raw.candidates).filter(x=>x.model!=='Local pixel contrast v1'&&!String(x.target_id||'').startsWith('local_')):[];
 const incomplete=!raw||raw.status==='failed'||raw.status==='partial'||raw.searches?.some(x=>x.status==='failed'||x.invalid_count>0);
 if(cloud.length)return {candidates:cloud,mode:'cloud',retainPending:!!incomplete};
 const validPrevious=previous.filter(x=>x.model!=='Local pixel contrast v1'&&!String(x.target_id||'').startsWith('local_'));
 if(validPrevious.length)return {candidates:[],mode:'retained',retainPending:true};
 return {candidates:[],mode:'empty',retainPending:true};
}
function analyze({force=false}={}){
 permissionThen(async()=>{
 if(state.working||!state.image)return;
 const inputImage=state.image,analysisKey=currentAnalysisKey(),startedAt=performance.now();
 if(!force&&analysisCurrent()&&state.analysis.candidates?.length&&state.analysis.localization_mode==='cloud'&&state.analysis.status==='preliminary'){state.layerOptions=state.layerOptions||{regions:true,labels:true,contours:true,measurements:true,mask:true,opacity:28};state.layerOptions.regions=true;draw();openResults();return;}
 const ctrl=new AbortController();state.request=ctrl;state.working=true;
 const button=$('aiBtn'),buttonHTML=button.innerHTML;button.disabled=true;button.textContent='Analyzing…';$('cancelAiBtn').hidden=false;
 const clock=$('analysisClock');clock.hidden=false;let phase='Finding structures';setStatus('Locating visible structures…');
 const tick=setInterval(()=>{if(state.request===ctrl)clock.textContent=phase+' · '+((performance.now()-startedAt)/1000).toFixed(1)+' s';},250);
 const current=()=>state.request===ctrl&&state.image===inputImage&&currentAnalysisKey()===analysisKey&&!ctrl.signal.aborted;
 let published=false;
 try{
  const image=encodeImage(1280);if(!image)throw Error('Could not prepare image');
  const encodedAt=performance.now(),organ=state.entry?.kind==='catalog'?String(state.entry.organ||'Unknown'):'',source=organ?'Organ hint only: '+organ:'Unlabeled gross specimen photograph';
  // Old pixel proposals are not AI detections. Keep reviewed records in audit, never show unreviewed pixel boxes as findings.
  state.regions=state.regions.map(r=>r.source==='AI'&&(r.model==='Local pixel contrast v1'||String(r.target_id||'').startsWith('local_'))&&r.status==='Pending'?{...r,status:'Superseded',prior_status:r.status}:r);
  const priorRegions=state.regions.filter(r=>r.source==='AI'&&r.analysis_input===analysisKey&&!['Rejected','Superseded'].includes(r.status)&&r.model!=='Local pixel contrast v1'&&!String(r.target_id||'').startsWith('local_'));
  const priorAssessment=analysisCurrent()?state.analysis.interpretation:null;
  const raw=await boundedInsight('/api/insight/detect',{image,profile:state.localizationProfile||'morphology',organ_hint:/kidney|renal/i.test(organ)?'kidney':null},ctrl,9500,{diagnostics:true});
  if(!current())return;
  const decision=detectionDisposition(raw,priorRegions);
  const detectedAt=performance.now(),result=raw&&Array.isArray(raw.candidates)?raw:{status:'partial',model:'Localization unavailable',candidates:[],searches:[],scope_excluded:[],review_budget_excluded:0,localization_error:'Cloud detector unavailable or timed out.'};
  result.raw_candidates=result.candidates||[];result.candidates=decision.candidates;result.localization_mode=decision.mode;result.retained_count=decision.mode==='retained'?priorRegions.length:0;result.localization_error=raw?.status==='failed'?(raw.error||'Cloud localization failed.'):null;result.failure_type=raw?.type||null;
  result.crop_checks=[];result.status=decision.mode!=='cloud'||decision.retainPending?'partial':'preliminary';
  result.localization_summary=decision.mode==='cloud'?result.candidates.length+' cloud-localized candidates for review. '+(decision.retainPending?'Incomplete search; previous findings retained.':''):decision.mode==='retained'?priorRegions.length+' previous AI proposals retained. '+(result.localization_error||'No new usable coordinates.'):'No new AI findings. '+(result.localization_error||'The detector returned no usable locations.')+' This does not establish absence of a finding.';
  result.morphology=result.localization_summary;result.interpretation_pending=true;
  const previous=(state.localizationRuns||[]).filter(r=>r.input_key===analysisKey&&!r.method).at(-1);result.repeatability=previous?{...repeatability(previous.displayed,result.candidates),incomplete_run:previous.status==='partial'||result.status==='partial'}:null;
  state.analysis=result;state.analysisKey=analysisKey;state.analysisLatencyMs=Math.round(detectedAt-startedAt);state.analysisTiming={encode_ms:Math.round(encodedAt-startedAt),request_ms:Math.round(detectedAt-encodedAt),parse_ms:0};
  if(result.candidates.length)state.regions=mergeFastRegions(state.regions,result.candidates,analysisKey,result.model||'Unknown',Date.now(),decision.retainPending);
  state.layerOptions=state.layerOptions||{regions:true,labels:true,contours:true,measurements:true,mask:true,opacity:28};state.layerOptions.regions=true;
  ensureRegionNames();
  const selected=availableRegions().find(r=>r.id===state.selected)||availableRegions().find(r=>r.source==='AI');
  if(selected)chooseRegion(selected.id);else {state.selected=null;state.regionContextId=null;state.lastRegionId=null;syncRegionChip(null);}
  state.isolateBox=false;$('isolateBox').checked=false;setReviewView(availableRegions().length?'regions':'assessment');renderResults();openResults();draw();published=true;
  const detectionStatus=decision.mode==='cloud'?result.candidates.length+' AI proposals':decision.mode==='retained'?priorRegions.length+' previous proposals retained · '+(result.localization_error||'no new locations'):(result.localization_error||'No usable AI locations');
  setStatus(detectionStatus+' · '+(state.analysisLatencyMs/1000).toFixed(1)+' s · assessment loading');phase='Preparing assessment';
  const answer=['rate_limited','not_configured'].includes(result.failure_type)?null:await boundedInsight('/api/insight/interpret',{image:encodeImage(960),source},ctrl,15000,{diagnostics:true});if(!current())return;result.interpretation_error=answer?.status==='failed'?answer.error:result.failure_type==='rate_limited'?'Skipped because the shared Cloudflare AI service is rate-limited.':null;
  result.interpretation_pending=false;
  result.interpretation=answer?.answer?{answer:String(answer.answer),sources:answer.sources||[],model:answer.model||null,type:answer.type}:priorAssessment||null;
  result.interpretation_reused=!answer?.answer&&!!priorAssessment;
  result.interpretation_elapsed_ms=Math.round(performance.now()-startedAt);
  state.localizationRuns=[...(state.localizationRuns||[]),{at:new Date().toISOString(),input_key:analysisKey,interpretation:result.interpretation,model:result.model,searches:result.searches,checks:[],proposals:result.raw_candidates,scope_excluded:result.scope_excluded||[],displayed:result.candidates,repeatability:result.repeatability,status:result.status,elapsed_ms:state.analysisLatencyMs,interpretation_elapsed_ms:result.interpretation_elapsed_ms}].slice(-6);
  renderResults();draw();setStatus(detectionStatus+' · '+(state.analysisLatencyMs/1000).toFixed(1)+' s'+(result.interpretation_reused?' · previous assessment retained':result.interpretation?' · assessment ready':' · assessment unavailable'));
 }catch(err){if(state.request===ctrl&&!ctrl.signal.aborted){setStatus(published?'Regions retained · assessment unavailable':'Analysis unavailable · retry');toast(err.message);}}
 finally{clearInterval(tick);if(state.request===ctrl){if(state.analysis?.interpretation_pending){state.analysis.interpretation_pending=false;renderResults();}state.working=false;state.request=null;clock.hidden=true;button.disabled=false;button.innerHTML=buttonHTML;$('cancelAiBtn').hidden=true;$('refineBroad').disabled=false;if(ctrl.signal.aborted)setStatus('Analysis cancelled · existing findings retained');}}
 });
}
function qc({show=true}={}){
 if(!state.image){toast('Open an image first.');return;}
 const c=document.createElement('canvas'),max=384,scale=Math.min(1,max/Math.max(state.naturalWidth,state.naturalHeight));
 c.width=Math.max(1,Math.round(state.naturalWidth*scale));c.height=Math.max(1,Math.round(state.naturalHeight*scale));
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(state.image,0,0,c.width,c.height);
 const data=x.getImageData(0,0,c.width,c.height).data,N=c.width*c.height;
 const gray=new Float32Array(N);let mean=0,bright=0,dark=0;
 for(let i=0;i<N;i++){const j=i*4;const g=.2126*data[j]+.7152*data[j+1]+.0722*data[j+2];
  gray[i]=g;mean+=g;if(g>=247)bright++;if(g<=12)dark++;}
 mean/=N;bright=100*bright/N;dark=100*dark/N;
 let sharp=0,n=0;
 for(let y=1;y<c.height-1;y++)for(let xx=1;xx<c.width-1;xx++){
  const k=y*c.width+xx;const lap=4*gray[k]-gray[k-1]-gray[k+1]-gray[k-c.width]-gray[k+c.width];sharp+=lap*lap;n++;
 }
 sharp=n?sharp/n:0;
 const flags=[];
 if(state.naturalWidth<600||state.naturalHeight<400)flags.push('Small image dimensions: inspect detail before annotation');
 if(bright>7)flags.push('Bright/clipped pixels may obscure detail');
 if(dark>38)flags.push('Dark/clipped areas may obscure detail');
 if(sharp<35)flags.push('Low edge detail: confirm focus visually');
 state.qc={type:'heuristic_screen',dimensions:[state.naturalWidth,state.naturalHeight],mean_brightness:+mean.toFixed(1),
  bright_fraction:+bright.toFixed(1),dark_fraction:+dark.toFixed(1),laplacian_variance:+sharp.toFixed(1),
  flags,thresholds_validated:false,reviewer_assessment:'Not assessed',time:new Date().toISOString()};
 setStatus('Image QC screen completed · '+flags.length+' prompt(s) to review');
 renderResults();if(show)openResults();
}
function reviewRegion(id,decision){
 const item=state.regions.find(r=>r.id===id)||state.manual.find(r=>r.id===id);
 if(decision==='Redraw'){
  if(!item||!availableRegions().includes(item))return;chooseRegion(id);setTool('polygon');state.replacingId=id;state.drawing=[];setPanel(null);
  toast('Trace the corrected boundary on the image. Finish with Enter.');return;
 }
 if(!item)return;
 if(decision==='Accepted'&&item.review_tier==='broad'){toast('Broad search regions are not individual findings. Trace a specific structure or rename and classify it manually first.');return;}
 if(decision==='Accepted'&&item.mask_geometry_review_required){if(!confirm('The box was edited after the mask was attached. Confirm that the attached mask still matches this region.'))return;}
 if(decision==='Edited'){const label=prompt('Correct the region label:',item.label);if(label===null)return;rememberEdit();item.label=label.trim().slice(0,70)||item.label;if(item.review_tier==='broad'&&label.trim()&&label.trim()!=='Broad feature region')item.review_tier='operator_labeled';}else rememberEdit();
 item.status=decision;if(decision==='Accepted')item.mask_geometry_review_required=false;
 if(decision==='Accepted'||decision==='Rejected'){const next=state.regions.find(r=>r.status==='Pending'&&r.id!==id);if(next)chooseRegion(next.id);else if(decision==='Rejected'&&state.selected===id){state.selected=null;state.regionContextId=null;syncRegionChip(null);state.isolateBox=false;$('isolateBox').checked=false;}}
 renderResults();draw();setStatus('Region '+item.label+' · '+decision+' by research user');
}
function regionSpatialInfo(r){const box=regionBox(r);if(!geometryOK({box}))return '';const [x,y,w,h]=box,xx=x+w/2,yy=y+h/2;const side=xx<450?'left':xx>550?'right':'central',level=yy<333?'upper':yy>667?'lower':'middle';return level+' '+side+' of photograph';}
function regionExtent(r){const box=regionBox(r);if(!geometryOK({box}))return '';return Math.round(box[2]*state.naturalWidth/1000)+' × '+Math.round(box[3]*state.naturalHeight/1000)+' px box';}
function renderResults(){
 ensureRegionNames();
 if(state.regionContextId){const target=activeContext();if(!target){state.regionContextId=null;state.suppressAutoRegion=true;}syncRegionChip(target);}
 const visibleCount=[...state.regions,...state.manual].filter(r=>r.status!=='Rejected'&&r.status!=='Superseded'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey)))).length;
 $('regionCount').textContent=visibleCount||'';
 $('resultsCount').textContent=visibleCount?'('+visibleCount+')':'';
 const q=$('qcSummary');
 q.hidden=!state.qc;
 if(state.qc){
  const m=state.qc;
  const flags=state.insightQc?.flags||m.flags;
  q.classList.toggle('warning',flags.length>0&&!state.qcDecision);
  q.innerHTML='<h3>Image quality</h3><p>'+ (flags.length?flags.length+' acquisition prompt(s) · '+(state.qcDecision?'operator review recorded':'inspect before use'):'No automated flags · confirm visually')+'</p><p class="evidence-note">'+(state.qcDecision?'Reviewer: '+escapeHtml(state.qcDecision.status):'Reviewer: not recorded')+'</p><button class="text-button" id="qcConfirm" type="button">View quality details</button>'; $('qcConfirm').onclick=()=>$('qcBtn').click();
 }
 const x=$('modelSummary');
 x.hidden=!state.analysis;$('localizationAudit').hidden=!state.analysis?.searches;
 if(state.analysis){
  const a=state.analysis;
  const readable=escapeHtml(a.localization_summary||a.morphology||'No localized regions returned.');
  if(a.searches){const r=a.repeatability;$('localizationDetails').innerHTML=(a.localization_error?'<p>'+escapeHtml(a.localization_error)+'</p>':'')+'<p>Search targets: '+a.searches.map(s=>escapeHtml(s.label)+': '+escapeHtml(s.status==='failed'?(s.failure||'unavailable'):String(s.raw_count)+' raw candidates')).join(' · ')+'</p><p>'+((a.scope_excluded||[]).length)+' broad candidates identified before crop checking. '+a.raw_candidates.length+' discrete detector candidates · '+a.candidates.length+' initial proposals shown'+(a.refined_count?' · '+a.refined_count+' added by refinement':'')+' · '+(a.raw_candidates.filter(x=>x.crop_check==='disagrees').length)+' rejected by crop check · '+(a.review_budget_excluded||0)+' outside review budget</p><p>Automated agreement is not independent validation. Search targets are limited, not exhaustive.</p>'+(r?'<p>Repeat run: '+r.matched+' matched of '+r.previous+' previous / '+r.current+' current proposals (IoU ≥ 0.50). '+(r.mean_matched_iou===null?'No matched pair.':'Mean matched IoU: '+r.mean_matched_iou.toFixed(2))+'. '+(r.incomplete_run?'At least one run was incomplete. ':'')+'Repeatability is not accuracy.</p>':'');}
  const activeKey=currentAnalysisKey();
  const stale=state.analysisKey!==activeKey;
  x.innerHTML='<h3>Specimen interpretation</h3><p class="evidence-note">AI assessment · professional review required</p>'+(stale?'<p class="warning">Analysis input changed. Reanalyze before comparing.</p>':'')+'<div id="interpretationBody" class="interpretation-body"></div><div id="interpretationRefs" class="interpretation-refs"></div><details><summary>Localization summary</summary><p>'+readable+'</p></details><details><summary>Model, timing & limitations</summary><p>Localization model: '+escapeHtml(a.model||'Unknown')+'</p><p>Interpretation model: '+escapeHtml(a.interpretation?.model||'Unavailable')+'</p><p>Localization: '+(state.analysisLatencyMs?(state.analysisLatencyMs/1000).toFixed(1)+' s':'Not recorded')+'</p><p>Assessment: '+(a.interpretation_elapsed_ms?(a.interpretation_elapsed_ms/1000).toFixed(1)+' s':a.interpretation_pending?'In progress':'Not recorded')+'</p><p>Request: '+(state.analysisTiming?state.analysisTiming.request_ms+' ms':'Not measured')+'</p><p>Organ hypothesis: '+escapeHtml(a.organ_hypothesis||'Not established')+'</p><p>Confidence: not available. No held-out expert evaluation or probability calibration has been completed. Gross images alone do not establish diagnosis.</p></details>';
  const body=$('interpretationBody');if(a.interpretation?.answer){renderChatMarkdown(body,(a.interpretation_reused?'**Previous assessment retained (not a new model result).**\n\n':'')+a.interpretation.answer);for(const ref of a.interpretation.sources||[]){const url=safeUrl(ref.source_url);if(!url)continue;const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='['+(ref.reference_number||'Source')+'] '+ref.title;$('interpretationRefs').append(link);}}else body.textContent=a.interpretation_pending?'Preparing specimen assessment…':a.interpretation_error||'Assessment unavailable. Retry analysis or ask Insight.';

 }
 $('refineBroad').hidden=!analysisCurrent()||!(state.analysis?.scope_excluded||[]).length;$('refineBroad').disabled=state.working;$('compareReference').hidden=!analysisCurrent();$('rerunAnalysis').hidden=!state.analysis;
 const list=$('regionsList'),items=currentFindings();const active=items.filter(r=>r.status!=='Rejected'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey))));if(!active.some(r=>r.id===state.selected))state.selected=active[0]?.id||null;const at=active.findIndex(r=>r.id===state.selected);$('findingPosition').textContent=at>=0?(at+1)+' / '+active.length+' findings':'0 findings';$('previousFinding').disabled=at<=0;$('nextFinding').disabled=at<0||at>=active.length-1;
 if(!items.length){list.innerHTML='<p class="muted">'+(state.analysis?'No usable locations returned. Open Assessment for the specimen interpretation, or retry Analyze image.':'No regions yet. Draw an outline or request preliminary AI suggestions.')+'</p>';return;}
 list.innerHTML='';
 for(const item of items){
  const el=document.createElement('article');el.className='region'+(item.status==='Accepted'?' reviewed':'')+(state.selected===item.id?' selected':'');
  const wide=item.review_tier==='broad';el.innerHTML='<div class="region-top"><button class="region-title text-button" data-action="select" type="button">'+escapeHtml(regionName(item)+' · '+item.label)+'</button><span class="region-status">'+escapeHtml(item.status==='Pending'?(item.review_tier==='broad'?'Broad region':item.review_tier==='uncertain'?'Review':'Pending'):item.status)+'</span></div>'+
    '<p class="region-location">'+escapeHtml(regionSpatialInfo(item))+(regionExtent(item)?' · '+escapeHtml(regionExtent(item)):'')+'</p>'+
    '<div class="region-actions"><button data-action="locate" hidden>Locate</button><div class="region-primary"><button data-action="accept">✓ Accept</button><button data-action="reject">× Reject</button><button data-action="ask">Explain finding</button></div><details class="region-edit"><summary>Edit & measure</summary><div class="region-edit-grid"><button data-action="edit">'+(item.box?'Edit box':'Rename')+'</button><button data-action="rename">Rename</button><button data-action="trace">Trace boundary</button><button data-action="mask">Refine mask</button><button data-action="measure">Measure region</button></div></details></div>';
  if(state.selected===item.id&&state.image&&geometryOK({box:regionBox(item)})){const preview=document.createElement('div');preview.className='region-preview';const im=document.createElement('img');im.alt='Crop of '+regionName(item);im.src=encodeRegion(regionBox(item));const note=document.createElement('div');const label=document.createElement('strong');label.textContent=item.model==='Local pixel contrast v1'?'Pixel contrast proposal':item.source==='AI'?'Proposed morphology':'Operator annotation';const copy=document.createElement('span');copy.textContent=item.model==='Local pixel contrast v1'?'Local image contrast only. Rename or reject after reviewing; not tissue classification.':item.source==='AI'?'Check this structure against the photograph before accepting.':'Review the selected region.';note.append(label,copy);preview.append(im,note);el.insertBefore(preview,el.querySelector('.region-actions'));}if(item.source==='AI'&&(!analysisCurrent()||(item.analysis_input&&item.analysis_input!==state.analysisKey)))el.querySelectorAll('button').forEach(btn=>btn.disabled=true);
  el.querySelector('[data-action=select]').onclick=()=>el.querySelector('[data-action=locate]').click();el.querySelector('[data-action=locate]').onclick=()=>{chooseRegion(item.id);setTool('select');draw();renderResults();};
  el.querySelector('[data-action=accept]').disabled=item.review_tier==='broad'||(item.source==='AI'&&(!analysisCurrent()||(item.analysis_input&&item.analysis_input!==state.analysisKey)));el.querySelector('[data-action=accept]').onclick=()=>reviewRegion(item.id,'Accepted');
  el.querySelector('[data-action=edit]').onclick=()=>{if(item.box){state.selected=item.id;document.querySelector('[data-tool=select]').click();draw();renderResults();toast('Drag the box or its corner handles.');}else reviewRegion(item.id,'Edited');};
  el.querySelector('[data-action=mask]').hidden=item.status==='Rejected';el.querySelector('[data-action=mask]').onclick=()=>window.MopecInsightBridge?.editMaskFor?.(item.id);
  el.querySelector('[data-action=trace]').hidden=item.status==='Rejected'||!item.box;el.querySelector('[data-action=trace]').onclick=()=>reviewRegion(item.id,'Redraw');
  el.querySelector('[data-action=rename]').hidden=!item.box||state.selected!==item.id;el.querySelector('[data-action=rename]').onclick=()=>reviewRegion(item.id,'Edited');
  el.querySelector('[data-action=reject]').onclick=()=>reviewRegion(item.id,'Rejected');
  el.querySelector('[data-action=measure]').hidden=item.status==='Rejected';el.querySelector('[data-action=measure]').onclick=()=>{chooseRegion(item.id);state.measureRegionId=item.id;state.linkMeasurement=true;setTool('measure');window.MopecInsightBridge?.showMeasure?.();};
  el.querySelector('[data-action=ask]').hidden=!regionBox(item)||item.status==='Rejected';el.querySelector('[data-action=ask]').onclick=()=>{state.regionContextId=item.id;state.selected=item.id;state.suppressAutoRegion=false;syncRegionChip(item);$('includeImage').checked=true;setPanel('chat');send('What is '+regionName(item)+'? Explain the visible feature and why it matters.',true);};
  const measures=regionMeasurements(item);if(measures.length){const p=document.createElement('p');p.className='linked-measure';p.textContent=measures.map(m=>(m.name||m.display_id)+': '+labelMeasure(m)).join(' · ');p.hidden=state.selected!==item.id;el.insertBefore(p,el.querySelector('.region-actions'));}
  if(item.mask_rle){const p=document.createElement('p');p.className='linked-measure';p.textContent='Attached operator mask · '+item.mask_rle.width+' × '+item.mask_rle.height+' grid';p.hidden=state.selected!==item.id;el.insertBefore(p,el.querySelector('.region-actions'));}
  el.querySelector('.region-actions').hidden=state.selected!==item.id; if(state.selected!==item.id)el.querySelector('p').classList.add('compact-location');
  list.append(el);
 }
}
function currentFindings(){return [...state.regions,...state.manual].filter(r=>r.status!=='Superseded').sort((a,b)=>Number(b.status==='Pending'||b.status==='Edited')-Number(a.status==='Pending'||a.status==='Edited'));}
function stepFinding(delta){const a=currentFindings().filter(r=>r.status!=='Rejected'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey))));const i=a.findIndex(r=>r.id===state.selected);const n=a[i+delta];if(!n)return;chooseRegion(n.id);renderResults();draw();document.querySelector('.region.selected')?.scrollIntoView({block:'nearest'});}
function appendInline(root,text){
 const parts=String(text).split(/(\*\*[^*]+\*\*)/g);
 for(const part of parts){
  if(part.startsWith('**')&&part.endsWith('**')&&part.length>4){
   const strong=document.createElement('strong');strong.textContent=part.slice(2,-2);root.append(strong);
  }else root.append(document.createTextNode(part));
 }
}
function renderChatMarkdown(root,text){
 const lines=String(text||'').replace(/\r/g,'').replace(/,\s*\n+\s*(?=[a-z])/g,', ').split('\n').slice(0,130);
 let list=null,listType='',paragraph=null;
 for(const raw of lines){
  const line=raw.trim();if(!line){list=null;listType='';paragraph=null;continue;}
  if(/^[-*_]{3,}$/.test(line)){list=null;listType='';paragraph=null;continue;}
  const heading=line.match(/^#{1,5}\s+(.+)$/)||line.match(/^\*\*([^*]+)\*\*:?$/);
  if(heading){
   list=null;listType='';paragraph=null;
   const h=document.createElement('h3');appendInline(h,heading[1]);root.append(h);continue;
  }
  const bullet=line.match(/^[-*]\s+(.+)$/),numbered=line.match(/^\d+[.)]\s+(.+)$/);
  if(bullet||numbered){
   paragraph=null;const type=bullet?'ul':'ol';
   if(!list||listType!==type){list=document.createElement(type);listType=type;root.append(list);}
   const li=document.createElement('li');appendInline(li,(bullet||numbered)[1]);list.append(li);continue;
  }
  list=null;listType='';
  const quote=line.match(/^>\s*(.+)$/);
  if(quote){paragraph=null;const block=document.createElement('blockquote');appendInline(block,quote[1]);root.append(block);continue;}
  if(!paragraph){paragraph=document.createElement('p');root.append(paragraph);}else paragraph.append(document.createTextNode(' '));appendInline(paragraph,line);
 }
}

function revealResponse(node){const box=$('chatMessages');requestAnimationFrame(()=>{if(state.activePanel!=='chat'||!node.isConnected)return;const top=node.getBoundingClientRect().top-box.getBoundingClientRect().top+box.scrollTop;box.scrollTop=Math.max(0,top-12);});}
function addMessage(role,text,sources=[],metadata=null){
 const node=document.createElement('div');node.className='message '+role;
 if(role==='user'){node.textContent=text;}
 else{
  const label=document.createElement('div');label.className='message-label';label.textContent='Mopec Insight';node.append(label);
  const p=document.createElement('div');p.className='rendered-response';renderChatMarkdown(p,text);node.append(p);
  if(sources?.length){
   const refs=document.createElement('div');refs.className='sources';const caption=document.createElement('div');caption.className='evidence-note';caption.textContent='References · educational context, not confirmation of this finding';refs.append(caption);
   for(const s of sources){
    const a=document.createElement('a');a.href=safeUrl(s.source_url||'#');a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=(s.reference_number?'['+s.reference_number+'] ':'')+s.title+' · '+(s.scope||'Research reference (approval unverified)');
    refs.append(a);
   }
   node.append(refs);
  }
  if(metadata?.recordId){
   const details=document.createElement('details');details.className='answer-provenance';const sum=document.createElement('summary');sum.textContent=metadata.model==='Local application state'?'Local software answer':'Response details';details.append(sum);const p=document.createElement('p');p.textContent='Model: '+(metadata.model||'Unknown')+(Number.isFinite(metadata.latency)?' · '+(metadata.latency/1000).toFixed(1)+' s':'')+' · '+(metadata.model==='Local application state'?'Application state':'Unvalidated research output');details.append(p);node.append(details);
   const row=document.createElement('div');row.className='feedback-row';
   const controls=[];
   const save=(rating,reason='')=>{const record={record_id:metadata.recordId,rating,reason,at:new Date().toISOString(),model:metadata.model,source_image_id:state.entry?.id||null,reviewer_role:'Unverified research participant',expert_verified:false};state.chatFeedback=state.chatFeedback.filter(x=>x.record_id!==record.record_id);state.chatFeedback.push(record);controls.forEach(([key,btn])=>btn.setAttribute('aria-pressed',String(key===rating)));toast('Feedback recorded for this session. Export the case to retain it.');};
   for(const [key,title,icon] of [['useful','Helpful','M7 10V20H3V10H7 M7 10L12 3C15 3 15 6 14 9H19Q21 9 20 12L18 19H7'],['needs_review','Not helpful','M7 14V4H3V14H7 M7 14L12 21C15 21 15 18 14 15H19Q21 15 20 12L18 5H7'],['reported','Report an issue','M5 21V3 M5 4H19L16 9L19 14H5']]){
    const btn=document.createElement('button');btn.type='button';btn.title=title;btn.setAttribute('aria-label',title);btn.setAttribute('aria-pressed','false');btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+icon+'"/></svg><span class="sr-only">'+title+'</span>';
    controls.push([key,btn]);btn.onclick=()=>{if(key!=='reported'){save(key);return;}openDialog('Report an assistant response','<p>Choose the problem. Reports are research feedback, not verified medical corrections.</p><div class="field"><label for="reportReason">Reason</label><select id="reportReason"><option>Incorrect information</option><option>Incorrect image interpretation</option><option>Unsupported citation</option><option>Missing information</option><option>Unclear or irrelevant</option><option>Privacy or safety concern</option></select></div><div class="action-row"><button type="button" id="saveReport" class="button strong">Record report</button></div>',()=>{$('saveReport').onclick=()=>{save(key,$('reportReason').value);closeDialog();};});};row.append(btn);
   }
   node.append(row);
  }
 }
 const chat=$('chatMessages');const latestQuestion=[...chat.querySelectorAll('.message.user')].at(-1);const questionVisible=latestQuestion&&latestQuestion.getBoundingClientRect().bottom>=chat.getBoundingClientRect().top&&latestQuestion.getBoundingClientRect().top<=chat.getBoundingClientRect().bottom;const nearEnd=chat.scrollHeight-chat.scrollTop-chat.clientHeight<100;chat.append(node);if(role==='user'||nearEnd||questionVisible||metadata?.model==='Local application state')revealResponse(node);
}
async function askClippy(event){
 if(event)event.preventDefault();
 if(state.chatBusy)return;
 const question=$('chatInput').value.trim();
 if(question.length<3){toast('Enter a question for Insight.');return;}
 const attach=$('includeImage').checked;
 if(!attach)state.regionContextId=null;
 if(attach&&!state.image){toast('Open an image or turn off Include image.');return;}
 const submit=()=>send(question,attach);
 if(attach)permissionThen(submit);else submit();
}
function localInsight(q,attach){
 const v=q.toLowerCase().trim();
 if(/^(?:what (?:is|are) (?:the )?(?:recorded counts?|recorded area(?: fractions?)?|saved counts?|saved area(?: fractions?)?)|how many (?:structures|regions|cysts) (?:have (?:i|we) counted|were counted))[?.]*$/.test(v)){const q=currentQuantification();if(!q)return 'No current operator-confirmed counts or area fractions are recorded. Accept annotations, then open Count & area to measure them.';return [...q.counts.map(x=>x.label+': '+x.count+' operator-confirmed visible structures'),...q.areas.map(x=>x.label+': '+x.percent.toFixed(1)+'% of the selected 2D reference outline')].join('\n')+'\nThese describe the reviewed photograph, not the whole specimen.';}
 if(/^(how (do|can) i|what is the|how to) (use |draw |make |create )?(a |the )?(bounding box|box)[?.]*$/.test(v))return 'Choose Draw → Bounding box, then drag across the region. Use Select to move the box or resize its corners. Findings shows its review status.';
 if(/^(what (is|are) (the )?(image quality|qc status)|how (good|clear) is (the )?(image|photo)|is (the )?(image|photo) quality good)[?.]*$/.test(v))return state.qc?((state.insightQc?.flags||state.qc.flags).length?'Local quality screen: '+(state.insightQc?.flags||state.qc.flags).join('; '):'Local quality screen: no automated flags.')+' Confirm focus, scale, framing and lighting visually. These thresholds are not clinically validated.':'Open an image to run local quality screening.';
 if(/^(is (the )?(image|scale) calibrated|what (are|is) (the )?measurement units)[?.]*$/.test(v))return state.mmPerPixel?'Operator calibration is active. Measurements are in millimeters; verify the ruler and perspective.':'No physical scale is calibrated. Measurements remain in pixels.';
 if(/^(what (is|are) (the )?(image dimensions|image size|resolution)|how (large|big) is the image in pixels)[?.]*$/.test(v))return state.image?'Original dimensions: '+state.naturalWidth+' × '+state.naturalHeight+' pixels.':'Open an image first.';
 return null;
}

function ensureRegionNames(){
 const serial=state.regionSerial||(state.regionSerial={AI:0,M:0});
 for(const r of [...state.regions,...state.manual]){if(!r.display_id)r.display_id=(r.source==='AI'?'AI ':'M ')+(++serial[r.source==='AI'?'AI':'M']);}
}
function regionName(r){ensureRegionNames();return r?.display_id||'Region';}
function availableRegions(){return [...state.regions,...state.manual].filter(r=>r.status!=='Rejected'&&r.status!=='Superseded'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey))));}
function pointInContour(p,points){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],z=points[j];if((a.y>p.y)!==(z.y>p.y)&&p.x<(z.x-a.x)*(p.y-a.y)/(z.y-a.y)+a.x)inside=!inside;}return inside;}
function regionBox(r){
 if(!r)return null;if(r.box)return r.box;
 if(!r.points?.length||!state.naturalWidth||!state.naturalHeight)return null;
 const xs=r.points.map(p=>p.x),ys=r.points.map(p=>p.y);
 return [Math.min(...xs)/state.naturalWidth*1000,Math.min(...ys)/state.naturalHeight*1000,(Math.max(...xs)-Math.min(...xs))/state.naturalWidth*1000,(Math.max(...ys)-Math.min(...ys))/state.naturalHeight*1000];
}
function resolveRegion(question,attach){
 if(!attach){if(/\b(?:AI|M)\s*[-#]?\s*\d+\b/i.test(question))return {error:'Turn on Include image to inspect that region.'};return {region:null};}ensureRegionNames();
 const all=[...state.regions,...state.manual],active=availableRegions();
 const matches=[...String(question).matchAll(/\b(AI|M)\s*[-#]?\s*(\d+)\b/gi)].map(m=>m[1].toUpperCase()+' '+Number(m[2]));
 const unique=[...new Set(matches)];
 if(unique.length>1){const regions=unique.map(id=>active.find(r=>r.display_id===id));const missing=unique.filter((id,i)=>!regions[i]||!geometryOK({box:regionBox(regions[i])}));if(missing.length)return {error:'Not current or missing usable geometry: '+missing.join(', ')+'. Check the active finding labels.'};if(regions.length>4)return {error:'Compare up to four findings per question.'};return {region:null,regions};}
 if(unique.length){const region=active.find(r=>r.display_id===unique[0]);return region?{region}:{error:unique[0]+(all.some(r=>r.display_id===unique[0])?' is no longer an active region. Select a current finding.':' is not present in this image. Check the region number.')};}
 if(/\b(?:whole|entire|overall|both)\s+(?:image|photo(?:graph)?|specimen[s]?|kidneys?)\b|\b(?:tell me about|describe|interpret|analy[sz]e|explain)\s+(?:(?:the|this)\s*)?(?:image|photo(?:graph)?|specimen)\b/i.test(question))return {region:null,whole:true};
 const last=state.chatHistory?.at(-1);
 if(!unique.length&&last?.region_ids?.length>1&&/\b(?:them|they|their|these|those|both|difference|which|what can you tell me|what about|compare|larger|smaller|similar|measurements)\b/i.test(question)){const regions=last.region_ids.map(id=>active.find(r=>r.id===id));if(regions.every(r=>r&&geometryOK({box:regionBox(r)})))return {region:null,regions};return {error:'One of the previous comparison findings is no longer current. Select or name the active findings to compare.'};}
 if(state.regionContextId){const region=active.find(r=>r.id===state.regionContextId);if(region)return {region};return {error:'That region is no longer current. Select another region or ask about the whole specimen.'};}
 if(!state.suppressAutoRegion&&/\b(?:this|that|selected|highlighted)\s+(?:area|region|structure|finding|box|lesion|cyst|spot|one)\b|\b(?:what|where)\s+(?:is|are)\s+(?:this|that|it)\b|\b(?:could|can|does|is)\s+it\b|^\s*(?:what is it|what is this|identify|explain|describe)\s*[?.!]*$/i.test(question)&&!/\b(?:this|that)\s+(?:image|photo(?:graph)?|specimen)\b/i.test(question)){
  const region=active.find(r=>r.id===state.selected)||active.find(r=>r.id===state.lastRegionId);
  if(region)return {region};
 }
 return {region:null};
}
function syncRegionChip(r){
 $('regionContext').hidden=!r;if(r)$('regionContext').textContent=regionName(r)+' · '+r.label+' ×';
}
function setReviewView(name){
 state.reviewView=name;$('assessmentContent').hidden=name!=='assessment';$('regionContent').hidden=name!=='regions';
 $('assessmentViewBtn').setAttribute('aria-pressed',String(name==='assessment'));$('regionViewBtn').setAttribute('aria-pressed',String(name==='regions'));
 if(state.activePanel==='results')$('resultsView').scrollTop=0;
}
function chooseRegion(id){state.selected=id;state.suppressAutoRegion=false;state.regionContextId=null;state.lastRegionId=id;syncRegionChip(null);if(state.linkMeasurement){state.measureRegionId=id;renderMeasurementList();}window.MopecInsightBridge?.refreshMaskLink?.();}
function locateRegion(id){
 const r=availableRegions().find(x=>x.id===id);if(!r)return toast('Region is no longer active.');
 chooseRegion(id);setTool('select');setReviewView('regions');openResults();draw();
}
function regionMeasurements(r){return state.measurements.filter(m=>m.region_id===r.id||(r.derived_from&&m.region_id===r.derived_from));}

function activeContext(){return availableRegions().find(r=>r.id===state.regionContextId)||null;}
function comparisonRecords(regions){
 return regions.map(r=>({display_id:regionName(r),label:String(r.label||'Unlabeled finding'),status:r.status,location:regionSpatialInfo(r),extent:regionExtent(r),measurements:regionMeasurements(r).filter(m=>!m.region_geometry_review_required).map(m=>(m.name||m.display_id||'Measurement')+': '+labelMeasure(m))}));
}
function comparisonEvidence(regions){
 const records=comparisonRecords(regions);
 const lines=records.map(r=>'**'+r.display_id+'** — '+r.label+'; '+r.location+'; '+r.extent+'; '+r.status+'. '+(r.measurements.length?'Recorded: '+r.measurements.join('; ')+'.':'No current linked measurement.'));
 const boxes=regions.map(r=>regionBox(r));const areas=boxes.map(b=>b[2]*b[3]);const largest=areas.indexOf(Math.max(...areas));const smallest=areas.indexOf(Math.min(...areas));
 const size=largest===smallest?'The recorded boxes have equal area.':regionName(regions[largest])+' has a larger annotation footprint than '+regionName(regions[smallest])+'.';
 return lines.join('\n\n')+'\n\n'+size+' Box extent is not lesion diameter, segmented area, or depth. These are existing annotation records, not a new visual interpretation.';
}
function encodeComparison(regions){
 const c=document.createElement('canvas'),cell=420,head=36,cols=2,rows=Math.ceil(regions.length/cols);c.width=cols*cell;c.height=rows*(cell+head);const ctx=c.getContext('2d');ctx.fillStyle='#f1f3f4';ctx.fillRect(0,0,c.width,c.height);
 regions.forEach((r,i)=>{const b=regionBox(r).map(v=>v/1000),x=(i%cols)*cell,y=Math.floor(i/cols)*(cell+head);const [bx,by,bw,bh]=b;const l=Math.max(0,bx-bw*.08),t=Math.max(0,by-bh*.08),rr=Math.min(1,bx+bw*1.08),bb=Math.min(1,by+bh*1.08);const sw=(rr-l)*state.naturalWidth,sh=(bb-t)*state.naturalHeight,f=Math.min(cell/sw,cell/sh);ctx.fillStyle='#182c39';ctx.font='bold 22px sans-serif';ctx.fillText(regionName(r),x+12,y+26);ctx.drawImage(state.image,l*state.naturalWidth,t*state.naturalHeight,sw,sh,x+(cell-sw*f)/2,y+head+(cell-sh*f)/2,sw*f,sh*f);});
 return c.toDataURL('image/jpeg',.8);
}
function existingEvidence(target,regions,attach){
 if(regions.length>1)return comparisonEvidence(regions);
 if(target){const r=comparisonRecords([target])[0];return '**'+r.display_id+'** — '+r.label+'; '+r.location+'; '+r.extent+'; '+r.status+'. '+(r.measurements.length?'Recorded: '+r.measurements.join('; ')+'.':'No current linked measurement.')+' This is the recorded finding, not a fresh visual interpretation.';}
 if(!attach)return '';
 const a=analysisCurrent()?state.analysis:null,findings=availableRegions(),summary=a?.interpretation?.answer;
 if(!summary&&!findings.length)return '';
 return (summary?'**Existing image assessment (unvalidated)**\n'+String(summary).replace(/\[(?:DRAFT )?\d+\]/gi,'').slice(0,900)+'\n\n':'')+(findings.length?'**Recorded findings:** '+findings.length+' current annotation(s). '+findings.slice(0,6).map(r=>regionName(r)+' — '+r.label+' ('+r.status+')').join('; ')+'.':'')+'\n\nThis is existing case information, not a new image review.';
}
async function send(question,attach){
 if(state.chatBusy)return;const resolved=resolveRegion(question,attach);if(resolved.error){addMessage('user',question);addMessage('assistant',resolved.error);$('chatInput').value='';return;}const target=resolved.region,regions=resolved.regions||(target?[target]:[]),regionIds=regions.map(r=>r.id);
 if(regions.length>1){state.regionContextId=null;state.suppressAutoRegion=true;syncRegionChip(null);}else if(resolved.whole){state.regionContextId=null;state.suppressAutoRegion=true;syncRegionChip(null);}else if(target){state.regionContextId=target.id;state.selected=target.id;state.lastRegionId=target.id;state.suppressAutoRegion=false;syncRegionChip(target);draw();}
 state.chatBusy=true;const startedAt=performance.now();$('sendBtn').disabled=true;$('chatInput').value='';
 addMessage('user',(regions.length>1?'['+regions.map(regionName).join(' vs ')+'] ':target?'['+regionName(target)+' · '+target.label+'] ':'')+question);
 const local=regions.length>1?null:target&&/\b(?:locate|highlight|show me where)\b/i.test(question)?regionName(target)+' is highlighted on the image. '+target.label+' · '+target.status+'.':target&&/\b(?:how (?:large|big|long|wide)|(?:recorded|saved) (?:measurement|length|size)|what (?:is|are) (?:its|the) (?:size|length|diameter|measurements?))\b/i.test(question)?(regionMeasurements(target).length?regionMeasurements(target).map(m=>(m.name||m.display_id)+': '+labelMeasure(m)+(m.region_geometry_review_required?' (verify endpoints after region edit)':'')).join('\n'):'No linked measurement has been recorded for '+regionName(target)+'. Use Measure region in Findings.'):localInsight(question,attach);if(local){const id='LOCAL-'+Date.now();state.chatHistory.push({role:'user',content:question,region_id:target?.id||null,region_ids:regionIds},{role:'assistant',content:local,region_id:target?.id||null,region_ids:regionIds,model:'Local application state',id});state.chatHistory=state.chatHistory.slice(-16);addMessage('assistant',local,[],{recordId:id,model:'Local application state',question});state.chatBusy=false;$('sendBtn').disabled=false;return;}
 const fallback=existingEvidence(target,regions,attach);const waiting=document.createElement('div');waiting.className='message assistant';waiting.textContent=regions.length>1?'Comparing '+regions.map(regionName).join(' and ')+'…':'Reviewing your question…';if(fallback){const preview=document.createElement('details');const label=document.createElement('summary');label.textContent='Available recorded evidence';preview.append(label);const body=document.createElement('div');body.className='rendered-response';renderChatMarkdown(body,fallback);preview.append(body);waiting.append(preview);}$('chatMessages').append(waiting);revealResponse(waiting);
 const ctrl=new AbortController(),caseImage=state.image;state.chatRequest=ctrl;$('cancelChat').hidden=false;const timer=setTimeout(()=>ctrl.abort('timeout'),18000);
 try{
  const payload={question,comparison_regions:regions.length>1?comparisonRecords(regions):null,region_context:target?{box:regionBox(target),display_id:regionName(target),label:target.label,status:target.status,location:regionSpatialInfo(target)}:null,source:state.entry?.kind==='catalog'?'Catalog organ hint (not verified by model): '+String(state.entry.organ||'Unknown')+(/\b(published diagnosis|source diagnosis|source label|source caption|catalog diagnosis|catalog label|published identification)\b/i.test(question)?'; published identification: '+String(state.entry.name||''):''):'User-provided research photograph; no verified source identification',
    image:attach?(regions.length>1?encodeComparison(regions):target?encodeRegion(regionBox(target)):encodeImage(850)):'',conversation:state.chatHistory.slice(-6).map(x=>({role:x.role,content:(x.region_ids?.length?'[Prior finding context: '+x.region_ids.map(id=>availableRegions().find(r=>r.id===id)?.display_id||'inactive').join(', ')+'] ':'')+x.content})),
    preliminary_analysis:attach&&!target&&analysisCurrent()?{organ:state.analysis.organ_hypothesis,morphology:state.analysis.interpretation?.answer||'',localization_summary:state.analysis.localization_summary||''}:null};
  let response=await fetch(state.modelMode==='scout'?'/api/insight/ask':state.modelMode==='quick'?'/api/focus/ask-fast':'/api/focus/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctrl.signal});
  if(response.status===404)throw Error('Selected assistant model route unavailable. Choose another model or continue manually.');
  const data=await response.json().catch(()=>({}));
  waiting.remove();
  if(state.chatRequest!==ctrl||state.image!==caseImage)return;if(ctrl.signal.aborted)throw Error('Request stopped');
  if(!response.ok)throw Error(data.error||'Assistant request failed. Please try again.');
  const answer=String(data.answer||'No answer was returned.').slice(0,5000).replace(/\[DRAFT\s+(\d+)\]/gi,'[$1]').replace(/\bstudent draft\b/gi,'student reference (not institution-approved)');
  const id='CHAT-'+Date.now();state.lastAssistantLatencyMs=Math.round(performance.now()-startedAt);
  state.chatHistory.push({role:'user',content:question,region_id:target?.id||null,region_ids:regionIds},{role:'assistant',content:answer,region_id:target?.id||null,region_ids:regionIds,model:data.model||null,latency_ms:state.lastAssistantLatencyMs,source_count:data.sources?.length||0,sources:data.sources||[],evidence_status:data.type||'Unvalidated',id});
  state.chatHistory=state.chatHistory.slice(-16);
  addMessage('assistant',answer,(data.sources||[]).map(src=>({...src,scope:String(src.scope||'')})),{recordId:id,model:data.model||null,question,latency:state.lastAssistantLatencyMs});
  $('chatModel').textContent=(data.model||'Research AI').replace(/^@cf\//,'');
 }catch(e){waiting.remove();if(state.chatRequest!==ctrl||state.image!==caseImage)return;if(ctrl.signal.reason==='cancel'){addMessage('assistant','Request cancelled. Existing findings are unchanged.');return;}const id='LOCAL-'+Date.now(),answer=(ctrl.signal.aborted?'The AI request timed out.':String(e.message||'The AI service is unavailable.'))+(fallback?'\n\nRecorded case evidence (not a new AI answer):\n\n'+fallback:'\n\nNo new AI interpretation was generated.');state.chatHistory.push({role:'user',content:question,region_id:target?.id||null,region_ids:regionIds},{role:'assistant',content:answer,region_id:target?.id||null,region_ids:regionIds,model:'Local application state',id});state.chatHistory=state.chatHistory.slice(-16);addMessage('assistant',answer,[],{recordId:id,model:'Local application state',question,latency:Math.round(performance.now()-startedAt)});}
 finally{clearTimeout(timer);if(state.chatRequest===ctrl){state.chatRequest=null;state.chatBusy=false;$('sendBtn').disabled=false;$('cancelChat').hidden=true;}}
}


function downloadJson(name,obj){
 const data=new Blob([JSON.stringify(obj,null,2)+'\n'],{type:'application/json'});
 const u=URL.createObjectURL(data),a=document.createElement('a');
 a.href=u;a.download=name.replace(/[^a-z0-9._-]/gi,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function normalizedPoints(points){return points.map(p=>[+((p.x/state.naturalWidth)*1000).toFixed(3),+((p.y/state.naturalHeight)*1000).toFixed(3)]);}
function buildRecord(){
 const entry=state.entry||{};
 const decisions=[...state.regions.map(r=>({origin:r.source==='Manual'?'Human detection box':'AI proposal',id:r.id,display_id:regionName(r),label:r.label,mask_rle:r.mask_rle||null,mask_geometry_review_required:!!r.mask_geometry_review_required,box_xywh_normalized_1000:r.box,status:r.status,rationale:r.rationale,
    model:r.model,prior_status:r.prior_status||null,analysis_input:r.analysis_input||null,detector_target:r.target_id||null,crop_check:r.crop_check||null,review_tier:r.review_tier||null,grossing_search_matches:r.grossing_search_matches||[],refinement_source:r.refinement_source||null,overlap_warning:!!r.overlap_warning,reference_standard:false,original_ai_box_xywh_normalized_1000:r.source==='AI'?(r.original_box||r.box):null,calibrated_confidence:null})),...state.manual.map(r=>({origin:'Manual contour',id:r.id,display_id:regionName(r),label:r.label,mask_rle:r.mask_rle||null,
    polygon_normalized_1000:normalizedPoints(r.points),status:r.status,derived_from:r.derived_from||null,trace_origin:r.trace_origin||'Manual outline'}))];
 return {
  schema:'ltu-mopec-gross-copilot/insight-1.0',reference_training_status:'NO_EXPERT_TRAINING_CORPUS_CONNECTED',exported_at:new Date().toISOString(),research_only:true,model_preference:state.modelMode,image_adjustments:{...state.viewAdjustment,analyzed_adjusted_image:state.useProcessedForAI},qc_disposition:state.qcDecision,classification:state.humanClassification,
  patient_data_allowed:false,diagnosis_provided:false,clinical_validation_status:'NOT_VALIDATED',
  specimen:{research_id:state.researchId,source_image_id:entry.id||null,source_name:entry.name||null,
    organ_hint_from_source:entry.organ||null,source_url:entry.url||null,origin:entry.origin||null,
    license:entry.license||'Unverified',permission_attested:state.entry?.kind==='catalog'||state.localConsent,
    image_width:state.naturalWidth,image_height:state.naturalHeight,
    source_caption_is_not_model_ground_truth:true},
  quantification:state.quantification?{...state.quantification,current:state.quantification.signature===quantificationSignature()}:null,model_comparisons:state.modelComparisons||[],localization_runs:state.localizationRuns||[],gross_documentation_draft:state.grossDoc?{...state.grossDoc,reviewed_annotations_changed:JSON.stringify(state.grossDoc.accepted_annotations)!==JSON.stringify(reviewedObservations()),measurements_changed:JSON.stringify(state.grossDoc.measurement_snapshot)!==JSON.stringify(measurementSnapshot()),quantification_changed:state.grossDoc.quantification_snapshot!==quantificationSnapshot()}:null,image_quality:state.qc||{status:'Not screened'},quality_screen_detail:state.insightQc||null,
  vision_model:state.analysis?{model:state.analysis.model||'Unknown',status:state.analysis.status,latency_ms:state.analysisLatencyMs||null,timing_ms:state.analysisTiming||null,input_current:analysisCurrent(),
    morphology_unvalidated:state.analysis.interpretation?.answer||null,interpretation:state.analysis.interpretation||null,localization_summary:state.analysis.localization_summary||null,
    no_calibrated_confidence_available:true}:null,
  annotations:decisions,
  measurements:state.measurements.map(m=>({id:m.id,display_id:m.display_id,name:m.name,region_id:m.region_id||null,hidden:!!m.hidden,region_geometry_review_required:!!m.region_geometry_review_required,a_image_px:m.a,b_image_px:m.b,
    length_pixels:+Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y).toFixed(3),
    length_mm_if_operator_calibrated:state.scaleVerified&&state.mmPerPixel?+(Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y)*state.mmPerPixel).toFixed(3):null})),
  scale:{mm_per_pixel:state.mmPerPixel,operator_calibrated:state.scaleVerified,
    calibration_is_not_machine_verified:true,reference_segment:state.calibrationRecord||null},
  research_review:{status:state.reviewStatus,notes:state.reviewNotes,reviewer_credentials_verified:false},
  independent_reference_mask:state.refFile?{filename:state.refFile.name,dimensions:[state.refImage?.naturalWidth,state.refImage?.naturalHeight],
    operator_attested_reference:!!state.refImage,
    uploaded_reference_is_not_independently_verified:true,
    preliminary_overlap:state.maskMetrics}:null,
  clippy:{answer_evaluations:state.chatFeedback,recent_turns:state.chatHistory.slice(-10),retrieval_service_connected:false,
    sources_cited_are_not_necessarily_institution_approved:true},
  objective_2_adapter:{status:'PENDING_SERVICE_INTEGRATION',corpus_version:null,
    accepted_labels:decisions.filter(x=>x.status==='Accepted').map(x=>x.label),
    request:'Retrieve approved passages only; cite exact versions; abstain if unsupported.'},
  disclaimer:'Research annotation record. No diagnostic, billing, or clinical-ground-truth status is established.'
 };
}


function quantifiableFindings(){return currentFindings().filter(r=>r.status==='Accepted'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey))));}
function currentQuantification(){return state.quantification?.signature===quantificationSignature()?state.quantification:null;}
function quantificationSnapshot(){const q=currentQuantification();return q?JSON.stringify({counts:q.counts,areas:q.areas}):null;}
function quantificationSignature(){return JSON.stringify({image:state.entry?.id,scale:state.mmPerPixel,verified:state.scaleVerified,regions:quantifiableFindings().map(r=>({id:r.id,label:r.label,box:r.box,points:r.points}))});}
function polygonArea(points){return Math.abs(points.reduce((s,p,i)=>{const q=points[(i+1)%points.length];return s+p.x*q.y-q.x*p.y;},0))/2;}
function rasterPolygon(points,width,height,sx,sy,mask){
 // Pixel-center even-odd fill, independent of CSS zoom or device pixel ratio.
 const p=points.map(v=>({x:v.x*sx,y:v.y*sy}));
 for(let y=Math.max(0,Math.ceil(Math.min(...p.map(v=>v.y))-.5));y<Math.min(height,Math.ceil(Math.max(...p.map(v=>v.y))-.5));y++){
  const at=y+.5,cuts=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if((a.y>at)!==(b.y>at))cuts.push(a.x+(at-a.y)*(b.x-a.x)/(b.y-a.y));}
  cuts.sort((a,b)=>a-b);for(let i=0;i+1<cuts.length;i+=2){const lo=Math.max(0,Math.ceil(cuts[i]-.5)),hi=Math.min(width,Math.ceil(cuts[i+1]-.5));if(hi>lo)mask.fill(1,y*width+lo,y*width+hi);}
 }
}
function contourFraction(denominator,numerators,w,h){
 const s=Math.min(1,1200/Math.max(w,h)),width=Math.max(1,Math.round(w*s)),height=Math.max(1,Math.round(h*s)),sx=width/w,sy=height/h;
 const den=new Uint8Array(width*height),num=new Uint8Array(width*height);rasterPolygon(denominator,width,height,sx,sy,den);
 for(const p of numerators)rasterPolygon(p,width,height,sx,sy,num);
 let d=0,n=0,outside=0;for(let i=0;i<den.length;i++){d+=den[i];if(num[i]){if(den[i])n++;else outside++;}}
 if(!d)throw Error('Reference outline is too small at the analysis resolution.');
 return {percent:100*n/d,denominator_pixels:d/(sx*sy),intersection_pixels:n/(sx*sy),outside_pixels:outside/(sx*sy),outside_grid_pixels:outside,grid:[width,height],method:'pixel-center raster union intersected with reference contour; approximate 2D image area'};
}
function countOverlap(a,b){
 const bounds=r=>r.box?r.box:[Math.min(...r.points.map(p=>p.x))/state.naturalWidth*1000,Math.min(...r.points.map(p=>p.y))/state.naturalHeight*1000,(Math.max(...r.points.map(p=>p.x))-Math.min(...r.points.map(p=>p.x)))/state.naturalWidth*1000,(Math.max(...r.points.map(p=>p.y))-Math.min(...r.points.map(p=>p.y)))/state.naturalHeight*1000];
 return boxIoU(bounds(a),bounds(b));
}

const PA_TASKS=[['pa_lesion','Mass-like regions','Locate visible discrete masses for measurement.'],['pa_pale','Pale / opaque areas','Find areas to review for possible necrosis; appearance is not tissue viability.'],['pa_fibrous','White bands / streaks','Find areas to distinguish by direct examination; appearance is not fibrosis.'],['pa_node','Possible lymph nodes','Locate candidate nodules in fatty tissue, not a verified lymph node count.'],['pa_interface','Mass–fat interface (kidney)','Locate a visible relationship for review, not evidence of invasion.']];
function grossingTaskDialog(){
 if(!state.image)return toast('Open a specimen first.');
 if(!analysisCurrent())return toast('Analyze the photograph first to establish the current image context.');
 if(state.working)return toast('Current analysis is still running.');
 openDialog('Find a grossing feature','<p>Choose the feature you actually need to examine. This is a targeted image search, not a diagnosis or exhaustive examination.</p>'+PA_TASKS.map(([id,label,info])=>'<label class="checkline"><input type="radio" name="paTarget" value="'+id+'"><span><strong>'+label+'</strong><br><small>'+info+'</small></span></label>').join('')+'<button id="runPaSearch" class="button strong">Find features</button>',()=>{
 $('runPaSearch').onclick=()=>{const id=document.querySelector('input[name="paTarget"]:checked')?.value;if(!id)return toast('Select a grossing task.');closeDialog();permissionThen(()=>runGrossingTask(id));};
 });
}
async function runGrossingTask(id){
 if(!PA_TASKS.some(t=>t[0]===id)||state.working||!analysisCurrent())return;
 const key=currentAnalysisKey(),im=state.image,ctrl=new AbortController(),start=performance.now(),task=PA_TASKS.find(t=>t[0]===id);state.working=true;state.request=ctrl;$('aiBtn').disabled=true;$('cancelAiBtn').hidden=false;setStatus('Finding '+task[1].toLowerCase()+'…');
 try{
 const image=encodeImage(1280);const raw=await boundedInsight('/api/insight/detect',{image,target_id:id},ctrl,9500,{diagnostics:true});
 if(state.request!==ctrl||state.image!==im||currentAnalysisKey()!==key||ctrl.signal.aborted)return;
 let search=raw;
 if(!search||search.status==='failed'||!Array.isArray(search.candidates)){const error=search?.error||'Feature search unavailable';toast(error+' Existing findings retained.');setStatus(error);return;}
 const result=fastProposals(search.candidates),prior=availableRegions(),added=[];
 for(const x of result){const overlap=prior.find(r=>r.box&&boxIoU(r.box,x.box)>.55);if(overlap){if(!overlap.grossing_search_matches)overlap.grossing_search_matches=[];if(!overlap.grossing_search_matches.includes(id))overlap.grossing_search_matches.push(id);continue;}
 const item={id:'PA-'+Date.now()+'-'+added.length,source:'AI',status:'Pending',label:x.label,box:[...x.box],original_box:[...x.box],model:x.model||search.model,analysis_input:key,target_id:x.target_id||id,review_tier:'uncertain',crop_check:'not_checked',rationale:x.model==='Local pixel contrast v1'?x.rationale:'Targeted grossing search; confirm tissue identity.'};added.push(item);prior.push(item);}
 state.regions.push(...added);ensureRegionNames();state.localizationRuns=[...(state.localizationRuns||[]),{at:new Date().toISOString(),method:'targeted grossing search',target:id,input_key:key,proposals:search.candidates,scope_excluded:search.scope_excluded||[],displayed:added.map(x=>({...x})),elapsed_ms:Math.round(performance.now()-start),status:search.status}].slice(-12);
 if(added.length)chooseRegion(added[0].id);setReviewView('regions');openResults();renderResults();draw();setStatus(added.length+' new '+(search.model==='Local pixel contrast v1'?'pale pixel contrast (not tissue identity)':task[1].toLowerCase())+' proposals · '+((performance.now()-start)/1000).toFixed(1)+' s');toast(added.length?'Review the highlighted candidates.':result.length?'Matching proposals already exist; no duplicate boxes added.':'No discrete candidates returned. This does not establish absence.');
 }finally{if(state.request===ctrl){state.working=false;state.request=null;$('aiBtn').disabled=false;$('cancelAiBtn').hidden=true;}}
}
function reviewedCountGroups(rows){
 const groups={};for(const r of rows){const label=String(r.label||'').trim();if(!label)continue;(groups[label.toLowerCase()]||={label,ids:[]}).ids.push(r.id);}return Object.values(groups);
}

function quantificationDialog(){
 if(!state.image)return toast('Open a specimen first.');
 const rows=quantifiableFindings().filter(r=>r.box||r.points?.length>=3),contours=rows.filter(r=>r.points?.length>=3&&polygonArea(r.points)>0);
 if(!rows.length)return toast('Accept individual boxes or traced outlines in Findings first.');
 const label=r=>escapeHtml(regionName(r)+' · '+r.label)+' · '+(r.points?'outline':'box');const groups=reviewedCountGroups(rows);
 const options=contours.map((r,i)=>'<option value="'+i+'">'+label(r)+'</option>').join('');
 openDialog('Count & measure regions','<p>Use reviewed annotations. For counting, select one annotation per distinct visible structure; do not select a box containing a group. For area, trace the relevant boundaries using Outline or Trace boundary, then accept them.</p><h3>Count selected structures</h3><div class="field"><label for="countGroup">Quick select reviewed labels</label><select id="countGroup"><option value="">Select manually</option>'+groups.map((g,i)=>'<option value="'+i+'">'+escapeHtml(g.label)+' ('+g.ids.length+' annotations)</option>').join('')+'</select></div><div class="field"><label for="countName">Structure being counted</label><input id="countName" maxlength="80" placeholder="e.g. visible cystic regions"></div><div class="quant-list">'+rows.map((r,i)=>'<label class="checkline"><input type="checkbox" data-count-index="'+i+'">'+label(r)+'</label>').join('')+'</div><p id="countPreview" class="subtext">0 selected</p><label class="checkline"><input type="checkbox" id="countAttest">I checked that each selected annotation represents one distinct visible structure.</label><button id="saveCount" class="button strong">Record count</button><hr><h3>Area within a reference outline</h3><p class="subtext">Example: manually trace a tumor cross-section, then trace areas of interest within it. This measures visible 2D area, not whole-tumor necrosis or volume.</p><div class="field"><label for="areaName">Area category</label><input id="areaName" maxlength="80" placeholder="e.g. suspected necrotic-appearing area"></div><div class="field"><label for="areaDenominator">Reference outline (denominator)</label><select id="areaDenominator"><option value="">Choose accepted outline</option>'+options+'</select></div><div class="quant-list">'+contours.map((r,i)=>'<label class="checkline"><input type="checkbox" data-area-index="'+i+'">'+label(r)+'</label>').join('')+'</div><p id="areaPreview" class="subtext">'+(contours.length<2?'At least two accepted outlines are needed.':'Choose a reference and one or more enclosed outlines.')+'</p><button class="button strong" id="saveArea" '+(contours.length<2?'disabled':'')+'>Calculate & record area</button><p id="quantSaved" role="status"></p>',()=>{
 const selected=key=>[...document.querySelectorAll('[data-'+key+'-index]:checked')].map(el=>Number(el.dataset[key+'Index']));
 const current=()=>state.quantification?.signature===quantificationSignature()?state.quantification:{signature:quantificationSignature(),counts:[],areas:[]};
 const update=()=>{const picked=selected('count').map(i=>rows[i]);let overlaps=0;for(let i=0;i<picked.length;i++)for(let j=i+1;j<picked.length;j++)if(countOverlap(picked[i],picked[j])>.2)overlaps++;
 $('countPreview').textContent=picked.length+' selected'+(overlaps?' · '+overlaps+' overlapping pair(s); check for duplicates.':'');$('countAttest').checked=false;};
 document.querySelectorAll('[data-count-index]').forEach(el=>el.onchange=update);$('countGroup').onchange=()=>{const i=$('countGroup').value;if(i==='')return;const g=groups[Number(i)];$('countName').value=g.label;document.querySelectorAll('[data-count-index]').forEach(el=>el.checked=g.ids.includes(rows[Number(el.dataset.countIndex)].id));update();};
 $('saveCount').onclick=()=>{const name=$('countName').value.trim(),picked=selected('count').map(i=>rows[i]);if(!name||!picked.length||!$('countAttest').checked)return toast('Name the structure, select individual annotations and confirm the count.');const q=current();q.counts=q.counts.filter(x=>x.label.toLowerCase()!==name.toLowerCase());q.counts.push({label:name,count:picked.length,ids:picked.map(r=>r.id),scope:'operator-confirmed visible structures only; not exhaustive biological count'});state.quantification=q;$('quantSaved').textContent='Recorded '+picked.length+' '+name+'.';};
 $('saveArea').onclick=()=>{const name=$('areaName').value.trim(),idx=$('areaDenominator').value,ids=selected('area');if(!name||idx===''||!ids.length||ids.includes(Number(idx)))return toast('Name the area and choose separate reference and target outlines.');const ref=contours[Number(idx)],targets=ids.map(i=>contours[i]);let v;try{v=contourFraction(ref.points,targets.map(r=>r.points),state.naturalWidth,state.naturalHeight);}catch(e){return toast(e.message);}
 if(v.outside_grid_pixels>0){$('areaPreview').textContent='Target extends outside the reference outline. Correct the outlines before recording.';return;}
 const scale=state.scaleVerified&&state.mmPerPixel>0?state.mmPerPixel:null;const q=current();q.areas=q.areas.filter(x=>x.label.toLowerCase()!==name.toLowerCase()||x.denominator_id!==ref.id);q.areas.push({...v,label:name,denominator_id:ref.id,target_ids:targets.map(r=>r.id),approx_mm2:scale?v.intersection_pixels*scale*scale:null,reference_mm2:scale?v.denominator_pixels*scale*scale:null,scope:'2D photographed area; not volumetric or histologic percentage'});state.quantification=q;$('areaPreview').textContent=v.percent.toFixed(1)+'% of reference area'+(scale?' · approximately '+(v.intersection_pixels*scale*scale).toFixed(1)+' mm² (operator-calibrated)':' · uncalibrated');$('quantSaved').textContent='Area recorded.';};
 const q=current();if(q.counts.length||q.areas.length)$('quantSaved').textContent=q.counts.length+' count record(s), '+q.areas.length+' area record(s) saved for current annotations.';
 });
}
function compareModelsDialog(){
 if(!state.image)return toast('Open a specimen first.');
 permissionThen(()=>{openDialog('Compare interpretations','<p>Compare the same photograph with two configured vision models. Neither sees the other answer or the published diagnosis. This is a research comparison, not an accuracy ranking.</p><div class="action-row"><button class="button strong" id="runModelPair">Run Scout and Qwen</button><button class="button subtle" id="cancelModelPair" disabled>Cancel</button></div><div id="modelPairResults" class="model-pair-results" aria-live="polite"></div>',()=>{
 let ctrl=null;const run=$('runModelPair'),cancel=$('cancelModelPair'),out=$('modelPairResults'),dialog=$('dialog');
 cancel.onclick=()=>ctrl?.abort();
 dialog.addEventListener('close',()=>ctrl?.abort(),{once:true});
 run.onclick=async()=>{const image=encodeImage(1280),caseImage=state.image,key=currentAnalysisKey(),source=state.entry?.kind==='catalog'?'Organ hint only: '+String(state.entry.organ||'Unknown'):'Unlabeled gross specimen photograph';if(!image)return toast('Could not prepare image.');
 ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),55000);run.disabled=true;cancel.disabled=false;out.replaceChildren();
 const pairs=[['Scout','/api/insight/interpret'],['Qwen','/api/insight/interpret-alternate']];
 const records=await Promise.all(pairs.map(async ([name,url])=>{const start=performance.now(),card=document.createElement('section'),heading=document.createElement('h3'),body=document.createElement('div');heading.textContent=name;body.textContent='Analyzing…';card.append(heading,body);out.append(card);
 try{const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,source}),signal:ctrl.signal});const v=await res.json();if(!res.ok||!v.answer)throw Error('Model unavailable');body.replaceChildren();renderChatMarkdown(body,v.answer);for(const ref of v.sources||[]){const url=safeUrl(ref.source_url);if(!url)continue;const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='['+(ref.reference_number||'Source')+'] '+ref.title;body.append(link);}const meta=document.createElement('p');meta.className='subtext';meta.textContent=((performance.now()-start)/1000).toFixed(1)+' s';card.append(meta);return {name,model:v.model,answer:v.answer,sources:v.sources||[],elapsed_ms:Math.round(performance.now()-start),status:'returned'};}catch{body.textContent=ctrl.signal.aborted?'Cancelled or timed out.':'Model unavailable.';return {name,status:ctrl.signal.aborted?'cancelled':'unavailable',elapsed_ms:Math.round(performance.now()-start)};}}));
 clearTimeout(timer);if(!ctrl.signal.aborted&&state.image===caseImage&&currentAnalysisKey()===key){let inputHash=null;try{inputHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(image))),v=>v.toString(16).padStart(2,'0')).join('');}catch{}if(!ctrl.signal.aborted&&state.image===caseImage&&currentAnalysisKey()===key)state.modelComparisons=[...(state.modelComparisons||[]),{at:new Date().toISOString(),input_key:key,image_payload_sha256:inputHash,models:records,accuracy_established:false}].slice(-6);}
 run.disabled=false;cancel.disabled=true;
 };
 });});
}

function reviewedObservations(){
 return currentFindings().filter(r=>r.status==='Accepted'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey)))).map(r=>r.label);
}
function defaultGrossText(){
 const a=reviewedObservations();const m=state.measurements.map(m=>(m.name||m.display_id||'Distance')+': '+labelMeasure(m)+(m.region_geometry_review_required?' (region edited; verify endpoints)':''));const q=state.quantification?.signature===quantificationSignature()?state.quantification:null;
 return 'Reviewed image annotations: '+(a.length?a.join('; '):'None recorded')+'\nRecorded measurements: '+(m.length?m.join('; '):'None recorded')+(q?'\nOperator-confirmed counts: '+q.counts.map(x=>x.label+': '+x.count).join('; ')+'\nReviewed 2D area fractions: '+q.areas.map(x=>x.label+': '+x.percent.toFixed(1)+'% of selected outline').join('; '):'')+'\nThis is a photograph-based working description; verify directly.';
}
function grossDialog(){
 if(!state.image)return toast('Open a specimen first.');
 const d=state.grossDoc||{};
 const fields=[['part','Specimen part (demo ID)'],['procedure','Procedure'],['laterality','Laterality'],['orientation','Orientation / ink key'],['integrity','Specimen integrity'],['dimensions','Direct specimen dimensions'],['history','Relevant non-identifying history'],['lesion','Lesion location / direct dimensions'],['interfaces','Relationship to margins / adjacent tissue (operator observed)'],['grossComposition','Operator-assessed tissue composition / suspected necrosis'],['nodeCount','Directly examined lymph node count, if applicable'],['sections','Cassette / section log (operator-entered)']];
 openDialog('Gross description · working draft','<p>Use only non-identifiable teaching data. No diagnosis, stage or sampling recommendation is generated.</p><div class="gross-fields">'+fields.map(([id,name])=>'<div class="field"><label for="gross_'+id+'">'+name+'</label><input id="gross_'+id+'" maxlength="300" placeholder="Not recorded"></div>').join('')+'</div><div class="field"><label for="grossText">Editable description</label><textarea id="grossText" rows="7" maxlength="4000"></textarea></div><p id="grossCount" class="subtext"></p><div class="action-row"><button id="refreshGross" class="button subtle">Refresh from reviewed findings</button><button id="copyGross" class="button subtle">Copy draft</button><button id="saveGross" class="button strong">Save draft</button></div>',()=>{
  for(const [id] of fields)$('gross_'+id).value=d[id]||'';
  $('grossText').value=d.text||defaultGrossText();
  $('grossCount').textContent=reviewedObservations().length+' accepted annotations (not a verified count of biological structures).'+(d.text&&(JSON.stringify(d.accepted_annotations)!==JSON.stringify(reviewedObservations())||JSON.stringify(d.measurement_snapshot)!==JSON.stringify(measurementSnapshot())||d.quantification_snapshot!==quantificationSnapshot())?' Findings or measurements changed; review or refresh the draft.':'');
  const capture=()=>{const v={status:'UNFINALIZED_OPERATOR_DRAFT',text:$('grossText').value,accepted_annotations:state.grossDoc?.accepted_annotations||reviewedObservations(),measurement_snapshot:state.grossDoc?.measurement_snapshot||measurementSnapshot(),quantification_snapshot:state.grossDoc?state.grossDoc.quantification_snapshot:quantificationSnapshot(),updated_at:new Date().toISOString()};for(const [id] of fields)v[id]=$('gross_'+id).value;return v;};
  const save=()=>state.grossDoc=capture();
  for(const [id] of fields)$('gross_'+id).oninput=save;$('grossText').oninput=save;
  $('refreshGross').onclick=()=>{if(!confirm('Replace description text with the current reviewed annotations and measurements?'))return;$('grossText').value=defaultGrossText();state.grossDoc={...state.grossDoc,accepted_annotations:reviewedObservations(),measurement_snapshot:measurementSnapshot(),quantification_snapshot:quantificationSnapshot()};save();};
  $('copyGross').onclick=async()=>{save();try{await navigator.clipboard.writeText(fields.map(([id,name])=>name+': '+(state.grossDoc[id]||'Not recorded')).join('\n')+'\n\n'+state.grossDoc.text+'\nWorking draft – verify before use.');toast('Draft copied.');}catch{toast('Clipboard unavailable; select and copy the draft text.');}};
  $('saveGross').onclick=()=>{save();closeDialog();toast('Working draft saved in this session. Export JSON to retain it.');};
 });
}
function saveAnnotatedImage(){
 if(!state.image)return toast('Open a specimen first.');
 const accepted=currentFindings().filter(r=>r.status==='Accepted'&&(r.source!=='AI'||(analysisCurrent()&&(!r.analysis_input||r.analysis_input===state.analysisKey))));
 if(!accepted.length&&!state.measurements.length)return toast('Accept an annotation or record a measurement first.');
 const f=Math.min(1,2200/Math.max(state.naturalWidth,state.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(state.naturalWidth*f);c.height=Math.round(state.naturalHeight*f);const x=c.getContext('2d');x.drawImage(state.image,0,0,c.width,c.height);const size=Math.max(12,Math.round(c.width/75));x.font='600 '+size+'px sans-serif';x.lineWidth=Math.max(2,c.width/500);x.strokeStyle='#6de0bb';
 for(const r of accepted){if(r.box){const [a,z,w,h]=r.box;const left=a*c.width/1000,top=z*c.height/1000;x.strokeRect(left,top,w*c.width/1000,h*c.height/1000);const label=fitLabel(r.label,c.width-24,t=>x.measureText(t).width),tw=x.measureText(label).width+10,l=Math.min(left,c.width-tw),t=Math.max(0,top-size-8);x.fillStyle='#17252d';x.fillRect(l,t,tw,size+8);x.fillStyle='#fff';x.fillText(label,l+5,t+size+2);}else if(r.points?.length){x.beginPath();r.points.forEach((p,i)=>i?x.lineTo(p.x*f,p.y*f):x.moveTo(p.x*f,p.y*f));x.closePath();x.stroke();}}
 for(const m of state.measurements){x.strokeStyle='#ffe39e';x.beginPath();x.moveTo(m.a.x*f,m.a.y*f);x.lineTo(m.b.x*f,m.b.y*f);x.stroke();const text=labelMeasure(m);x.fillStyle='#17252d';const tw=Math.min(c.width,x.measureText(text).width+8),l=Math.max(0,Math.min(c.width-tw,m.b.x*f)),t=Math.max(0,Math.min(c.height-size-6,m.b.y*f-size-6));x.fillRect(l,t,tw,size+6);x.fillStyle='#fff';x.fillText(text,l+4,t+size);}
 x.fillStyle='#17252d';x.fillRect(0,c.height-size-8,c.width,size+8);x.fillStyle='#fff';x.fillText('Research only · operator-reviewed overlays; original preserved',5,c.height-5);
 c.toBlob(blob=>{if(!blob)return toast('PNG export failed.');const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='mopec-reviewed-image.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);},'image/png');
}

function reviewDialog(){
 if(!state.image){toast('Open a specimen first.');return;}
 const total=[...state.regions,...state.manual].filter(r=>r.status!=='Superseded').length;
 const pending=[...state.regions,...state.manual].filter(r=>r.status==='Pending'||r.status==='Edited').length;
 openDialog('Review & export',
 '<p>Review the proposed regions and quality checks before using the exported annotations as candidate training labels. Student review is not independent pathologist validation.</p>'+
 '<div class="metrics"><div><strong>'+total+'</strong><span>Image regions</span></div><div><strong>'+pending+'</strong><span>Unreviewed regions</span></div></div>'+
 '<div class="field"><label for="reviewStatus">Research review status</label><select id="reviewStatus"><option>Pending</option><option>Needs corrections</option><option>Reviewed (operator-attested)</option></select></div>'+
 '<div class="field"><label for="reviewNotes">Review notes / missing evidence</label><textarea id="reviewNotes" maxlength="1800" placeholder="What is uncertain or needs a second reviewer?"></textarea></div>'+
 '<div class="note">This export contains candidate annotations, not expert training labels. Use the Reference lab to document independent reference provenance and actual image-file checks.</div>'+
 '<div class="action-row"><button id="goBackResults" class="button subtle">Review regions</button><button id="downloadReview" class="button strong">Download research JSON</button></div>',()=>{
  $('reviewStatus').value=state.reviewStatus;$('reviewNotes').value=state.reviewNotes;
  $('reviewStatus').onchange=()=>state.reviewStatus=$('reviewStatus').value;
  $('reviewNotes').oninput=()=>state.reviewNotes=$('reviewNotes').value;
  $('goBackResults').onclick=()=>{closeDialog();openResults();};
  $('downloadReview').onclick=()=>{state.reviewNotes=$('reviewNotes').value;state.reviewStatus=$('reviewStatus').value;
    downloadJson('mopec-'+(state.entry.id||'research')+'-review.json',buildRecord());toast('Research review JSON exported.');};
 });
}
function calibrationDialog(){
 if(!state.image)return toast('Open a specimen first.');
 setTool('measure');state.calibrating=true;state.calibrationPoints=[];state.measuring=[];window.MopecInsightBridge?.showMeasure?.();setStatus('Calibrate: select two known ruler marks');toast('Select two known ruler marks on the same plane as the tissue.');
}
function finishCalibration(a,z){
 const pixels=Math.hypot(a.x-z.x,a.y-z.y);if(pixels<10){toast('Choose ruler marks farther apart.');return;}
 openDialog('Set physical scale','<p>Enter the known distance between the ruler marks. Confirm the ruler and tissue are in the same plane.</p><div class="field"><label for="calibrationLength">Known distance (mm)</label><input type="number" id="calibrationLength" min=".01" step="any"></div><div class="action-row"><button id="applyCalibration" class="button strong">Set scale</button></div>',()=>{$('applyCalibration').onclick=()=>{const v=Number($('calibrationLength').value);if(!Number.isFinite(v)||v<=0)return toast('Enter a positive distance in millimeters.');rememberEdit();state.mmPerPixel=v/pixels;state.scaleVerified=true;state.calibrationRecord={a,z,length_mm:v};closeDialog();renderMeasurementList();draw();setStatus('Operator-calibrated scale · verify perspective');window.MopecInsightBridge?.showMeasure?.();};});
}
function modelDialog(){
 openDialog('AI model selection',
  '<p>Choose a model for Insight questions. The localization search profile below controls which visible features the detector seeks. These models are exploratory and have <strong>not</strong> been ranked by independent PA/pathologist accuracy testing.</p>'+
  '<label class="checkline"><input type="radio" name="modelChoice" value="scout" '+(state.modelMode==='scout'?'checked':'')+'><span><strong>Llama 4 Scout</strong> · default vision-enabled research assistant.</span></label>'+
  '<label class="checkline"><input type="radio" name="modelChoice" value="quick" '+(state.modelMode==='quick'?'checked':'')+'><span><strong>Mistral Small 3.1</strong> · alternate research assistant; may overinterpret morphology.</span></label>'+
  '<label class="checkline"><input type="radio" name="modelChoice" value="detailed" '+(state.modelMode==='detailed'?'checked':'')+'><span><strong>Qwen 3.8 27B</strong> · alternate model; may be slow or time out.</span></label>'+
  '<div class="field"><label for="localizationProfile">Localization search</label><select id="localizationProfile"><option value="morphology" '+(state.localizationProfile!=='renal_landmarks'?'selected':'')+'>Visible tissue features</option><option value="renal_landmarks" '+(state.localizationProfile==='renal_landmarks'?'selected':'')+'>Kidney anatomical landmarks (experimental)</option></select><small>Landmark searches are not organ confirmation. Changing profile requires a new analysis; export reviewed work first.</small></div>'+
  '<div class="warning">No model in this list has calibrated pathology confidence or clinically verified classification, segmentation, staging or diagnostic performance.</div>'+
  '<div class="action-row"><button class="button strong" id="applyModel">Use selected model</button></div>',()=>{
   $('applyModel').onclick=()=>{
    const choice=document.querySelector('input[name="modelChoice"]:checked')?.value||'scout';
    const profile=$('localizationProfile').value;if(profile!==(state.localizationProfile||'morphology')&&state.regions.some(r=>r.source==='AI'&&r.status==='Accepted')&&!confirm('Changing search profiles will mark prior AI results as stale. Export your reviewed annotations first if needed. Continue?'))return;
    state.localizationProfile=profile;state.modelMode=choice;closeDialog();renderResults();draw();
    setStatus('Model selected: '+(choice==='scout'?'Llama 4 Scout':choice==='quick'?'Mistral Small 3.1':'Qwen 3.8')+' · clinical confidence unvalidated');
    toast('Research model preference updated.');
   };
  });
}

function sourceDialog(){
 const s=state.entry||{};
 openDialog('Image source & privacy',
 '<div class="field"><label>Image</label><strong>'+escapeHtml(s.name||'No image loaded')+'</strong></div>'+
 '<div class="field"><label>Source / attribution</label><span>'+escapeHtml(s.origin||'Not recorded')+'</span></div>'+
 '<div class="field"><label>License / permission</label><span>'+escapeHtml(s.license||'Not verified')+'</span></div>'+
 (s.url?'<p><a target="_blank" rel="noopener noreferrer" href="'+safeUrl(s.url)+'">Open original source record</a></p>':'')+
 '<div class="warning">Only public, synthetic, or explicitly authorized de-identified images belong in this demo. Do not use hospital cases, protected specimen identifiers or proprietary Mopec data without an approved environment and agreement.</div>'+
 '<p>Cloud AI transmission is initiated only when you select Analyze image or Clippy with Include image. This student interface is not a hospital data system.</p>');
}
function helpDialog(){
 const icons={"camera":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 7h4l2-3h6l2 3h4v13H3z\"/><circle cx=\"12\" cy=\"13\" r=\"4\"/></svg>","quality":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3 4 6v6c0 5 5 8 8 9 3-1 8-4 8-9V6z\"/><path d=\"m8 12 3 3 5-6\"/></svg>","adjust":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 3v18M12 3v18M19 3v18\"/><path d=\"M2 8h6M9 16h6M16 10h6\"/></svg>","scan":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"m15 15 3 3\"/></svg>","export":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h8\"/></svg>","database":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><ellipse cx=\"12\" cy=\"5\" rx=\"8\" ry=\"3\"/><path d=\"M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0\"/></svg>","reference":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 5h8l1 2 1-2h8v15h-8l-1 1-1-1H3zM12 7v13M6 9h3m-3 4h3m6-4h3m-3 4h3\"/></svg>","help":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01\"/></svg>","pan":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 12V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v5c0 4-3 7-7 7h-1c-2 0-4-1-5-3l-4-5a1.7 1.7 0 0 1 2-2l3 3\"/></svg>","select":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 3 14 11-7 1-3 6z\"/></svg>","box":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"4\" y=\"5\" width=\"16\" height=\"14\"/><path d=\"M4 3v4M2 5h4M20 17v4m-2-2h4\"/></svg>","outline":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m4 7 8-4 8 6-2 11-12-2z\"/><circle cx=\"4\" cy=\"7\" r=\"1.5\"/><circle cx=\"12\" cy=\"3\" r=\"1.5\"/><circle cx=\"18\" cy=\"20\" r=\"1.5\"/></svg>","brush":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 14 9-10a2 2 0 0 1 3 3L11 16M9 14c-5 0-3 4-6 6 6 1 10-1 8-4z\"/></svg>","erase":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m4 13 10-10 7 7-10 10H8zM9 8l7 7M11 20h10\"/></svg>","wand":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m4 20 13-13 3 3L7 23M13 11l3 3M5 3v6m-3-3h6M18 2v4m-2-2h4\"/></svg>","ruler":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m3 16 13-13 5 5L8 21zM8 11l3 3m1-7 3 3m-11 5 3 3\"/></svg>","undo":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m9 4-6 6 6 6M3 10h12a5 5 0 0 1 0 10h-3\"/></svg>","redo":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m15 4 6 6-6 6m6-6H9a5 5 0 0 0 0 10h3\"/></svg>","layers":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5\"/></svg>","fit":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5\"/><rect x=\"8\" y=\"8\" width=\"8\" height=\"8\"/></svg>","qr":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\"/><path d=\"M14 14h3v3h4m-7 4v-4m4 4h3\"/></svg>","import":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6\"/></svg>","assistant":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 4h16v13H9l-5 4z\"/><path d=\"M8 8h8m-8 4h5\"/></svg>","review":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 5h16v16H4zM8 3h8v4H8zM8 13l3 3 5-6\"/></svg>","label":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 5h11l7 7-7 7H3z\"/><circle cx=\"7\" cy=\"12\" r=\"1.5\"/></svg>","send":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m3 3 18 9-18 9 4-9zM7 12h14\"/></svg>","expand":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6\"/></svg>","menu":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 6h16M4 12h16M4 18h16\"/></svg>","close":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m5 5 14 14M19 5 5 19\"/></svg>","check":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m4 12 5 5L20 6\"/></svg>","copy":"<svg class=\"tool-glyph\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"8\" y=\"8\" width=\"12\" height=\"12\"/><path d=\"M16 8V4H4v12h4\"/></svg>"};
 const groups=[["Quick start","Examine a specimen",[["import","Open","Choose a teaching photo or import an authorized image."],["quality","Quality","Inspect the original and retain it or request a retake."],["scan","Analyze","Run preliminary image analysis."],["review","Review","Select, correct, accept or reject findings."],["assistant","Ask Insight","Ask about AI 3 by name, or select a finding and ask about this region. Use Include image to inspect it."],["export","Document","Enter specimen details, record sections, and export a reviewed image or JSON draft."]]],["Tools","Use the viewer",[["select","Select · V","Click a box to move it or resize a corner."],["pan","Pan · H","Drag to move the photograph; F fits the image."],["box","Box · B","Drag over a visible feature. Select a box to edit its geometry."],["outline","Outline · P","Tap three or more boundary points and Finish."],["ruler","Measure · M","Calibrate with two ruler marks, then select two endpoints. Rename, hide, delete or link distances in Measurements."],["brush","Brush / erase","Paint or erase the working mask. Attach it to the selected region to save; reopen it using Edit selected region mask."],["wand","Select by color","Tap similar pixels. Color selection does not establish anatomy."],["adjust","Adjust","Preview brightness, contrast or saturation. Hold Compare original to inspect unchanged pixels."],["layers","Layers","Control boxes, labels, outlines, measurements and masks."],["undo","Undo / redo","Ctrl/Command+Z; Ctrl/Command+Shift+Z."]]],["Troubleshooting","Recover and continue",[["camera","Camera / QR","Allow camera permission. Use Import or enter a permitted demo code if unavailable."],["scan","Slow or unavailable AI","Cancel the request and continue with manual tools; retry when available."],["ruler","Incorrect units","Calibrate a known ruler in the same plane; uncalibrated measurements are pixels."],["reference","Reference comparison","Use the Reference lab for independent annotations and dataset auditing."],["help","Missing findings","A model may miss abnormalities. Review the whole specimen; no validated confidence score."]]]];

 openDialog('Learn Insight','<input id="helpSearch" type="search" aria-label="Search help" placeholder="Find a tool…"><div class="help-nav">'+groups.map(([name],i)=>'<button type="button" data-topic="'+i+'">'+escapeHtml(name)+'</button>').join('')+'</div><div id="helpPractice"></div><div id="helpArticles"></div>',()=>{
 let active=0;
 const targets={select:'[data-tool=select]',pan:'[data-tool=move]',box:'[data-ext-tool=detect]',outline:'[data-tool=polygon]',ruler:'[data-tool=measure]',adjust:'[data-view=preprocess]',layers:'#layersBtn',quality:'#qcBtn',review:'#resultsBtn',assistant:'#clippyBtn',export:'[data-view=review]'};
 const render=()=>{const q=$('helpSearch').value.toLowerCase().trim();const matches=q?groups.map(([name,title,rows])=>[name,title,rows.filter(r=>r.slice(1).join(' ').toLowerCase().includes(q)||name.toLowerCase().includes(q))]).filter(g=>g[2].length):[groups[active]];
 document.querySelectorAll('[data-topic]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===active&&!q)));
 $('helpArticles').innerHTML=matches.map(([name,title,rows])=>'<section class="help-page"><h3>'+escapeHtml(title)+'</h3><div class="help-tool-list">'+rows.map(([key,label,desc])=>'<div class="help-tool">'+icons[key]+'<div><strong>'+escapeHtml(label)+'</strong><p>'+escapeHtml(desc)+'</p>'+(!q&&active===1&&targets[key]&&state.image?'<button class="text-button" type="button" data-try-tool="'+key+'">Open tool ↗</button>':'')+'</div></div>').join('')+'</div></section>').join('')||'<p>No matching tool.</p>';
 document.querySelectorAll('[data-try-tool]').forEach(btn=>btn.onclick=()=>{const el=document.querySelector(targets[btn.dataset.tryTool]);if(!el)return;closeDialog();el.click();});
 const practice=$('helpPractice');practice.replaceChildren();if(!q&&active===1&&state.image){
 const title=document.createElement('h3');title.textContent='Practice on the current photograph';const picker=document.createElement('select');picker.setAttribute('aria-label','Practice tool');for(const [value,label] of [['box','Draw a box'],['outline','Trace an outline'],['measure','Measure a line']]){const o=document.createElement('option');o.value=value;o.textContent=label;picker.append(o);}
 const caption=document.createElement('p'),cn=document.createElement('canvas'),result=document.createElement('p');result.setAttribute('aria-live','polite');const f=Math.min(1,600/Math.max(state.naturalWidth,state.naturalHeight));cn.width=Math.max(1,Math.round(state.naturalWidth*f));cn.height=Math.max(1,Math.round(state.naturalHeight*f));cn.className='help-practice-image';cn.setAttribute('aria-label','Isolated practice specimen image');const ctx=cn.getContext('2d');let start=null,box=null,points=[];
 const drawPractice=()=>{ctx.drawImage(state.image,0,0,cn.width,cn.height);ctx.strokeStyle='#ffe1a1';ctx.fillStyle='#ffe1a1';ctx.lineWidth=Math.max(2,cn.width/240);if(box)ctx.strokeRect(...box);if(points.length){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));if(picker.value==='outline'&&points.length>2)ctx.closePath();ctx.stroke();for(const p of points){ctx.beginPath();ctx.arc(p[0],p[1],3,0,Math.PI*2);ctx.fill();}}};
 const point=e=>{const r=cn.getBoundingClientRect();return [Math.max(0,Math.min(cn.width,(e.clientX-r.left)*cn.width/r.width)),Math.max(0,Math.min(cn.height,(e.clientY-r.top)*cn.height/r.height))];};
 const reset=()=>{start=null;box=null;points=[];caption.textContent=picker.value==='box'?'Drag around one visible structure.':picker.value==='outline'?'Tap at least three boundary points.':'Tap the two endpoints of a distance.';result.textContent='Practice only · case unchanged';drawPractice();};
 cn.onpointerdown=e=>{const p=point(e);if(picker.value==='box'){start=p;cn.setPointerCapture(e.pointerId);}else{if(picker.value==='measure'&&points.length>=2)points=[];points.push(p);if(picker.value==='measure'&&points.length===2){const dx=(points[1][0]-points[0][0])*state.naturalWidth/cn.width,dy=(points[1][1]-points[0][1])*state.naturalHeight/cn.height;result.textContent='Practice length: '+Math.round(Math.hypot(dx,dy))+' original-image pixels';}else if(picker.value==='outline')result.textContent=points.length+' points · '+(points.length>=3?'closed practice outline':'add more points');drawPractice();}};
 cn.onpointermove=e=>{if(!start)return;const p=point(e);box=[Math.min(p[0],start[0]),Math.min(p[1],start[1]),Math.abs(p[0]-start[0]),Math.abs(p[1]-start[1])];drawPractice();};cn.onpointerup=()=>{if(start&&box)result.textContent='Practice box drawn · no case change';start=null;};cn.onpointercancel=()=>start=null;
 const resetBtn=document.createElement('button');resetBtn.type='button';resetBtn.className='text-button';resetBtn.textContent='Reset exercise';resetBtn.onclick=reset;picker.onchange=reset;practice.append(title,picker,caption,cn,result,resetBtn);reset();
 }
 };
 document.querySelectorAll('[data-topic]').forEach(el=>el.onclick=()=>{active=Number(el.dataset.topic);$('helpSearch').value='';render();});$('helpSearch').oninput=render;render();
 });
}
function compareReferenceDialog(){
 if(!state.image||!analysisCurrent())return toast('Analyze the current image first.');
 if(state.useProcessedForAI)return toast('For a reference comparison, analyze the unadjusted original.');
 const src=state.image,entry=state.entry?.id;
 const make=boxes=>{const cn=document.createElement('canvas'),f=Math.min(1,1000/Math.max(src.naturalWidth,src.naturalHeight));cn.width=Math.round(src.naturalWidth*f);cn.height=Math.round(src.naturalHeight*f);const x=cn.getContext('2d');x.drawImage(src,0,0,cn.width,cn.height);x.strokeStyle='#efce57';x.lineWidth=Math.max(1,cn.width/250);for(const b of boxes)x.strokeRect(b[0]*cn.width/1000,b[1]*cn.height/1000,b[2]*cn.width/1000,b[3]*cn.height/1000);return cn.toDataURL('image/png');};
 const proposals=(state.analysis.candidates||[]).filter(r=>Array.isArray(r.box)&&r.box.length===4).map(r=>r.box);
 openDialog('Reference comparison','<p>Compare the initial AI boxes with a matching published reference. Upload the reference only after analysis. This is a visual comparison, not a quantitative validation.</p><div class="compare-grid"><figure><img src="'+make([])+'" alt="Original specimen"><figcaption>Original</figcaption></figure><figure><img src="'+make(proposals)+'" alt="Initial AI bounding boxes"><figcaption>Initial AI proposal</figcaption></figure><figure><img id="referencePreview" hidden alt="Independent reference"><figcaption>Reference</figcaption><label for="referenceBoxFile">Load matching reference image</label><input id="referenceBoxFile" type="file" accept="image/png,image/jpeg,image/webp"></figure></div><p class="subtext">Use only a reference of this exact photograph. Box overlap is not scored automatically. Published or derived reference status must be stated in your presentation.</p>',()=>{$('referenceBoxFile').onchange=()=>{const f=$('referenceBoxFile').files[0];if(!f||state.entry?.id!==entry||state.image!==src)return;const rd=new FileReader();rd.onload=()=>{const img=$('referencePreview');if(img&&state.image===src){img.src=rd.result;img.hidden=false;}};rd.readAsDataURL(f);};});
}
function drawReferenceMask(record,reference){
 const src=state.image;
 if(!src)throw Error('No specimen loaded.');
 if(reference.naturalWidth!==src.naturalWidth||reference.naturalHeight!==src.naturalHeight)
  throw Error('Mask dimensions must match the original image exactly. No implicit image resizing is allowed.');
 const accepted=state.manual.filter(x=>(x.status==='Accepted'||x.status==='Edited')&&x.points.length>=3);
 if(!accepted.length)throw Error('Accept at least one manual polygon to compare with the independent reference mask.');
 const max=1024,f=Math.min(1,max/Math.max(state.naturalWidth,state.naturalHeight));
 const w=Math.max(1,Math.round(f*state.naturalWidth)),h=Math.max(1,Math.round(f*state.naturalHeight));
 const c=document.createElement('canvas');c.width=w;c.height=h;const q=c.getContext('2d',{willReadFrequently:true});
 q.clearRect(0,0,w,h);q.fillStyle='#fff';
 for(const polygon of accepted){
  q.beginPath();
  polygon.points.forEach((p,i)=>{if(!i)q.moveTo(p.x*f,p.y*f);else q.lineTo(p.x*f,p.y*f);});
  q.closePath();q.fill();
 }
 const data=q.getImageData(0,0,w,h).data;
 const c2=document.createElement('canvas');c2.width=w;c2.height=h;
 const q2=c2.getContext('2d',{willReadFrequently:true});q2.drawImage(reference,0,0,w,h);
 const truth=q2.getImageData(0,0,w,h).data;
 let tp=0,fp=0,fn=0;
 for(let i=0;i<data.length;i+=4){
  const predicted=data[i+3]>100&&data[i]>=127;
  const referencePixel=truth[i+3]>=127&&(truth[i]>=128||truth[i+1]>=128||truth[i+2]>=128);
  if(predicted&&referencePixel)tp++;
  else if(predicted&&!referencePixel)fp++;
  else if(!predicted&&referencePixel)fn++;
 }
 const denominator=2*tp+fp+fn,union=tp+fp+fn;
 const dice=denominator?2*tp/denominator:1,iou=union?tp/union:1;
 return {dice:+dice.toFixed(4),iou:+iou.toFixed(4),compared_at_resolution:[w,h],
   preview_only:w!==state.naturalWidth||h!==state.naturalHeight,
   reference_source_unverified:true,reference_mask_expected_white_foreground:true,tp,fp,fn};
}
function exportManualMask(){
  if(!state.image){toast('Open a specimen image first.');return;}
  const polygons=state.manual.filter(p=>['Accepted','Edited'].includes(p.status)&&Array.isArray(p.points)&&p.points.length>=3);
  if(!polygons.length){toast('Accept an independently inspected manual outline before exporting a mask.');return;}
  const width=state.naturalWidth,height=state.naturalHeight;
  // Browser-side full-resolution mask export is intentionally limited. Very large
  // PathCam images require offline tiling to avoid exhausting workstation memory.
  if(width*height>16_000_000||Math.max(width,height)>8192){
    toast('Image is too large for safe in-browser mask export. Use an approved offline tiling workflow.');return;
  }
  const c=document.createElement('canvas');c.width=width;c.height=height;
  const q=c.getContext('2d');if(!q){toast('Cannot allocate mask canvas.');return;}
  q.fillStyle='#000';q.fillRect(0,0,width,height);q.fillStyle='#fff';
  for(const poly of polygons){
    q.beginPath();
    poly.points.forEach((p,i)=>i?q.lineTo(p.x,p.y):q.moveTo(p.x,p.y));
    q.closePath();q.fill();
  }
  c.toBlob(blob=>{
    if(!blob){toast('Could not encode a PNG mask; use the annotation JSON instead.');return;}
    const u=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=u;a.download=('mopec-'+(state.entry.id||'research')+'-manual-review-mask.png').replace(/[^a-z0-9._-]/gi,'_');
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
    toast('Binary manual mask exported. Operator acceptance is NOT independent ground truth.');
  },'image/png');
}

function trainingDialog(){
 if(!state.image){toast('Open a research image first.');return;}
 const accepted=state.manual.filter(x=>['Accepted','Edited'].includes(x.status)).length;
 openDialog('Dataset & validation',
 '<p>Prepare independently reviewed data for future tissue-specific segmentation or evaluation. No model weights are trained in this web browser.</p>'+
 '<div class="metrics"><div><strong>'+accepted+'</strong><span>Accepted manual contours</span></div><div><strong>'+(state.refFile?'1':'0')+'</strong><span>Reference mask supplied</span></div></div>'+
 '<h3>Reference annotation (optional)</h3>'+
 '<p>Import a <strong>binary PNG reference mask</strong> from an independent annotator, with exactly the same width/height as the original image. White = target, black = background. The source and expert status must be verified outside this tool.</p>'+
 '<div class="field"><label for="referenceUpload">Reference mask (PNG)</label><input type="file" id="referenceUpload" accept="image/png"></div>'+
 '<label class="checkline"><input type="checkbox" id="referenceAttest">I confirm this is an independently prepared and reviewed mask that I have permission to use.</label>'+
 '<button class="button subtle" id="compareMask" disabled>Preview mask agreement</button>'+
 '<div id="maskAgreement" class="note" style="display:none"></div>'+
 '<h3>Research export</h3>'+
 '<p>Download labeled regions, image provenance, reviewer decisions, QC observations and Clippy feedback. An export is a <em>candidate dataset record</em>, not a training-ready expert reference set.</p>'+
 '<div class="action-row"><button class="button subtle" id="exportClippySet">Export Clippy feedback</button><button class="button subtle" id="exportMask">Export manual mask PNG</button><button class="button strong" id="exportData">Export annotation record</button></div>'+
 '<p style="font-size:11px;margin-top:12px">For actual training, use the repository dataset-manifest validator and offline segmentation evaluator with a held-out, independent case split.</p>',()=>{
  let maskObjectURL=null,loaded=null,selectedFile=null;
  $('referenceUpload').onchange=async()=>{
   const file=$('referenceUpload').files[0];if(!file)return;
   if(file.type!=='image/png'||file.size>32_000_000){toast('Use a binary PNG under 32 MB.');return;}
   if(maskObjectURL)URL.revokeObjectURL(maskObjectURL);
   maskObjectURL=URL.createObjectURL(file);
   try{loaded=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Mask cannot be read'));im.src=maskObjectURL;});
    selectedFile=file;$('compareMask').disabled=false;toast('Reference PNG loaded; expert status is not independently verified.');}
   catch(e){toast(e.message);}
  };
  $('compareMask').onclick=()=>{
   if(!$('referenceAttest').checked){toast('Independent reference review and permission must be attested first.');return;}
   try{
    const metrics=drawReferenceMask(null,loaded);
    state.refImage=loaded;state.refFile=selectedFile;state.maskMetrics=metrics;
    $('maskAgreement').style.display='block';
    $('maskAgreement').textContent='Research overlap preview: Dice '+metrics.dice.toFixed(3)+' · IoU '+metrics.iou.toFixed(3)+'. '+
       (metrics.preview_only?'Masks were resampled for browser preview; use offline full-resolution evaluation for reporting.':'Full original dimensions used.')+
       ' Uploaded reference and reviewer qualifications are NOT independently verified.';
   }catch(e){toast(e.message);}
  };
  $('exportClippySet').onclick=()=>{
   downloadJson('mopec-clippy-evaluation.json',{schema:'ltu-mopec-clippy-eval/0.1',source:state.entry?.origin,
    messages:state.chatHistory.slice(-16),ratings:state.chatFeedback,
    labels_not_independently_verified:true,training_performed:false,
    instruction:'Expert review and licensed source citations are required before training.'});
   toast('Insight feedback dataset exported. No automatic model training occurred.');
  };
  $('exportMask').onclick=exportManualMask;
  $('exportData').onclick=()=>{
   downloadJson('mopec-'+state.entry.id+'-annotation-dataset.json',{
    schema:'ltu-mopec-image-annotation-dataset/0.1',record:buildRecord(),
    training_ready:false,needs_independent_mask_review:true,held_out_set_assigned:false,
    validation_metrics_not_established:true,
    scope:'Transfer record to approved dataset curation, do not train directly from unreviewed labels.'});
   toast('Candidate annotation record exported.');
  };
 });
}
function wire(){
 $('assessmentViewBtn').onclick=()=>setReviewView('assessment');$('regionViewBtn').onclick=$('reviewRegionsNow').onclick=()=>setReviewView('regions');$('measureCalibrate').onclick=calibrationDialog;$('measureNew').onclick=()=>{state.measuring=[];setTool('measure');};$('linkMeasurement').onchange=()=>{state.linkMeasurement=$('linkMeasurement').checked;state.measureRegionId=state.linkMeasurement?state.selected:null;renderMeasurementList();};$('helpBtn').onclick=helpDialog;$('previousFinding').onclick=()=>stepFinding(-1);$('nextFinding').onclick=()=>stepFinding(1);$('allLabels').onchange=draw;$('regionContext').onclick=()=>{state.regionContextId=null;state.suppressAutoRegion=true;syncRegionChip(null);};$('includeImage').addEventListener('change',()=>{if(!$('includeImage').checked){state.regionContextId=null;$('regionContext').hidden=true;}});$('quantifyRegions').onclick=quantificationDialog;$('quantifyFindings').onclick=quantificationDialog;$('grossingSearch').onclick=grossingTaskDialog;$('compareModels').onclick=compareModelsDialog;$('refineBroad').onclick=refineBroadDialog;$('grossDraft').onclick=grossDialog;$('saveAnnotated').onclick=saveAnnotatedImage;
 $('clippyBtn').onclick=()=>setPanel(state.activePanel==='chat'?null:'chat');
 $('resultsBtn').onclick=()=>setPanel(state.activePanel==='results'?null:'results');
 $('closePanel').onclick=()=>setPanel(null);
 $('specimenSelect').onchange=()=>{if($('specimenSelect').value)openSelected();};
 $('openBtn').onclick=openFileChooser;
 $('emptyOpenBtn').onclick=()=>{if(!$('specimenSelect').value)$('specimenSelect').value='kidney-cysts';openSelected();};
 $('fileInput').onchange=e=>{importImage(e.target.files[0]);e.target.value='';};
 for(const el of document.querySelectorAll('[data-tool]'))el.onclick=()=>{
  if(el.dataset.tool==='polygon'&&state.tool==='polygon'&&state.drawing.length){finishOutline();return;}
  if(!state.image){toast('Open a specimen first.');return;}setTool(el.dataset.tool);
 };
 $('qcBtn').onclick=qc;$('aiBtn').onclick=()=>analyze();
 $('cancelAiBtn').onclick=()=>state.request?.abort('cancel');
 $('undoBtn').onclick=undo;$('redoBtn').onclick=redo;$('fitBtn').onclick=fit;$('calibrateBtn').onclick=calibrationDialog;
 $('toolsTab').onclick=()=>setPanel('tools');$('expandPanel').onclick=()=>{$('sidePanel').classList.toggle('expanded');resize();};$('isolateBox').onchange=()=>{state.isolateBox=$('isolateBox').checked;draw();};$('showBoxLabels').onchange=()=>{state.layerOptions=state.layerOptions||{regions:true,contours:true,measurements:true,mask:true,opacity:28};state.layerOptions.labels=$('showBoxLabels').checked;draw();};$('compareReference').onclick=compareReferenceDialog;
 $('drawPicker').onchange=()=>{const t=$('drawPicker').value;if(!t)return;if(!state.image){$('drawPicker').value='';toast('Open an image first.');return;}const btn=document.querySelector(t==='polygon'?'[data-tool=polygon]':'[data-ext-tool='+t+']');if(state.tool!==t)btn?.click();$('drawPicker').value=t;};$('rerunAnalysis').onclick=()=>{if(state.working)return;if(confirm('Run an independent repeatability check? Previous proposals and decisions remain in the exported research record; new proposals require review.'))analyze({force:true});};
 $('findingsTab').onclick=()=>setPanel('results');$('assistantTab').onclick=()=>setPanel('chat');$('cancelChat').onclick=()=>state.chatRequest?.abort('cancel');
 $('layersBtn').onclick=()=>{state.layerOptions=state.layerOptions||{regions:true,contours:true,measurements:true,mask:true,opacity:28};const opts=state.layerOptions;openDialog('Image layers','<p>Show only the overlays you need. The original photograph is unchanged.</p>'+[['regions','Candidate boxes'],['labels','Box labels'],['contours','Manual outlines'],['measurements','Measurements'],['mask','Painted mask']].map(([k,n])=>'<label class="checkline"><input type="checkbox" data-layer="'+k+'" '+(opts[k]!==false?'checked':'')+'>'+n+'</label>').join('')+'<div class="field"><label for="maskOpacity">Mask opacity</label><input id="maskOpacity" type="range" min="0" max="80" value="'+opts.opacity+'"></div>',()=>{for(const el of document.querySelectorAll('[data-layer]'))el.onchange=()=>{opts[el.dataset.layer]=el.checked;if(el.dataset.layer==='labels')$('showBoxLabels').checked=el.checked;draw();window.MopecInsightBridge?.refreshOverlay?.();};$('maskOpacity').oninput=()=>{opts.opacity=Number($('maskOpacity').value);window.MopecInsightBridge?.refreshOverlay?.();};});};
 $('zoomIn').onclick=()=>zoomBy(1.2);$('zoomOut').onclick=()=>zoomBy(1/1.2);
 $('reviewBtn').onclick=reviewDialog;
 $('chatForm').onsubmit=askClippy;
 $('chatInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();askClippy(e);}});
 $('moreBtn').onclick=()=>{
  $('moreMenu').hidden=!$('moreMenu').hidden;$('moreBtn').setAttribute('aria-expanded',String(!$('moreMenu').hidden));
 };
 document.addEventListener('click',e=>{if(!e.target.closest('.case-tools'))hideMenu();});
 for(const btn of document.querySelectorAll('[data-menu]'))btn.onclick=()=>{
  const type=btn.dataset.menu;hideMenu();
  if(type==='help')helpDialog();if(type==='source')sourceDialog();
  if(type==='training')trainingDialog();if(type==='model')modelDialog();if(type==='export')reviewDialog();
  if(type==='calibration')calibrationDialog();
 };
 $('closeDialog').onclick=closeDialog;
 $('dialog').addEventListener('click',e=>{if(e.target===$('dialog'))closeDialog();});
 window.addEventListener('beforeunload',e=>{if(hasUnsaved()){e.preventDefault();e.returnValue='';}});
 const observer=new ResizeObserver(()=>resize());observer.observe($('imageStage'));observer.observe($('mainShell'));
}
function init(){
 $('sidePanel').append($('inspector'));wire();resize();catalog();setTool('move');
 $('chatModel').textContent='Research AI';
 $('includeImage').checked=false;
 const menu=$('moreMenu');const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.dataset.menu='calibration';b.textContent='Calibrate image scale';
 const mb=document.createElement('button');mb.type='button';mb.setAttribute('role','menuitem');mb.textContent='Research AI model';mb.dataset.menu='model';menu.insertBefore(mb,menu.querySelector('[data-menu="training"]'));mb.onclick=()=>{hideMenu();modelDialog();};
 b.hidden=true;menu.insertBefore(b,menu.querySelector('[data-menu="export"]'));
 b.onclick=()=>{hideMenu();calibrationDialog();};
}
window.MopecInsightBridge={state,availableRegions,regionName,regionBox,renderMeasurementList,setReviewView,locateRegion,chooseRegion,setTool,draw,resize,fit,geom,point,encodeImage,renderResults,buildRecord,downloadJson,loadImage,resetCase,openResults,reviewDialog,trainingDialog,helpDialog,openDialog,closeDialog,toast,setStatus,qc,finishOutline,undo,redo,rememberEdit,send,askClippy,setPanel};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();