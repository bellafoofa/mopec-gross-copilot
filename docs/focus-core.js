/* Mopec Gross Copilot Focus: public/synthetic research only.
   No clinical claims, no implicit ground truth, no automatic AI actions. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const state={
  catalog:[],entry:null,image:null,imageUrl:null,naturalWidth:0,naturalHeight:0,
  zoom:1,panX:0,panY:0,tool:'move',drawing:[],measuring:[],measurements:[],
  manual:[],regions:[],selected:null,qc:null,analysis:null,analysisKey:null,
  working:false,request:null,chatBusy:false,chatHistory:[],chatFeedback:[],
  refImage:null,refFile:null,maskMetrics:null,mmPerPixel:null,scaleVerified:false,
  localConsent:false,reviewStatus:'Pending',reviewNotes:'',researchId:'TEST-'+Date.now(),
  activePanel:null,showMenu:false,imageHash:null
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
 $('panelTitle').textContent=kind==='chat'?'Clippy':'Image review';
 $('panelKicker').textContent=kind==='chat'?'RESEARCH ASSISTANT':'RESULTS';
 $('clippyBtn').setAttribute('aria-expanded',kind==='chat'?'true':'false');
 $('resultsBtn').setAttribute('aria-expanded',kind==='results'?'true':'false');
 if(kind==='chat'){$('chatInput').focus();scrollChat();}
 resize();
}
function openResults(){setPanel('results');renderResults();}
function resetCase(){
 if(state.request)state.request.abort();
 if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
 Object.assign(state,{image:null,imageUrl:null,naturalWidth:0,naturalHeight:0,zoom:1,panX:0,panY:0,
 drawing:[],measuring:[],measurements:[],manual:[],regions:[],selected:null,qc:null,
 analysis:null,analysisKey:null,working:false,request:null,chatHistory:[],chatFeedback:[],
 refImage:null,refFile:null,maskMetrics:null,mmPerPixel:null,scaleVerified:false,
 reviewStatus:'Pending',reviewNotes:'',researchId:'TEST-'+Date.now()});
 $('aiBtn').disabled=false;$('aiBtn').textContent='Analyze image';$('cancelAiBtn').hidden=true;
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
   state.entry=meta;state.image=img;state.imageUrl=src;state.naturalWidth=img.naturalWidth;state.naturalHeight=img.naturalHeight;
   state.localConsent=meta.kind==='catalog';
   $('caseName').textContent=meta.name;
   $('caseSource').textContent=(meta.organ||'Organ not established')+' · '+(meta.origin||'Local image')+' · '+(meta.license||'Rights unverified');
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
function hasUnsaved(){return state.manual.length>0||state.regions.some(r=>r.status!=='Pending')||state.chatHistory.length>0||state.measurements.length>0;}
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
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#1f2a35';ctx.fillRect(0,0,w,h);
 if(!state.image)return;
 geometry=geom();
 ctx.drawImage(state.image,geometry.x,geometry.y,geometry.width,geometry.height);
 const display=(x,y)=>({x:geometry.x+x*geometry.scale,y:geometry.y+y*geometry.scale});
 for(const r of state.regions){
  if(r.status==='Rejected')continue;
  const x=geometry.x+r.box[0]/1000*geometry.width,y=geometry.y+r.box[1]/1000*geometry.height;
  const width=r.box[2]/1000*geometry.width,height=r.box[3]/1000*geometry.height;
  ctx.save();ctx.strokeStyle=r.status==='Accepted'?'#83e5c8':'#f0cd78';ctx.lineWidth=state.selected===r.id?3:2;
  ctx.setLineDash(r.status==='Accepted'?[]:[7,5]);ctx.strokeRect(x,y,width,height);ctx.setLineDash([]);
  ctx.fillStyle='#1d2e37e0';ctx.fillRect(x,Math.max(y-22,4),Math.max(70,Math.min(210,(r.label||'Region').length*7+15)),20);
  ctx.fillStyle='#fff';ctx.font='12px "Segoe UI",sans-serif';ctx.fillText((r.label||'Region').slice(0,27),x+6,Math.max(y-8,18));ctx.restore();
 }
 const polygon=(points,color,dashed)=>{
  if(!points.length)return;ctx.save();ctx.lineWidth=2.5;ctx.strokeStyle=color;ctx.fillStyle=color+'24';ctx.setLineDash(dashed?[6,5]:[]);
  ctx.beginPath();points.forEach((p,i)=>{const q=display(p.x,p.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});
  if(!dashed&&points.length>=3){ctx.closePath();ctx.fill();}ctx.stroke();ctx.restore();
 };
 state.manual.forEach(r=>{if(r.status!=='Rejected')polygon(r.points,r.status==='Accepted'?'#85e2c3':'#73c6e7',false);});
 polygon(state.drawing,'#f8d19b',true);
 for(const m of state.measurements){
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
 const name=prompt('Label this visible region (no diagnosis required):','Visible region');
 if(name===null)return;
 state.manual.push({id:'M'+Date.now(),label:name.trim().slice(0,70)||'Visible region',points:state.drawing.map(p=>({x:p.x,y:p.y})),status:'Pending',created_at:new Date().toISOString()});
 state.drawing=[];setTool('move');setStatus('Manual outline added · review before training');renderResults();openResults();
}
function undo(){
 if(state.drawing.length)state.drawing.pop();
 else if(state.measuring.length)state.measuring.pop();
 else if(state.measurements.length)state.measurements.pop();
 else if(state.manual.length)state.manual.pop();
 else{toast('Nothing to undo.');return;}
 setTool(state.tool);renderResults();
}
canvas.addEventListener('pointerdown',e=>{
 if(!state.image)return;
 const p=point(e);
 if(state.tool==='move'){drag={x:e.clientX,y:e.clientY,px:state.panX,py:state.panY};canvas.setPointerCapture(e.pointerId);return;}
 if(!p.within)return;
 if(state.tool==='polygon'){state.drawing.push(p);setTool('polygon');}
 if(state.tool==='measure'){
  state.measuring.push(p);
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
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}
 if(e.key.toLowerCase()==='f'&&state.image)fit();
});
function encodeImage(maxDim=700){
 if(!state.image)return null;
 const scale=Math.min(1,maxDim/Math.max(state.naturalWidth,state.naturalHeight));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(state.naturalWidth*scale));c.height=Math.max(1,Math.round(state.naturalHeight*scale));
 const x=c.getContext('2d');x.drawImage(state.image,0,0,c.width,c.height);
 return c.toDataURL('image/jpeg',.73);
}
function analyze(){
 permissionThen(async()=>{
 if(state.working)return;
 if(state.analysis&&state.analysisKey===state.entry.id){openResults();toast('Showing the existing result for this image.');return;}
 state.working=true;$('aiBtn').disabled=true;$('aiBtn').textContent='Analyzing…';$('cancelAiBtn').hidden=false;
 setStatus('Research AI is analyzing the image…');
 const ctrl=new AbortController();state.request=ctrl;
 const timeout=setTimeout(()=>ctrl.abort('timeout'),55000);
 try{
  const image=encodeImage(740);
  if(!image)throw Error('Could not prepare image');
  const res=await fetch('/api/v22/vision',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({image,source:'Gross specimen photograph; organ hint: '+(state.entry.organ||'unknown')}),
    signal:ctrl.signal});
  const result=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(result.error||'Model unavailable; use manual outline');
  state.analysis=result;state.analysisKey=state.entry.id;
  state.regions=(result.candidates||[]).filter(x=>Array.isArray(x.box)&&x.box.length===4&&x.box.every(Number.isFinite))
  .map((x,i)=>({id:'AI-'+i,label:String(x.label||'Candidate region'),rationale:String(x.rationale||''),
    box:x.box.map(Number),status:'Pending',source:'AI',model:result.model||'Unknown'}));
  setStatus('AI returned '+state.regions.length+' proposed regions · not clinically validated');
  renderResults();openResults();draw();
 }catch(e){if(ctrl.signal.aborted){setStatus('AI analysis cancelled or timed out · image and annotations remain available');toast('AI unavailable. Continue with local QC or manual outline.');}
  else{setStatus('AI unavailable · manual tools remain available');toast(e.message);}}
 finally{clearTimeout(timeout);state.working=false;state.request=null;$('aiBtn').disabled=false;$('aiBtn').innerHTML='<span class="ai-dot"></span> Analyze image';$('cancelAiBtn').hidden=true;}
 });
}
function qc(){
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
 renderResults();openResults();
}
function reviewRegion(id,decision){
 const item=state.regions.find(r=>r.id===id)||state.manual.find(r=>r.id===id);
 if(!item)return;
 if(decision==='Edited'){const label=prompt('Correct the region label:',item.label);if(label===null)return;item.label=label.trim().slice(0,70)||item.label;}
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
  x.innerHTML='<h3>AI observations <span class="muted">· preliminary</span></h3>'+
   (state.analysis.morphology?'<p>'+escapeHtml(state.analysis.morphology)+'</p>':'')+
   '<p class="muted">Model: '+escapeHtml(state.analysis.model||'Not identified')+' · Calibrated confidence unavailable</p>'+
   ((state.analysis.quality_flags||[]).length?'<p>Model QC notes: '+state.analysis.quality_flags.map(escapeHtml).join('; ')+'</p>':'')+
   '<p class="muted">Source labels are not independent ground truth. No diagnosis is established here.</p>';
 }
 const list=$('regionsList'),items=[...state.regions,...state.manual];
 if(!items.length){list.innerHTML='<p class="muted">'+(state.analysis?'No structured regions proposed. Use Outline to mark a visible structure.':'No regions yet. Draw an outline or request preliminary AI suggestions.')+'</p>';return;}
 list.innerHTML='';
 for(const item of items){
  const el=document.createElement('article');el.className='region'+(item.status==='Accepted'?' reviewed':'');
  el.innerHTML='<div class="region-top"><span class="region-title">'+escapeHtml(item.label)+'</span><span class="region-status">'+escapeHtml(item.status)+'</span></div>'+
    '<p>'+(item.source==='AI'?'AI proposal · '+escapeHtml(item.rationale||'Review the image'):'Manual outline · not independently reviewed')+'</p>'+
    '<div class="region-actions"><button data-action="locate">Locate</button><button data-action="accept">Accept</button><button data-action="edit">Edit</button><button data-action="reject">Reject</button></div>';
  el.querySelector('[data-action=locate]').onclick=()=>{state.selected=item.id;draw();setPanel(null);};
  el.querySelector('[data-action=accept]').onclick=()=>reviewRegion(item.id,'Accepted');
  el.querySelector('[data-action=edit]').onclick=()=>reviewRegion(item.id,'Edited');
  el.querySelector('[data-action=reject]').onclick=()=>reviewRegion(item.id,'Rejected');
  list.append(el);
 }
}
function scrollChat(){const b=$('chatMessages');requestAnimationFrame(()=>b.scrollTop=b.scrollHeight);}
function addMessage(role,text,sources=[],metadata=null){
 const node=document.createElement('div');node.className='message '+role;
 if(role==='user'){node.textContent=text;}
 else{
  const label=document.createElement('div');label.className='message-label';label.textContent='Clippy · research';node.append(label);
  const p=document.createElement('div');p.style.whiteSpace='pre-wrap';p.textContent=text;node.append(p);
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
   const a=document.createElement('div');a.className='region-actions';a.style.marginTop='10px';
   for(const [type,labelText] of [['useful','Useful'],['needs_review','Needs correction']]){
    const btn=document.createElement('button');btn.textContent=labelText;
    btn.onclick=()=>{state.chatFeedback.push({record_id:metadata.recordId,rating:type,at:new Date().toISOString(),
      reviewer_role:'Unverified research participant'});btn.textContent='Recorded ✓';btn.disabled=true;
      toast('Feedback saved in research export. It does not retrain the model automatically.');};
    a.append(btn);
   }
   node.append(a);
  }
 }
 $('chatMessages').append(node);scrollChat();
}
async function askClippy(event){
 if(event)event.preventDefault();
 if(state.chatBusy)return;
 const question=$('chatInput').value.trim();
 if(question.length<3){toast('Enter a specific question for Clippy.');return;}
 const attach=$('includeImage').checked;
 if(attach&&!state.image){toast('Open an image or turn off Include image.');return;}
 const submit=()=>send(question,attach);
 if(attach)permissionThen(submit);else submit();
}
async function send(question,attach){
 state.chatBusy=true;$('sendBtn').disabled=true;$('chatInput').value='';
 addMessage('user',question);
 const waiting=document.createElement('div');waiting.className='message assistant';waiting.textContent='Clippy is reviewing the request…';$('chatMessages').append(waiting);scrollChat();
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),58000);
 try{
  const payload={question,source:state.entry?'Gross research photograph · organ hint '+state.entry.organ:'No image attached',
    image:attach?encodeImage(560):'',conversation:state.chatHistory.slice(-4).map(x=>({role:x.role,content:x.content})),
    preliminary_analysis:state.analysis?{organ:state.analysis.organ_hypothesis,morphology:state.analysis.morphology}:null};
  const response=await fetch('/api/v22/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctrl.signal});
  const data=await response.json().catch(()=>({}));
  waiting.remove();
  if(!response.ok)throw Error(data.error||'Assistant request failed. Please try again.');
  const answer=String(data.answer||'No answer was returned.').slice(0,5000);
  const id='CHAT-'+Date.now();
  state.chatHistory.push({role:'user',content:question},{role:'assistant',content:answer,model:data.model||null,source_count:data.sources?.length||0,id});
  state.chatHistory=state.chatHistory.slice(-16);
  addMessage('assistant',answer,data.sources||[],{recordId:id});
  $('chatModel').textContent=(data.model||'Research AI').replace(/^@cf\//,'');
 }catch(e){waiting.remove();addMessage('assistant','I could not provide a verified response. '+(ctrl.signal.aborted?'The service timed out.':'The AI service is unavailable.')+' Refer to approved local guidance before any clinical action.');toast(String(e.message||e));}
 finally{clearTimeout(timer);state.chatBusy=false;$('sendBtn').disabled=false;$('chatInput').focus();}
}
