/* Mopec Gross Copilot Focus: public/synthetic research only.
   No clinical claims, no implicit ground truth, no automatic AI actions. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const edits=[],redoes=[];
let editImage=null;
function snapshot(withMask=false){const fields=['drawing','measuring','measurements','manual','regions','selected','replacingId','mmPerPixel','scaleVerified'];const data={};for(const f of fields)data[f]=state[f]===undefined?null:JSON.parse(JSON.stringify(state[f]));return {data,analysisKey:state.analysisKey,mask:withMask?window.MopecInsightBridge?.snapshotMask?.():undefined,withMask};}
function rememberEdit(withMask=false){if(!state.image)return;if(editImage!==state.image){edits.length=redoes.length=0;editImage=state.image;}edits.push(snapshot(withMask));if(edits.length>14)edits.shift();while(edits.filter(x=>x.withMask).length>5)edits.splice(0,edits.findIndex(x=>x.withMask)+1);redoes.length=0;}
function restoreEdit(entry){const data={...entry.data};if(entry.analysisKey!==state.analysisKey)data.regions=[...data.regions.filter(x=>x.source==='Manual'),...state.regions.filter(x=>x.source!=='Manual')];Object.assign(state,data);if(entry.withMask)window.MopecInsightBridge?.restoreMask?.(entry.mask);renderResults();draw();window.MopecInsightBridge?.refreshOverlay?.();}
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
 state.activePanel=kind;
 $('sidePanel').hidden=!kind;
 $('resultsView').hidden=kind!=='results';
 $('chatView').hidden=kind!=='chat';
 $('panelTitle').textContent=kind==='chat'?'Mopec Insight':'Image findings';
 $('panelKicker').textContent=kind==='chat'?'ASSISTANT · CONTEXT AWARE':'RESULTS';
 $('clippyBtn').setAttribute('aria-expanded',kind==='chat'?'true':'false');
 $('resultsBtn').setAttribute('aria-expanded',kind==='results'?'true':'false');
 if(kind==='chat'){scrollChat();}
 $('findingsTab')?.setAttribute('aria-pressed',String(kind==='results'));$('assistantTab')?.setAttribute('aria-pressed',String(kind==='chat'));
 resize();
}
function openResults(){setPanel('results');renderResults();}
function resetCase(){
 if(state.request)state.request.abort();
 if(state.chatRequest)state.chatRequest.abort();
 state.chatRequest=null;state.chatBusy=false;state.insightQc=null;state.replacingId=null;edits.length=redoes.length=0;editImage=null;
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
 Object.assign(state,{image:null,imageUrl:null,naturalWidth:0,naturalHeight:0,zoom:1,panX:0,panY:0,
 drawing:[],measuring:[],measurements:[],manual:[],regions:[],selected:null,qc:null,
 analysis:null,analysisKey:null,working:false,request:null,chatHistory:[],chatFeedback:[],
 refImage:null,refFile:null,maskMetrics:null,mmPerPixel:null,scaleVerified:false,
 reviewStatus:'Pending',reviewNotes:'',researchId:'TEST-'+Date.now()});
 $('sendBtn').disabled=false;$('cancelChat').hidden=true;$('aiBtn').disabled=false;$('aiBtn').textContent='Analyze image';$('cancelAiBtn').hidden=true;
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
function hasUnsaved(){return state.manual.length>0||state.regions.length>0||state.drawing.length>0||!!state.qcDecision||!!state.humanClassification||!!window.MopecInsightBridge?.hasMask?.()||state.chatHistory.length>0||state.measurements.length>0;}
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
function draw(){
 const w=canvas.clientWidth||500,h=canvas.clientHeight||500;
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#353b40';ctx.fillRect(0,0,w,h);
 if(!state.image)return;
 geometry=geom();
 ctx.save();if(state.previewProcessed){const v=state.viewAdjustment;ctx.filter=`brightness(${100+v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%)`;}ctx.drawImage(state.image,geometry.x,geometry.y,geometry.width,geometry.height);ctx.restore();
 const display=(x,y)=>({x:geometry.x+x*geometry.scale,y:geometry.y+y*geometry.scale});
 for(const r of state.regions){
  if(state.layerOptions?.regions===false)continue;
  if(r.status==='Rejected'||r.status==='Superseded')continue;
  const x=geometry.x+r.box[0]/1000*geometry.width,y=geometry.y+r.box[1]/1000*geometry.height;
  const width=r.box[2]/1000*geometry.width,height=r.box[3]/1000*geometry.height;
  ctx.save();ctx.strokeStyle=r.status==='Accepted'?'#83e5c8':'#f0cd78';ctx.lineWidth=state.selected===r.id?3:2;
  ctx.setLineDash(r.status==='Accepted'?[]:[7,5]);ctx.strokeRect(x,y,width,height);ctx.setLineDash([]);
  if(state.selected===r.id){ctx.fillStyle='#192b36ed';ctx.fillRect(x,Math.max(y-24,4),Math.max(90,Math.min(210,(r.label||'Region').length*7+15)),22);ctx.fillStyle='#fff';ctx.font='12px "Segoe UI",sans-serif';ctx.fillText((r.label||'Region').slice(0,27),x+7,Math.max(y-9,18));}ctx.restore();
 }
 const polygon=(points,color,dashed)=>{
  if(!points.length)return;ctx.save();ctx.lineWidth=2.5;ctx.strokeStyle=color;ctx.fillStyle=color+'24';ctx.setLineDash(dashed?[6,5]:[]);
  ctx.beginPath();points.forEach((p,i)=>{const q=display(p.x,p.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});
  if(!dashed&&points.length>=3){ctx.closePath();ctx.fill();}ctx.stroke();ctx.restore();
 };
 if(state.layerOptions?.contours!==false)state.manual.forEach(r=>{if(r.status!=='Rejected'&&r.status!=='Superseded')polygon(r.points,r.status==='Accepted'?'#85e2c3':'#73c6e7',false);});
 polygon(state.drawing,'#f8d19b',true);
 for(const m of state.measurements){
  if(state.layerOptions?.measurements===false)continue;
  const a=display(m.a.x,m.a.y),b=display(m.b.x,m.b.y);
  ctx.strokeStyle='#fff0ad';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='13px "Segoe UI",sans-serif';ctx.fillText(labelMeasure(m),b.x+7,b.y-9);
 }
 if(state.measuring.length===1){const a=display(state.measuring[0].x,state.measuring[0].y);
  ctx.strokeStyle='#fff0ad';ctx.beginPath();ctx.arc(a.x,a.y,5,0,2*Math.PI);ctx.stroke();}
 $('zoomLabel').textContent=Math.round(state.zoom*100)+'%';
}
function labelMeasure(m){
 const pixels=Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y);
 return state.mmPerPixel? (pixels*state.mmPerPixel).toFixed(2)+' mm (manual calibration)':Math.round(pixels)+' px (uncalibrated)';
}
function point(e){
 const rect=canvas.getBoundingClientRect(),g=geom();
 const x=(e.clientX-rect.left-g.x)/g.scale,y=(e.clientY-rect.top-g.y)/g.scale;
 return {x,y,within:x>=0&&y>=0&&x<state.naturalWidth&&y<state.naturalHeight};
}
function setTool(tool){
 state.tool=tool;
 for(const el of document.querySelectorAll('[data-tool]')){
  const on=el.dataset.tool===tool;el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));
 }
 canvas.classList.toggle('tool-polygon',tool==='polygon');canvas.classList.toggle('tool-measure',tool==='measure');
 $('measureHint').textContent=tool==='polygon'?'Tap points, then press Enter or Finish outline.':tool==='measure'?'Choose two points; measurements are pixels until calibrated.':'';
 const btn=document.querySelector('[data-tool="polygon"]');btn.textContent=tool==='polygon'&&state.drawing.length?'Finish outline':'Outline';
 draw();
}
function finishOutline(){
 if(state.drawing.length<3){toast('Outline needs at least three points.');return;}
 const previous=state.replacingId?[...state.regions,...state.manual].find(x=>x.id===state.replacingId):null;
 const name=prompt('Label this visible region (no diagnosis required):',previous?.label||'Visible region');
 if(name===null)return;
 rememberEdit();
 state.manual.push({id:'M'+Date.now(),label:name.trim().slice(0,70)||'Visible region',points:state.drawing.map(p=>({x:p.x,y:p.y})),status:'Pending',created_at:new Date().toISOString()});
 if(previous){previous.status='Superseded';state.replacingId=null;}
 state.drawing=[];setTool('move');setStatus('Manual outline added · review before training');renderResults();openResults();
}
function undo(){if(!edits.length){toast('Nothing to undo.');return;}const entry=edits.pop();redoes.push(snapshot(entry.withMask));restoreEdit(entry);toast('Edit undone.');}
canvas.addEventListener('pointerdown',e=>{
 if(!state.image)return;
 const p=point(e);
 if(state.tool==='move'){drag={x:e.clientX,y:e.clientY,px:state.panX,py:state.panY};canvas.setPointerCapture(e.pointerId);return;}
 if(!p.within)return;
 if(state.tool==='polygon'){rememberEdit();state.drawing.push(p);setTool('polygon');}
 if(state.tool==='measure'){
  rememberEdit();state.measuring.push(p);
  if(state.measuring.length===2){
   state.measurements.push({a:state.measuring[0],b:state.measuring[1]});state.measuring=[];
   setStatus('Measurement recorded · '+labelMeasure(state.measurements.at(-1)));
  }
  draw();
 }
});
canvas.addEventListener('pointermove',e=>{
 if(!drag)return;state.panX=drag.px+e.clientX-drag.x;state.panY=drag.py+e.clientY-drag.y;draw();
});
canvas.addEventListener('pointerup',()=>{drag=null;});
canvas.addEventListener('pointercancel',()=>{drag=null;});
canvas.addEventListener('dblclick',e=>{if(state.tool==='polygon'){e.preventDefault();if(state.drawing.length>=3)finishOutline();}});
canvas.addEventListener('wheel',e=>{if(!state.image)return;e.preventDefault();zoomBy(e.deltaY>0?.9:1.1);},{passive:false});
document.addEventListener('keydown',e=>{
 if($('dialog').open)return;
 if(e.key==='Escape'){if(state.activePanel){setPanel(null);return;}if(state.drawing.length){state.drawing=[];setTool('move');}}
 if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
 if(e.key==='Enter'&&state.tool==='polygon'){e.preventDefault();finishOutline();}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
 if(e.key.toLowerCase()==='f'&&state.image)fit();
});
function encodeImage(maxDim=700){
 if(!state.image)return null;
 const scale=Math.min(1,maxDim/Math.max(state.naturalWidth,state.naturalHeight));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(state.naturalWidth*scale));c.height=Math.max(1,Math.round(state.naturalHeight*scale));
 const x=c.getContext('2d');if(state.useProcessedForAI){const v=state.viewAdjustment;x.filter=`brightness(${100+v.brightness}%) contrast(${v.contrast}%) saturate(${v.saturation}%)`;}x.drawImage(state.image,0,0,c.width,c.height);
 return c.toDataURL('image/jpeg',.73);
}
function analyze(){
 permissionThen(async()=>{
 const startedAt=performance.now();
 if(state.working)return;
 const inputImage=state.image,analysisKey=state.entry.id+'|'+state.modelMode+'|'+JSON.stringify(state.useProcessedForAI?state.viewAdjustment:null);
 if(state.analysis&&state.analysisKey===analysisKey){openResults();toast('Showing the existing result for this image.');return;}
 state.working=true;$('aiBtn').disabled=true;$('aiBtn').textContent='Analyzing…';$('cancelAiBtn').hidden=false;
 setStatus('Research AI is analyzing the image…');
 const ctrl=new AbortController();state.request=ctrl;
 const timeout=setTimeout(()=>ctrl.abort('timeout'),55000);
 try{
  const image=encodeImage(state.modelMode==='detailed'?740:620);
  if(!image)throw Error('Could not prepare image');
  let res=await fetch(state.modelMode==='scout'?'/api/insight/vision':state.modelMode==='quick'?'/api/focus/vision-fast':'/api/focus/vision',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({image,source:'Gross specimen photograph; organ hint: '+(state.entry.organ||'unknown')}),
    signal:ctrl.signal});
  if(res.status===404){res=await fetch(state.modelMode==='quick'?'/api/vision':'/api/v22/vision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,source:'Gross specimen photograph; organ hint: '+(state.entry.organ||'unknown')}),signal:ctrl.signal});}
  const result=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(result.error||'Model unavailable; use manual outline');
  if(state.image!==inputImage||ctrl.signal.aborted||state.request!==ctrl)return;
  const currentKey=state.entry.id+'|'+state.modelMode+'|'+JSON.stringify(state.useProcessedForAI?state.viewAdjustment:null);if(currentKey!==analysisKey){setStatus('Analysis input changed. Run analysis again.');return;}
  state.analysis=result;state.analysisKey=analysisKey;state.analysisLatencyMs=Math.round(performance.now()-startedAt);
  state.regions=[...state.regions.filter(r=>r.source==='Manual'||(r.source==='AI'&&r.status!=='Pending')).map(r=>r.source==='AI'?{...r,status:'Superseded',prior_status:r.status}:r),...(result.candidates||[]).filter(x=>Array.isArray(x.box)&&x.box.length===4&&x.box.every(Number.isFinite))
  .map((x,i)=>({id:'AI-'+Date.now()+'-'+i,label:String(x.label||'Candidate region'),rationale:String(x.rationale||''),
    box:x.box.map(Number),status:'Pending',source:'AI',model:result.model||'Unknown',analysis_input:analysisKey}))];
  setStatus('AI returned '+state.regions.length+' proposed regions in '+(state.analysisLatencyMs/1000).toFixed(1)+'s · unvalidated');
  renderResults();openResults();draw();
 }catch(e){if(state.request!==ctrl)return;if(ctrl.signal.aborted){setStatus('AI analysis cancelled or timed out · image and annotations remain available');toast('AI unavailable. Continue with local QC or manual outline.');}
  else{setStatus('AI unavailable · manual tools remain available');toast(e.message);}}
 finally{clearTimeout(timeout);if(state.request!==ctrl)return;state.working=false;state.request=null;$('aiBtn').disabled=false;$('aiBtn').innerHTML='<span class="ai-dot"></span> Analyze image';$('cancelAiBtn').hidden=true;}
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
  state.replacingId=id;state.drawing=[];setTool('polygon');setPanel(null);
  toast('Trace the corrected boundary on the image. Finish with Enter.');return;
 }
 if(!item)return;
 if(decision==='Edited'){const label=prompt('Correct the region label:',item.label);if(label===null)return;rememberEdit();item.label=label.trim().slice(0,70)||item.label;}else rememberEdit();
 item.status=decision;
 renderResults();draw();setStatus('Region '+item.label+' · '+decision+' by research user');
}
function renderResults(){
 $('regionCount').textContent=(state.regions.length+state.manual.length)||'';
 $('resultsCount').textContent=state.regions.length+state.manual.length?'('+String(state.regions.length+state.manual.length)+')':'';
 const q=$('qcSummary');
 q.hidden=!state.qc;
 if(state.qc){
  const m=state.qc;
  q.classList.toggle('warning',m.flags.length>0);
  q.innerHTML='<h3>Image quality <span class="muted">· screening only</span></h3>'+
   '<p>'+m.dimensions.join(' × ')+' px · mean brightness '+m.mean_brightness+'/255</p>'+
   '<p>Bright clipped '+m.bright_fraction+'% · dark '+m.dark_fraction+'%</p>'+
   (m.flags.length?m.flags.map(f=>'<p>• '+escapeHtml(f)+'</p>').join(''):'<p>No screening flags; still inspect focus, scale, color and completeness manually.</p>')+
   '<p class="muted">Heuristic thresholds are not validated for clinical use.</p>'+
   '<button class="button subtle" id="qcConfirm" type="button">'+(m.reviewer_assessment==='Reviewed'?'Reviewed ✓':'Mark QC reviewed')+'</button>';
  $('qcConfirm').onclick=()=>{m.reviewer_assessment='Reviewed';renderResults();};
 }
 const x=$('modelSummary');
 x.hidden=!state.analysis;
 if(state.analysis){
  const a=state.analysis;
  const readable=(a.morphology||'No specific gross-image description was returned.').split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean).slice(0,8).map(sentence=>'<p>'+escapeHtml(sentence)+'</p>').join('');
  x.innerHTML='<h3>Image analysis <span class="muted">· AI proposal</span></h3>'+
    '<div class="finding-group"><div class="finding-label">VISUAL DESCRIPTION TO VERIFY</div>'+readable+'</div>'+
    '<div class="finding-group"><div class="finding-label">SOURCE / ORGAN CHECK</div><p>Source label: '+escapeHtml(state.entry?.organ||'Unknown')+' · AI hypothesis: '+escapeHtml(a.organ_hypothesis||'Not established')+'</p></div>'+
    ((a.quality_flags||[]).length?'<div class="finding-group"><div class="finding-label">MODEL QA NOTES</div>'+a.quality_flags.map(t=>'<p>• '+escapeHtml(t)+'</p>').join('')+'</div>':'')+
    '<div class="finding-group"><div class="finding-label">MODEL & STATUS</div><p>'+escapeHtml(a.model||'Unidentified')+'</p><p>Calibrated diagnostic confidence: <strong>not available</strong> · '+state.regions.length+' candidate regions.</p></div>'+
    '<p class="result-qualifier">Review morphology against the original photo. No source caption, image-only impression or AI region establishes clinical ground truth.</p>';

 }
 const list=$('regionsList'),items=[...state.regions,...state.manual];
 if(!items.length){list.innerHTML='<p class="muted">'+(state.analysis?'No structured regions proposed. Use Outline to mark a visible structure.':'No regions yet. Draw an outline or request preliminary AI suggestions.')+'</p>';return;}
 list.innerHTML='';
 for(const item of items){
  const el=document.createElement('article');el.className='region'+(item.status==='Accepted'?' reviewed':'');
  el.innerHTML='<div class="region-top"><span class="region-title">'+escapeHtml(item.label)+'</span><span class="region-status">'+escapeHtml(item.status)+'</span></div>'+
    '<p>'+(item.source==='AI'?'AI suggested region · '+escapeHtml(item.rationale||'Review the image'):
    item.source==='Manual'?'User-drawn detection box · '+escapeHtml(item.rationale||'Review coordinates'):'Human-drawn outline · independent reference not established')+'</p>'+
    '<div class="region-actions"><button data-action="locate">Locate</button><button data-action="accept">Accept</button><button data-action="edit">'+(item.source==='AI'?'Redraw':'Rename')+'</button><button data-action="reject">Reject</button></div>';
  el.querySelector('[data-action=locate]').onclick=()=>{state.selected=item.id;draw();};
  el.querySelector('[data-action=accept]').onclick=()=>reviewRegion(item.id,'Accepted');
  el.querySelector('[data-action=edit]').onclick=()=>reviewRegion(item.id,item.source==='AI'?'Redraw':'Edited');
  el.querySelector('[data-action=reject]').onclick=()=>reviewRegion(item.id,'Rejected');
  list.append(el);
 }
}
function appendInline(root,text){
 const parts=String(text).split(/(\*\*[^*]+\*\*)/g);
 for(const part of parts){
  if(part.startsWith('**')&&part.endsWith('**')&&part.length>4){
   const strong=document.createElement('strong');strong.textContent=part.slice(2,-2);root.append(strong);
  }else root.append(document.createTextNode(part));
 }
}
function renderChatMarkdown(root,text){
 const lines=String(text||'').replace(/\r/g,'').split('\n').slice(0,130);
 let list=null,listType='';
 for(const raw of lines){
  const line=raw.trim();if(!line){list=null;listType='';continue;}
  if(/^[-*_]{3,}$/.test(line)){list=null;listType='';continue;}
  const heading=line.match(/^#{1,5}\s+(.+)$/);
  if(heading){
   list=null;listType='';
   const h=document.createElement('h3');appendInline(h,heading[1]);root.append(h);continue;
  }
  const bullet=line.match(/^[-*]\s+(.+)$/),numbered=line.match(/^\d+[.)]\s+(.+)$/);
  if(bullet||numbered){
   const type=bullet?'ul':'ol';
   if(!list||listType!==type){list=document.createElement(type);listType=type;root.append(list);}
   const li=document.createElement('li');appendInline(li,(bullet||numbered)[1]);list.append(li);continue;
  }
  list=null;listType='';
  const quote=line.match(/^>\s*(.+)$/);
  if(quote){const block=document.createElement('blockquote');appendInline(block,quote[1]);root.append(block);continue;}
  const p=document.createElement('p');appendInline(p,line);root.append(p);
 }
}

function scrollChat(){const b=$('chatMessages');requestAnimationFrame(()=>b.scrollTop=b.scrollHeight);}
function addMessage(role,text,sources=[],metadata=null){
 const node=document.createElement('div');node.className='message '+role;
 if(role==='user'){node.textContent=text;}
 else{
  const label=document.createElement('div');label.className='message-label';label.textContent='Mopec Insight';node.append(label);
  const p=document.createElement('div');p.className='rendered-response';renderChatMarkdown(p,text);node.append(p);
  if(sources?.length){
   const refs=document.createElement('div');refs.className='sources';
   for(const s of sources){
    const a=document.createElement('a');a.href=safeUrl(s.source_url||'#');a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=s.title+' · '+(s.scope||'Research reference (approval unverified)');
    refs.append(a);
   }
   node.append(refs);
  }
  if(metadata?.recordId){
   const row=document.createElement('div');row.className='feedback-row';
   const controls=[];
   const save=(rating,reason='')=>{const record={record_id:metadata.recordId,rating,reason,at:new Date().toISOString(),model:metadata.model,source_image_id:state.entry?.id||null,reviewer_role:'Unverified research participant',expert_verified:false};state.chatFeedback=state.chatFeedback.filter(x=>x.record_id!==record.record_id);state.chatFeedback.push(record);controls.forEach(([key,btn])=>btn.setAttribute('aria-pressed',String(key===rating)));toast('Feedback recorded for this session. Export the case to retain it.');};
   for(const [key,title,icon] of [['useful','Helpful','M7 10V20H3V10H7 M7 10L12 3C15 3 15 6 14 9H19Q21 9 20 12L18 19H7'],['needs_review','Not helpful','M7 14V4H3V14H7 M7 14L12 21C15 21 15 18 14 15H19Q21 15 20 12L18 5H7'],['reported','Report an issue','M5 21V3 M5 4H19L16 9L19 14H5']]){
    const btn=document.createElement('button');btn.type='button';btn.title=title;btn.setAttribute('aria-label',title);btn.setAttribute('aria-pressed','false');btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+icon+'"/></svg><span>'+title+'</span>';
    controls.push([key,btn]);btn.onclick=()=>{if(key!=='reported'){save(key);return;}openDialog('Report an assistant response','<p>Choose the problem. Reports are research feedback, not verified medical corrections.</p><div class="field"><label for="reportReason">Reason</label><select id="reportReason"><option>Incorrect information</option><option>Incorrect image interpretation</option><option>Unsupported citation</option><option>Missing information</option><option>Unclear or irrelevant</option><option>Privacy or safety concern</option></select></div><div class="action-row"><button type="button" id="saveReport" class="button strong">Record report</button></div>',()=>{$('saveReport').onclick=()=>{save(key,$('reportReason').value);closeDialog();};});};row.append(btn);
   }
   node.append(row);
  }
 }
 $('chatMessages').append(node);scrollChat();
}
async function askClippy(event){
 if(event)event.preventDefault();
 if(state.chatBusy)return;
 const question=$('chatInput').value.trim();
 if(question.length<3){toast('Enter a question for Insight.');return;}
 const attach=$('includeImage').checked;
 if(attach&&!state.image){toast('Open an image or turn off Include image.');return;}
 const submit=()=>send(question,attach);
 if(attach)permissionThen(submit);else submit();
}
async function send(question,attach){
 state.chatBusy=true;const startedAt=performance.now();$('sendBtn').disabled=true;$('chatInput').value='';
 addMessage('user',question);
 const waiting=document.createElement('div');waiting.className='message assistant';waiting.textContent='Reviewing your question…';$('chatMessages').append(waiting);scrollChat();
 const ctrl=new AbortController(),caseImage=state.image;state.chatRequest=ctrl;$('cancelChat').hidden=false;const timer=setTimeout(()=>ctrl.abort('timeout'),58000);
 try{
  const payload={question,source:state.entry?'Gross research photograph · organ hint '+state.entry.organ:'No image attached',
    image:attach?encodeImage(560):'',conversation:state.chatHistory.slice(-4).map(x=>({role:x.role,content:x.content})),
    preliminary_analysis:attach&&state.analysis?{organ:state.analysis.organ_hypothesis,morphology:state.analysis.morphology}:null};
  let response=await fetch(state.modelMode==='scout'?'/api/insight/ask':state.modelMode==='quick'?'/api/focus/ask-fast':'/api/focus/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctrl.signal});
  if(response.status===404)response=await fetch(state.modelMode==='quick'?'/api/ask':'/api/v22/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctrl.signal});
  const data=await response.json().catch(()=>({}));
  waiting.remove();
  if(state.chatRequest!==ctrl||state.image!==caseImage||ctrl.signal.aborted)return;
  if(!response.ok)throw Error(data.error||'Assistant request failed. Please try again.');
  const answer=String(data.answer||'No answer was returned.').slice(0,5000).replace(/\[DRAFT\s+(\d+)\]/gi,'[Research reference $1 — not institution-approved]').replace(/\bstudent draft\b/gi,'student reference (not institution-approved)');
  const id='CHAT-'+Date.now();state.lastAssistantLatencyMs=Math.round(performance.now()-startedAt);
  state.chatHistory.push({role:'user',content:question},{role:'assistant',content:answer,model:data.model||null,latency_ms:state.lastAssistantLatencyMs,source_count:data.sources?.length||0,id});
  state.chatHistory=state.chatHistory.slice(-16);
  addMessage('assistant',answer,(data.sources||[]).map(src=>({...src,scope:String(src.scope||'').replace(/draft/gi,'unapproved reference')})),{recordId:id,model:data.model||null,question});
  $('chatModel').textContent=(data.model||'Research AI').replace(/^@cf\//,'');
 }catch(e){waiting.remove();if(state.chatRequest!==ctrl)return;addMessage('assistant',ctrl.signal.aborted?'Request cancelled or timed out. You can retry.':'The assistant is unavailable. Manual tools and references remain available.');toast(String(e.message||e));}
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
 const decisions=[...state.regions.map(r=>({origin:r.source==='Manual'?'Human detection box':'AI proposal',id:r.id,label:r.label,box_xywh_normalized_1000:r.box,status:r.status,rationale:r.rationale,
    model:r.model,calibrated_confidence:null})),...state.manual.map(r=>({origin:'Manual contour',id:r.id,label:r.label,
    polygon_normalized_1000:normalizedPoints(r.points),status:r.status}))];
 return {
  schema:'ltu-mopec-gross-copilot/insight-1.0',exported_at:new Date().toISOString(),research_only:true,model_preference:state.modelMode,image_adjustments:{...state.viewAdjustment,analyzed_adjusted_image:state.useProcessedForAI},qc_disposition:state.qcDecision,classification:state.humanClassification,
  patient_data_allowed:false,diagnosis_provided:false,clinical_validation_status:'NOT_VALIDATED',
  specimen:{research_id:state.researchId,source_image_id:entry.id||null,source_name:entry.name||null,
    organ_hint_from_source:entry.organ||null,source_url:entry.url||null,origin:entry.origin||null,
    license:entry.license||'Unverified',permission_attested:state.entry?.kind==='catalog'||state.localConsent,
    image_width:state.naturalWidth,image_height:state.naturalHeight,
    source_caption_is_not_model_ground_truth:true},
  image_quality:state.qc||{status:'Not screened'},
  vision_model:state.analysis?{model:state.analysis.model||'Unknown',status:state.analysis.status,latency_ms:state.analysisLatencyMs||null,
    morphology_unvalidated:state.analysis.morphology||null,
    no_calibrated_confidence_available:true}:null,
  annotations:decisions,
  measurements:state.measurements.map(m=>({a_image_px:m.a,b_image_px:m.b,
    length_pixels:+Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y).toFixed(3),
    length_mm_if_operator_calibrated:state.mmPerPixel?+(Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y)*state.mmPerPixel).toFixed(3):null})),
  scale:{mm_per_pixel:state.mmPerPixel,operator_calibrated:state.scaleVerified,
    calibration_is_not_machine_verified:true},
  research_review:{status:state.reviewStatus,notes:state.reviewNotes,reviewer_credentials_verified:false},
  independent_reference_mask:state.refFile?{filename:state.refFile.name,dimensions:[state.refImage?.naturalWidth,state.refImage?.naturalHeight],
    operator_attested_reference:!!state.refImage,
    uploaded_reference_is_not_independently_verified:true,
    preliminary_overlap:state.maskMetrics}:null,
  clippy:{answer_evaluations:state.chatFeedback,recent_turns:state.chatHistory.slice(-10),retrieval_service_connected:false,
    sources_cited_are_not_necessarily_institution_approved:true},
  objective_2_adapter:{status:'PENDING_SERVICE_INTEGRATION',corpus_version:null,
    accepted_labels:decisions.filter(x=>x.status==='Accepted'||x.status==='Edited').map(x=>x.label),
    request:'Retrieve approved passages only; cite exact versions; abstain if unsupported.'},
  disclaimer:'Research annotation record. No diagnostic, billing, or clinical-ground-truth status is established.'
 };
}
function reviewDialog(){
 if(!state.image){toast('Open a specimen first.');return;}
 const total=state.regions.length+state.manual.length;
 const pending=[...state.regions,...state.manual].filter(r=>r.status==='Pending').length;
 openDialog('Review & export',
 '<p>Review the proposed regions and quality checks before using the exported annotations as candidate training labels. Student review is not independent pathologist validation.</p>'+
 '<div class="metrics"><div><strong>'+total+'</strong><span>Image regions</span></div><div><strong>'+pending+'</strong><span>Unreviewed regions</span></div></div>'+
 '<div class="field"><label for="reviewStatus">Research review status</label><select id="reviewStatus"><option>Pending</option><option>Needs corrections</option><option>Reviewed (operator-attested)</option></select></div>'+
 '<div class="field"><label for="reviewNotes">Review notes / missing evidence</label><textarea id="reviewNotes" maxlength="1800" placeholder="What is uncertain or needs a second reviewer?"></textarea></div>'+
 '<div class="note">No independent ground truth is bundled with this specimen. Do not report clinical accuracy from the source label or model confidence.</div>'+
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
 if(!state.image){toast('Open a specimen first.');return;}
 openDialog('Calibrate a measurement',
 '<p>Use a ruler or verified physical reference visible in the image. Do not infer a millimeter scale from a photographed object without a known length.</p>'+
 '<div class="field"><label for="calibrationMeasure">Choose a measured ruler segment</label><select id="calibrationMeasure">'+
 state.measurements.map((m,i)=>'<option value="'+i+'">Segment '+(i+1)+' · '+Math.round(Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y))+' pixels</option>').join('')+'</select></div>'+
 '<div class="field"><label for="calibrationLength">Actual physical segment length (mm)</label><input type="number" id="calibrationLength" min=".01" step=".01" placeholder="Measured ruler length"></div>'+
 '<div class="action-row"><button class="button strong" id="applyCalibration">Apply operator calibration</button></div>',()=>{
  $('applyCalibration').disabled=!state.measurements.length;
  $('applyCalibration').onclick=()=>{
   const i=Number($('calibrationMeasure').value),m=state.measurements[i],v=Number($('calibrationLength').value);
   if(!m||!Number.isFinite(v)||v<=0)return toast('Select a segment and positive millimeter distance.');
   const pixels=Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y);
   if(pixels<2)return toast('Segment is too short to calibrate reliably.');
   rememberEdit();state.mmPerPixel=v/pixels;state.scaleVerified=true;closeDialog();draw();
   toast('Manual scale set. Verify perspective and ruler position before use.');
  };
 });
}
function modelDialog(){
 openDialog('AI model selection',
  '<p>Choose an available multimodal model for the next image analysis or Insight question. These models are exploratory and have <strong>not</strong> been ranked by independent PA/pathologist accuracy testing.</p>'+
  '<label class="checkline"><input type="radio" name="modelChoice" value="scout" '+(state.modelMode==='scout'?'checked':'')+'><span><strong>Llama 4 Scout</strong> · default vision-enabled research model; one public image analysis returned structured regions in about 12 seconds.</span></label>'+
  '<label class="checkline"><input type="radio" name="modelChoice" value="quick" '+(state.modelMode==='quick'?'checked':'')+'><span><strong>Mistral Small 3.1</strong> · alternate free-tier route, approximately 9 seconds on one image; may overinterpret morphology.</span></label>'+
  '<label class="checkline"><input type="radio" name="modelChoice" value="detailed" '+(state.modelMode==='detailed'?'checked':'')+'><span><strong>Qwen 3.8 27B</strong> · alternate model; may be slow or time out.</span></label>'+
  '<div class="warning">No model in this list has calibrated pathology confidence or clinically verified classification, segmentation, staging or diagnostic performance.</div>'+
  '<div class="action-row"><button class="button strong" id="applyModel">Use selected model</button></div>',()=>{
   $('applyModel').onclick=()=>{
    const choice=document.querySelector('input[name="modelChoice"]:checked')?.value||'scout';
    if(choice!==state.modelMode&&state.regions.some(r=>['Accepted','Edited'].includes(r.status))&&
       !confirm('There are accepted annotations from a previous model. Export them before changing model. Continue?'))return;
    state.modelMode=choice;state.analysisKey=null;closeDialog();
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
 const topics=[
 ['Start here','Choose a public specimen or use Open kidney example. Local image import and camera are for permitted research images. The source title is metadata, not a model prediction.'],
 ['Capture and QR','Camera opens the device camera after permission; confirm that the scene is permitted and capture. Scan accepts the sample case identifier using a camera or keyboard. A classroom website QR opens the app in the phone browser; it does not connect to a hospital record.'],
 ['Pan, zoom and fit','Pan by dragging. Use + and − or the mouse wheel to zoom; Fit restores the overview. On a phone use the on-screen zoom controls.'],
 ['Outline','Tap or click boundary points. Finish with at least three points; label the contour and review it in Findings. Cancel discards the unfinished outline.'],
 ['Brush and eraser','Paint a candidate mask by dragging. Adjust brush radius in the AI analysis panel; erase removes pixels from the same mask. Use Layers to change opacity or visibility. This is manual segmentation, not a trained prediction.'],
 ['Bounding box','Drag from one corner to the opposite corner to mark a region. Set the region label in AI analysis. A box localizes a feature but does not define its exact tissue boundary.'],
 ['Select by color','Tap a region to grow a mask of similar pixels. Adjust color tolerance and refine with brush or eraser. Color similarity does not prove anatomical identity.'],
 ['Measure and calibrate','Mark two points on a verified ruler first. Choose Calibrate, select that segment and enter the real distance in millimeters. Subsequent distances use the scale. Without calibration, results remain pixels. Perspective and ruler placement matter.'],
 ['Image quality','A local screen checks focus proxies, clipping, resolution and lighting. Inspect possible glare and confirm framing, scale and orientation yourself. Choose accept, recapture or exclude with an explanation where needed. No flag does not prove suitability.'],
 ['Image adjustments','Brightness, contrast and color change only the preview. Hold Compare original or reset to restore it. Adjusted AI input is optional and explicit; it cannot recover missing detail.'],
 ['AI analysis and findings','Analyze image sends a permitted resized image to the selected research model. Candidate boxes and descriptions require human review. Accept, edit or reject individual findings; use redraw to correct a boundary. No diagnostic confidence is calibrated.'],
 ['Insight Assistant','Ask a concise question. Include image only for a visual question. References are research material, not approved institutional SOPs. Helpful, Not helpful and Report record session feedback for export; they do not retrain the model.'],
 ['Dataset quality','Import a JSON array of records with anonymous case_id, image path, source_url, license, width, height, sha256 and split (train/validation/test). Audit checks provided metadata, not actual files. Download the report and correct issues in the source manifest.'],
 ['Reference annotations','Obtain independently reviewed masks with identical image dimensions. Compare an accepted outline with a reference mask using Dice and IoU; export candidate annotations and provenance. This prototype does not fit models or certify expert labels.'],
 ['Review and export','Inspect pending findings and quality decisions. Export JSON records and candidate masks where appropriate. Work and feedback are session-based; export before changing images or closing the browser.'],
 ['Shortcuts and troubleshooting','Enter finishes an outline; Escape closes panels or cancels drawing; F fits; Ctrl/Command+Z undoes; Ctrl/Command+Shift+Z redoes. If camera permission or the model fails, import a permitted photo or continue manually. No patient data.']
 ];
 openDialog('Help center','<p class="help-lede">Field guide · choose a topic or search for a tool.</p><label for="helpSearch">Find a feature</label><input id="helpSearch" type="search" placeholder="Try calibration, mask, QR or feedback"><div id="helpArticles">'+topics.map(([title,body])=>'<details class="help-article"><summary>'+escapeHtml(title)+'</summary><p>'+escapeHtml(body)+'</p></details>').join('')+'</div>',()=>{$('helpSearch').oninput=()=>{const q=$('helpSearch').value.toLowerCase().trim();for(const d of $('helpArticles').children){d.hidden=!!q&&!d.textContent.toLowerCase().includes(q);if(q&&!d.hidden)d.open=true;}};});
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
 $('helpBtn').onclick=helpDialog;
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
 $('qcBtn').onclick=qc;$('aiBtn').onclick=analyze;
 $('cancelAiBtn').onclick=()=>state.request?.abort('cancel');
 $('undoBtn').onclick=undo;$('redoBtn').onclick=redo;$('fitBtn').onclick=fit;$('calibrateBtn').onclick=calibrationDialog;
 $('findingsTab').onclick=()=>setPanel('results');$('assistantTab').onclick=()=>setPanel('chat');$('cancelChat').onclick=()=>state.chatRequest?.abort('cancel');
 $('layersBtn').onclick=()=>{state.layerOptions=state.layerOptions||{regions:true,contours:true,measurements:true,mask:true,opacity:28};const opts=state.layerOptions;openDialog('Image layers','<p>Show only the overlays you need. The original photograph is unchanged.</p>'+[['regions','Candidate boxes'],['contours','Manual outlines'],['measurements','Measurements'],['mask','Painted mask']].map(([k,n])=>'<label class="checkline"><input type="checkbox" data-layer="'+k+'" '+(opts[k]!==false?'checked':'')+'>'+n+'</label>').join('')+'<div class="field"><label for="maskOpacity">Mask opacity</label><input id="maskOpacity" type="range" min="0" max="80" value="'+opts.opacity+'"></div>',()=>{for(const el of document.querySelectorAll('[data-layer]'))el.onchange=()=>{opts[el.dataset.layer]=el.checked;draw();window.MopecInsightBridge?.refreshOverlay?.();};$('maskOpacity').oninput=()=>{opts.opacity=Number($('maskOpacity').value);window.MopecInsightBridge?.refreshOverlay?.();};});};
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
 wire();resize();catalog();setTool('move');
 $('chatModel').textContent='Research AI · sources require verification';
 $('includeImage').checked=false;
 const menu=$('moreMenu');const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.dataset.menu='calibration';b.textContent='Calibrate image scale';
 const mb=document.createElement('button');mb.type='button';mb.setAttribute('role','menuitem');mb.textContent='Research AI model';mb.dataset.menu='model';menu.insertBefore(mb,menu.querySelector('[data-menu="training"]'));mb.onclick=()=>{hideMenu();modelDialog();};
 menu.insertBefore(b,menu.querySelector('[data-menu="export"]'));
 b.onclick=()=>{hideMenu();calibrationDialog();};
}
window.MopecInsightBridge={state,setTool,draw,resize,fit,geom,point,encodeImage,renderResults,buildRecord,downloadJson,loadImage,resetCase,openResults,reviewDialog,trainingDialog,helpDialog,openDialog,closeDialog,toast,setStatus,qc,finishOutline,undo,redo,rememberEdit,send,askClippy,setPanel};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();