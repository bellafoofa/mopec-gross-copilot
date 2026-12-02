/* Mopec Studio manual contour / brush / region-grow module.
  Interactive tools are distinct from AI proposals and expert ground truth. */
(()=>{'use strict';
const M=window.MopecStudio;if(!M)return;
const S=M.state,$=id=>document.getElementById(id);
const canvas=$('imageCanvas'),stage=$('imageStage');
const overlay=document.createElement('canvas');
overlay.id='maskOverlay';overlay.setAttribute('aria-hidden','true');
Object.assign(overlay.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'1'});
stage.insertBefore(overlay,$('imageContext'));
let brushStrokes=[],activeStroke=null,seg=null,segReviewed=false,brushReviewed=false,resizeWatcher=null,seedArmed=false;
const size=()=>Number($('brushSize')?.value||22);
const label=()=>String($('regionLabel')?.value?.trim()||'Visible feature').slice(0,70);
function clearOnCase(){brushStrokes=[];activeStroke=null;seg=null;segReviewed=false;brushReviewed=false;seedArmed=false;renderOverlay();}
function viewPos(p,g){return{x:g.x+p.x*g.scale,y:g.y+p.y*g.scale};}
function renderOverlay(){
 const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
 if(!w||!h)return;
 const dpr=Math.min(window.devicePixelRatio||1,2);
 overlay.width=Math.round(w*dpr);overlay.height=Math.round(h*dpr);
 const c=overlay.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
 if(!S.image)return;
 const g=M.geom();
 if(seg?.canvas){
   c.save();c.globalAlpha=segReviewed?.49:.30;c.drawImage(seg.canvas,g.x,g.y,g.width,g.height);c.restore();
 }
 // Compose paint on a transparent layer so Erase never destroys the specimen photograph.
 const layer=document.createElement('canvas');layer.width=overlay.width;layer.height=overlay.height;
 const l=layer.getContext('2d');l.setTransform(dpr,0,0,dpr,0,0);
 for(const stroke of brushStrokes){
   l.save();l.globalCompositeOperation=stroke.mode==='erase'?'destination-out':'source-over';
   l.lineCap='round';l.lineJoin='round';l.lineWidth=stroke.size*g.scale;l.strokeStyle='#3bd4c0';l.fillStyle='#3bd4c0';
   const points=stroke.points;if(!points.length){l.restore();continue;}
   l.beginPath();points.forEach((p,i)=>{const a=viewPos(p,g);i?l.lineTo(a.x,a.y):l.moveTo(a.x,a.y);});
   if(points.length===1){const a=viewPos(points[0],g);l.arc(a.x,a.y,stroke.size*g.scale/2,0,2*Math.PI);l.fill();}
   else l.stroke();
   l.restore();
 }
 c.save();c.globalAlpha=brushReviewed?.62:.44;c.drawImage(layer,0,0,w,h);c.restore();
}
function startBrush(e){
 if(!['brush','erase'].includes(S.tool)||!S.image)return;
 e.preventDefault();e.stopImmediatePropagation();
 const p=M.point(e);if(!p.within)return;
 activeStroke={mode:S.tool,size:size(),label:label(),points:[{x:p.x,y:p.y}],at:new Date().toISOString()};
 brushStrokes.push(activeStroke);brushReviewed=false;
 canvas.setPointerCapture(e.pointerId);renderOverlay();
}
function moveBrush(e){
 if(!activeStroke)return;
 e.preventDefault();e.stopImmediatePropagation();
 const p=M.point(e);if(!p.within)return;
 const last=activeStroke.points.at(-1);
 if(Math.hypot(p.x-last.x,p.y-last.y)<Math.max(1,activeStroke.size*.15))return;
 activeStroke.points.push({x:p.x,y:p.y});renderOverlay();
}
function endBrush(e){
 if(!activeStroke)return;
 e.preventDefault();e.stopImmediatePropagation();activeStroke=null;updateCount();
}
function triggerSeed(e){
 if(!seedArmed)return;
 e.preventDefault();e.stopImmediatePropagation();
 const p=M.point(e);seedArmed=false;
 if(!p.within)return;
 segmentFromSeed(p,Number($('segmentTolerance')?.value||38));
}
function segmentFromSeed(p,tolerance){
 if(!S.image){M.toast('Open an image before segmenting.');return;}
 // RGB region-growing is a transparent local algorithm, NOT SAM inference or expert ground truth.
 const scale=Math.min(1,760/Math.max(S.naturalWidth,S.naturalHeight));
 const w=Math.max(1,Math.round(S.naturalWidth*scale)),h=Math.max(1,Math.round(S.naturalHeight*scale));
 const src=document.createElement('canvas');src.width=w;src.height=h;
 const c=src.getContext('2d',{willReadFrequently:true});c.drawImage(S.image,0,0,w,h);
 const rgba=c.getImageData(0,0,w,h).data;
 const sx=Math.min(w-1,Math.max(0,Math.round(p.x*scale))),sy=Math.min(h-1,Math.max(0,Math.round(p.y*scale)));
 const average=[0,0,0];let seeds=0;
 for(let yy=-2;yy<=2;yy++)for(let xx=-2;xx<=2;xx++){
  const x=sx+xx,y=sy+yy;if(x<0||y<0||x>=w||y>=h)continue;
  const off=(y*w+x)*4;average[0]+=rgba[off];average[1]+=rgba[off+1];average[2]+=rgba[off+2];seeds++;
 }
 average.forEach((_,i)=>average[i]/=seeds);
 const visited=new Uint8Array(w*h),mask=new Uint8Array(w*h),queue=new Int32Array(w*h);
 let head=0,tail=0,count=0,exceeded=false;
 queue[tail++]=sy*w+sx;
 while(head<tail){
  const at=queue[head++];if(visited[at])continue;visited[at]=1;
  const x=at%w,y=(at/w)|0,off=at*4;
  const dr=rgba[off]-average[0],dg=rgba[off+1]-average[1],db=rgba[off+2]-average[2];
  const error=Math.sqrt(.9*dr*dr+1.1*dg*dg+db*db);
  if(error>tolerance*1.7)continue;
  mask[at]=1;count++;
  if(count>w*h*.55){exceeded=true;break;}
  if(x>0&&!visited[at-1])queue[tail++]=at-1;
  if(x<w-1&&!visited[at+1])queue[tail++]=at+1;
  if(y>0&&!visited[at-w])queue[tail++]=at-w;
  if(y<h-1&&!visited[at+w])queue[tail++]=at+w;
  // Four-connected neighbors, visited when popped; duplicates can grow beyond capacity.
  if(tail>queue.length-5)break;
 }
 if(exceeded||count<10){M.toast('Seed selection is too broad or too small. Try a different seed or tolerance.');return;}
 const layer=document.createElement('canvas');layer.width=w;layer.height=h;
 const l=layer.getContext('2d');const pix=l.createImageData(w,h);
 for(let i=0;i<mask.length;i++)if(mask[i]){
  pix.data[i*4]=66;pix.data[i*4+1]=214;pix.data[i*4+2]=183;pix.data[i*4+3]=220;
 }
 l.putImageData(pix,0,0);
 seg={canvas:layer,mask,w,h,scale,tolerance,seed:{x:sx,y:sy},
   provenance:'local_color_similarity_region_growing',class_name:label(),pixelCount:count};
 segReviewed=false;renderOverlay();updateCount();M.toast('Region-growing proposal displayed. Review boundaries before accepting.');
}
function markBrushReviewed(){if(!brushStrokes.some(s=>s.mode==='brush')){M.toast('Draw a brush region first.');return;}brushReviewed=true;updateCount();M.toast('Brush mask operator-accepted. Independent expert validation still required.');}
function markSegReviewed(){if(!seg){M.toast('Run region growing first.');return;}segReviewed=true;updateCount();M.toast('Segmentation operator-accepted; this is not independent ground truth.');}
function saveMask(){
 if(!S.image){M.toast('Open an image first.');return;}
 if(!brushReviewed&&!segReviewed&&!S.manual.some(x=>['Accepted','Edited'].includes(x.status))){
  M.toast('Accept at least one manual annotation before exporting a candidate mask.');return;
 }
 const w=S.naturalWidth,h=S.naturalHeight;
 if(w*h>16_000_000||w>8192||h>8192){M.toast('Full resolution exceeds browser export limit. Use the offline tiling workflow.');return;}
 const mask=document.createElement('canvas');mask.width=w;mask.height=h;
 const c=mask.getContext('2d');c.fillStyle='black';c.fillRect(0,0,w,h);
 c.fillStyle='white';
 for(const poly of S.manual.filter(x=>['Accepted','Edited'].includes(x.status))){
   if(poly.points.length<3)continue;
   c.beginPath();poly.points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fill();
 }
 if(segReviewed&&seg){
   // Map mask nearest-neighbor to full image size. This preserves visible class
   // regions as a research raster; edge accuracy is limited by working resolution.
   const tile=document.createElement('canvas');tile.width=seg.w;tile.height=seg.h;
   const tc=tile.getContext('2d');const img=tc.createImageData(seg.w,seg.h);
   for(let i=0;i<seg.mask.length;i++){
     const v=seg.mask[i]?255:0;
     img.data[i*4]=v;img.data[i*4+1]=v;img.data[i*4+2]=v;img.data[i*4+3]=255;
   }
   tc.putImageData(img,0,0);
   // Clear black unselected pixels via compositing, then overlay foreground only.
   const transparent=document.createElement('canvas');transparent.width=seg.w;transparent.height=seg.h;
   const q=transparent.getContext('2d');const pixels=q.createImageData(seg.w,seg.h);
   for(let i=0;i<seg.mask.length;i++)if(seg.mask[i]){const k=i*4;pixels.data[k]=255;pixels.data[k+1]=255;pixels.data[k+2]=255;pixels.data[k+3]=255;}
   q.putImageData(pixels,0,0);c.imageSmoothingEnabled=false;c.drawImage(transparent,0,0,w,h);
 }
 if(brushReviewed&&brushStrokes.length){
   const layer=document.createElement('canvas');layer.width=w;layer.height=h;
   const z=layer.getContext('2d');
   for(const stroke of brushStrokes){
     z.save();z.globalCompositeOperation=stroke.mode==='erase'?'destination-out':'source-over';
     z.lineWidth=stroke.size;z.lineCap='round';z.lineJoin='round';z.strokeStyle='white';z.fillStyle='white';
     z.beginPath();
     stroke.points.forEach((p,i)=>i?z.lineTo(p.x,p.y):z.moveTo(p.x,p.y));
     if(stroke.points.length===1){const p=stroke.points[0];z.arc(p.x,p.y,stroke.size/2,0,2*Math.PI);z.fill();}
     else z.stroke();z.restore();
   }
   c.drawImage(layer,0,0);
 }
 mask.toBlob(blob=>{
  if(!blob)return M.toast('PNG export failed; retain JSON review file.');
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='mopec-'+String(S.entry?.id||'local').replace(/[^a-z0-9._-]/gi,'_')+'-candidate-mask.png';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  M.toast('Candidate mask downloaded. Expert ground-truth review is still required.');
 },'image/png');
}
function getSummary(){return{brush_stroke_count:brushStrokes.length,brush_operator_accepted:brushReviewed,
 region_grow:seg?{pixels:seg.pixelCount,work_resolution:[seg.w,seg.h],method:seg.provenance,tolerance:seg.tolerance,operator_accepted:segReviewed}:null,
 training_ready:false};}
function renderAnnotations(){
 const manual=S.manual.length,ai=S.regions.length;
 return '<h3>Annotation tools</h3>'+
 '<p>Polygon for precise boundaries; Brush and Erase for pixel-mask editing. Labels and masks are <strong>operator suggestions</strong> until independently reviewed.</p>'+
 '<div class="detail-row"><span>AI detection boxes</span><strong>'+ai+'</strong></div>'+
 '<div class="detail-row"><span>Manual polygons</span><strong>'+manual+'</strong></div>'+
 '<div class="detail-row"><span>Brush strokes</span><strong>'+brushStrokes.length+'</strong></div>'+
 '<div class="detail-row"><span>Region growing</span><strong>'+(seg?'Proposed':'Not run')+'</strong></div>'+
 '<div class="detail-rule"></div><h3>Assisted segmentation</h3>'+
 '<p>Local color-similarity region growth. This is an editable baseline—not SAM, MedSAM or a clinically trained model.</p>'+
 '<div class="field"><label for="segmentTolerance">Color tolerance</label><input id="segmentTolerance" type="range" min="10" max="95" value="38"></div>'+
 '<div class="detail-action"><button id="seedGo" class="button subtle">Select seed on image</button><button id="acceptSeg" class="button subtle">Accept region</button></div>'+
 '<div class="detail-action"><button id="acceptBrush" class="button subtle">Accept brush mask</button><button id="clearAnnotationMarks" class="button subtle">Clear masks</button></div>'+
 '<div class="detail-rule"></div><h3>Training handoff</h3>'+
 '<p>Export a binary mask after operator review. The image/mask pair still needs expert verification before training.</p>'+
 '<button id="exportCandidateMask" class="button strong">Export candidate mask PNG</button>'+
 '<p class="hint">Ground truth requires a second independent PA/pathologist-reviewed reference for the defined task.</p>';
}
function wireAnnotations(){
 $('seedGo')?.addEventListener('click',()=>{seedArmed=true;M.setTool('move');M.toast('Tap a target location in the image to grow a similar-color region.');});
 $('acceptSeg')?.addEventListener('click',markSegReviewed);
 $('acceptBrush')?.addEventListener('click',markBrushReviewed);
 $('clearAnnotationMarks')?.addEventListener('click',()=>{if(confirm('Clear brush and region-grow masks?')){brushStrokes=[];seg=null;segReviewed=false;brushReviewed=false;renderOverlay();updateCount();}});
 $('exportCandidateMask')?.addEventListener('click',saveMask);
}
function updateCount(){window.dispatchEvent(new CustomEvent('mopecstudio:markings',{detail:getSummary()}));renderOverlay();}
function wire(){
 canvas.addEventListener('pointerdown',e=>{if(seedArmed)triggerSeed(e);else startBrush(e);},true);
 canvas.addEventListener('pointermove',moveBrush,true);
 canvas.addEventListener('pointerup',endBrush,true);
 canvas.addEventListener('pointercancel',endBrush,true);
 const s=$('brushSize');s.addEventListener('input',()=>{$('brushSizeValue').textContent=s.value+' px';});
 $('undoBtn').addEventListener('click',e=>{if(['brush','erase'].includes(S.tool)&&brushStrokes.length){e.stopImmediatePropagation();brushStrokes.pop();brushReviewed=false;updateCount();}},true);
 window.addEventListener('mopecstudio:case',clearOnCase);
 resizeWatcher=new ResizeObserver(()=>renderOverlay());resizeWatcher.observe(stage);
 window.addEventListener('resize',renderOverlay);
 canvas.addEventListener('wheel',()=>requestAnimationFrame(renderOverlay));
 for(const id of ['zoomIn','zoomOut','fitBtn'])$(id)?.addEventListener('click',()=>requestAnimationFrame(renderOverlay));
 canvas.addEventListener('pointermove',()=>{if(S.tool==='move')requestAnimationFrame(renderOverlay);});
}
window.MopecStudioAnnotations={renderAnnotations,wireAnnotations,getSummary,saveMask,renderOverlay,markBrushReviewed,markSegReviewed};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wire,{once:true});else wire();
})();