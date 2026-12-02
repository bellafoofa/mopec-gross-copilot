/* Mopec Studio imaging QC, preprocessing and image analysis workbenches. */
(()=>{'use strict';
const M=window.MopecStudio,S=M.state,$=id=>document.getElementById(id);
let quality=null,qualityDecision='Needs review',original=null,transform={brightness:100,contrast:100,saturation:100,rotate:0,cropLeft:0,cropTop:0,cropRight:0,cropBottom:0},processedHistory=[];
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[x]));
const qcOverlay=document.createElement('canvas');
qcOverlay.id='qcOverlay';
Object.assign(qcOverlay.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'2'});
$('imageStage').insertBefore(qcOverlay,$('imageContext'));
let qualityVisible=false;
function drawLargeQC(){
 const rect=$('imageCanvas').getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
 if(!rect.width||!rect.height)return;
 qcOverlay.width=Math.round(rect.width*dpr);qcOverlay.height=Math.round(rect.height*dpr);
 const c=qcOverlay.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,rect.width,rect.height);
 if(!qualityVisible||!quality||!S.image)return;
 const geo=M.geom();
 for(const tile of quality.tiles){
  if(tile.bright<=.15&&tile.dark<=.50)continue;
  const x=geo.x+tile.tx*geo.width/6,y=geo.y+tile.ty*geo.height/6;
  const bw=geo.width/6,bh=geo.height/6;
  c.strokeStyle=tile.bright>.15?'#ffca72':'#84cef7';
  c.fillStyle=tile.bright>.15?'rgba(235,168,78,.10)':'rgba(98,166,220,.10)';
  c.fillRect(x,y,bw,bh);c.lineWidth=2;c.strokeRect(x,y,bw,bh);
 }
}
function showQualityOverlay(show){qualityVisible=Boolean(show);drawLargeQC();}

function resetForImage(){
 quality=null;qualityDecision='Needs review';S.qualityScreen=null;S.imageDisposition='Needs review';qualityVisible=false;drawLargeQC();
 if(!S.entry?.derived){original=S.image?{image:S.image,meta:S.entry}:null;processedHistory=[];}
 transform={brightness:100,contrast:100,saturation:100,rotate:0,cropLeft:0,cropTop:0,cropRight:0,cropBottom:0};
}
function localQuality(){
 if(!S.image)return null;
 const factor=Math.min(1,640/Math.max(S.naturalWidth,S.naturalHeight));
 const w=Math.max(20,Math.round(S.naturalWidth*factor)),h=Math.max(20,Math.round(S.naturalHeight*factor));
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(S.image,0,0,w,h);
 const pixels=g.getImageData(0,0,w,h).data;
 const gray=new Uint8Array(w*h);let total=0,bright=0,dark=0,veryBright=0,mid=0;
 for(let i=0;i<gray.length;i++){const k=i*4,v=Math.round(.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2]);
  gray[i]=v;total+=v;if(v>=246)bright++;if(v<=20)dark++;if(v>251)veryBright++;if(v>50&&v<210)mid++;
 }
 const N=gray.length,tiles=[],cols=6,rows=6;
 let lapSum=0,lapSquares=0,lapN=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,v=4*gray[i]-gray[i-w]-gray[i+w]-gray[i-1]-gray[i+1];
  lapSum+=v;lapSquares+=v*v;lapN++;
 }
 const edgeVariance=lapN?lapSquares/lapN-Math.pow(lapSum/lapN,2):0;
 for(let ty=0;ty<rows;ty++)for(let tx=0;tx<cols;tx++){
  const x0=Math.floor(w*tx/cols),x1=Math.floor(w*(tx+1)/cols),y0=Math.floor(h*ty/rows),y1=Math.floor(h*(ty+1)/rows);
  let n=0,b=0,d=0,gradient=0;
  for(let y=y0+1;y<y1-1;y++)for(let x=x0+1;x<x1-1;x++){
    const i=y*w+x,v=gray[i];n++;b+=v>=246;d+=v<=20;gradient+=Math.abs(v-gray[i-1])+Math.abs(v-gray[i-w]);
  }
  tiles.push({tx,ty,bright:n?b/n:0,dark:n?d/n:0,detail:n?gradient/n:0});
 }
 const flags=[];
 if(S.naturalWidth<800||S.naturalHeight<600)flags.push({id:'resolution',severity:'review',description:'Image resolution may be inadequate for small features.',advice:'Use the original full-resolution capture; avoid upsampling as proof of detail.'});
 if(bright/N>.055||tiles.some(t=>t.bright>.22))flags.push({id:'clipping',severity:'review',description:'Potential glare or overexposed regions were detected.',advice:'Reposition lights or camera, reduce specular reflections, or retake the photograph. A brightness filter cannot restore clipped detail.'});
 if(dark/N>.30||tiles.some(t=>t.dark>.65))flags.push({id:'dark',severity:'review',description:'Underexposed or heavily darkened regions may hide structures.',advice:'Check exposure and diffuse lighting. Confirm that dark areas are not naturally dark tissue/background before recapturing.'});
 if(edgeVariance<48)flags.push({id:'focus',severity:'review',description:'Low edge contrast suggests possible blur or limited detail.',advice:'Check actual focus at full resolution; retake if boundaries or texture are not discernible.'});
 const brightTile=tiles.filter(t=>t.bright>.19).length;
 const darkTile=tiles.filter(t=>t.dark>.63).length;
 quality={source:S.entry?.id||null,dimensions:[S.naturalWidth,S.naturalHeight],
  meanBrightness:+(total/N).toFixed(1),clippedBrightPct:+(bright/N*100).toFixed(2),darkPct:+(dark/N*100).toFixed(2),
  edgeVariance:+edgeVariance.toFixed(2),brightTile,darkTile,tiles,flags,
  decision:qualityDecision,measured_at:new Date().toISOString(),
  methods:'resized grayscale, clipped-pixel fraction, Laplacian variance, 6x6 tile screening',
  clinical_thresholds_validated:false,
  not_detected:['true physical sharpness','specimen identity','camera calibration','orientation','obstruction type','diagnosis']};
 S.qcStatus=quality;S.qualityScreen=quality;
 return quality;
}
function drawQualityMap(){
 const c=$('qcHeatmap');if(!c||!S.image||!quality)return;
 const w=360,h=Math.max(130,Math.round(360*S.naturalHeight/S.naturalWidth));
 c.width=w;c.height=h;const g=c.getContext('2d');
 g.drawImage(S.image,0,0,w,h);
 const grid=quality.tiles;
 for(const t of grid){
  if(t.bright<.15&&t.dark<.50)continue;
  const x=t.tx*w/6,y=t.ty*h/6;
  g.fillStyle=t.bright>=.15?'rgba(224,159,68,.19)':'rgba(78,151,211,.15)';
  g.fillRect(x,y,w/6,h/6);
  g.strokeStyle=t.bright>=.15?'#d59b48':'#6cafe1';g.lineWidth=1.5;g.strokeRect(x,y,w/6,h/6);
 }
}
function renderQuality(){
 const q=quality;
 return '<h3>Capture quality inspection</h3>'+
 '<p>Screen for lighting, bright clipping, dark regions, insufficient resolution and low spatial detail. Flags identify <em>possible</em> acquisition problems, not clinical pass/fail.</p>'+
 '<div class="detail-action"><button class="button strong" id="qualityRun">Inspect image</button><button class="button subtle" id="qualityReview">Review results</button></div>'+
 (q?'<div class="metric-grid">'+
 '<div class="metric"><strong>'+q.dimensions.join(' × ')+'</strong><span>Source pixels</span></div>'+
 '<div class="metric"><strong>'+q.edgeVariance.toFixed(1)+'</strong><span>Edge-detail heuristic</span></div>'+
 '<div class="metric"><strong>'+q.clippedBrightPct+'%</strong><span>Clipped highlights</span></div>'+
 '<div class="metric"><strong>'+q.darkPct+'%</strong><span>Dark pixels</span></div></div>'+
 '<h3>Possible defect locations</h3><canvas id="qcHeatmap" class="qc-heatmap"></canvas>'+'<label class="checkline"><input id="qualityOverlayToggle" type="checkbox" checked> Show flagged tiles on large image</label>'+
 '<p class="qc-key">Amber: high bright-pixel fraction · Blue: high dark-pixel fraction. Screening proxies only.</p>'+
 (q.flags.length?q.flags.map(f=>'<div class="detail-alert"><strong>'+esc(f.description)+'</strong><p>'+esc(f.advice)+'</p></div>').join(''):
 '<div class="detail-good">No threshold flags were raised. Verify sharpness, focus, image completeness, scale and orientation manually.</div>')+
 '<div class="detail-rule"></div><h3>Review decision</h3><label for="qualityDisposition">Image disposition</label>'+
 '<select id="qualityDisposition"><option>Needs review</option><option>Keep after human review</option><option>Flag for recapture</option><option>Quarantine from candidate training set</option></select>'+
 '<label for="qualityNote">Reviewer note</label><textarea id="qualityNote" placeholder="Explain the defect, missing view or retake action."></textarea>'+
 '<button id="qualitySave" class="button strong">Save review decision</button>'+
 '<p class="hint">A failed screen does not mean a specimen is absent. Do not auto-delete originals or silently enhance them.</p>'
 :'<div class="detail-alert">No QC inspection yet. Run Inspect image to compute local image-based screening observations.</div>')+
 '<div class="detail-rule"></div><button class="button subtle" id="toPreprocess">Open preprocessing</button>';
}
function wireQuality(){
 $('qualityOverlayToggle')?.addEventListener('change',e=>showQualityOverlay(e.target.checked));
 if(quality)$('qualityOverlayToggle')?.setAttribute('checked','');
 $('qualityRun')?.addEventListener('click',()=>{
  if(!S.image)return M.toast('Open an image first.');
  localQuality();M.setStatus('Image quality screen completed · '+quality.flags.length+' advisory flag(s)');
  qualityVisible=true;drawLargeQC();
  window.dispatchEvent(new Event('mopecstudio:quality-check'));
 });
 $('qualityReview')?.addEventListener('click',()=>{if(!quality)return M.toast('Run image inspection first.');M.openResults();});
 $('qualityDisposition')&&( $('qualityDisposition').value=qualityDecision );
 $('qualitySave')?.addEventListener('click',()=>{qualityDecision=$('qualityDisposition').value;
   if(quality){quality.decision=qualityDecision;quality.reviewerNote=$('qualityNote').value.trim().slice(0,700);}S.imageDisposition=qualityDecision;
   M.toast('Image disposition saved in session. No source image was deleted.');
 });
 $('toPreprocess')?.addEventListener('click',()=>window.MopecStudioNav?.show('preprocess'));
 drawQualityMap();drawLargeQC();
}
function prepValues(){
 return[['brightness',70,135,1],['contrast',70,135,1],['saturation',70,130,1]]
  .map(([key,min,max,step])=>'<label for="p-'+key+'">'+key[0].toUpperCase()+key.slice(1)+' <span id="pval-'+key+'">'+transform[key]+'%</span></label>'+
  '<input type="range" id="p-'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+transform[key]+'">').join('');
}
function renderPreprocess(){
 return '<h3>Non-destructive image corrections</h3><p>Preview illumination and color changes as a separate derived image. The original remains the reference for evidence and validation.</p>'+
 '<div class="field">'+prepValues()+'</div>'+
 '<div class="field"><label for="p-rotate">Rotate image</label><select id="p-rotate"><option value="0">Original orientation</option><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270° clockwise</option></select></div>'+
 '<div class="field"><label for="p-crop">Crop evenly from each edge (0–15%)</label><input id="p-crop" type="range" min="0" max="15" value="0"><span class="hint" id="p-crop-text">0%</span></div>'+
 '<canvas id="prepPreview" class="qc-heatmap"></canvas>'+
 '<div class="detail-action"><button id="p-apply" class="button strong">Apply to a copy</button><button id="p-reset" class="button subtle">Restore source</button></div>'+
 '<p class="hint">Edits do not recover lost resolution, focus, blown-out highlights or absent anatomy. Any AI output must be rerun and re-reviewed for the derived image.</p>'+
 (processedHistory.length?'<div class="detail-rule"></div><h3>Image derivations</h3>'+processedHistory.map(t=>'<p class="hint">'+esc(t.at)+' · '+esc(t.description)+'</p>').join(''):'');
}
function readPrep(){
 for(const key of ['brightness','contrast','saturation']){const el=$('p-'+key);if(el)transform[key]=Number(el.value);}
 transform.rotate=Number($('p-rotate')?.value||0);
 const crop=Number($('p-crop')?.value||0);
 transform.cropLeft=transform.cropTop=transform.cropRight=transform.cropBottom=crop;
}
function processImage(source,preview=false){
 if(!source)return null;
 const image=source.image||source;
 const baseW=image.naturalWidth,baseH=image.naturalHeight;
 const left=Math.round(baseW*transform.cropLeft/100),top=Math.round(baseH*transform.cropTop/100);
 const cropW=Math.max(2,baseW-left-Math.round(baseW*transform.cropRight/100));
 const cropH=Math.max(2,baseH-top-Math.round(baseH*transform.cropBottom/100));
 const scale=preview?Math.min(1,360/Math.max(cropW,cropH)):1;
 const rotated=transform.rotate===90||transform.rotate===270;
 const cw=Math.round((rotated?cropH:cropW)*scale),ch=Math.round((rotated?cropW:cropH)*scale);
 const c=document.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d');
 g.translate(cw/2,ch/2);g.rotate(transform.rotate*Math.PI/180);
 g.filter='brightness('+transform.brightness+'%) contrast('+transform.contrast+'%) saturate('+transform.saturation+'%)';
 g.drawImage(image,left,top,cropW,cropH,-cropW*scale/2,-cropH*scale/2,cropW*scale,cropH*scale);
 return c;
}
function updatePreview(){
 if(!S.image)return;
 const out=processImage(S.image,true),target=$('prepPreview');if(!target||!out)return;
 target.width=out.width;target.height=out.height;target.getContext('2d').drawImage(out,0,0);
}
function wirePreprocess(){
 for(const key of ['brightness','contrast','saturation'])$('p-'+key)?.addEventListener('input',()=>{readPrep();$('pval-'+key).textContent=transform[key]+'%';updatePreview();});
 $('p-rotate')?.addEventListener('change',()=>{readPrep();updatePreview();});
 $('p-crop')?.addEventListener('input',()=>{readPrep();$('p-crop-text').textContent=$('p-crop').value+'%';updatePreview();});
 $('p-apply')?.addEventListener('click',async()=>{
  if(!S.image)return M.toast('Open a specimen image first.');
  if(!original)original={image:S.image,meta:S.entry};
  if(S.naturalWidth*S.naturalHeight>18_000_000)return M.toast('Image too large for an in-browser transformation. Use approved offline preprocessing.');
  if(!confirm('Create a derived image copy? Current annotations, QC results and model results will reset; export anything you need first.'))return;
  const c=processImage(S.image,false);if(!c)return;
  const record={...transform,at:new Date().toISOString(),description:'Operator-adjusted exposure/color, crop and orientation; original preserved for this browser session'};
  const meta={...S.entry,id:String(S.entry?.id||'image')+'-derived-'+Date.now(),name:'Processed copy · '+(S.entry?.name||'Image'),derived:true,
    origin:'Derived locally from '+(S.entry?.origin||'research source'),kind:S.entry?.kind||'local'};
  try{await M.loadImage(c.toDataURL('image/png'),meta);S.preprocessing={...record,source_image_id:original?.meta?.id,original_preserved_in_session:true};
   quality=null;processedHistory.push(record);M.toast('Derived image opened. Re-run QC and AI review.');}
  catch(e){M.toast('Could not create image copy: '+e.message);}
 });
 $('p-reset')?.addEventListener('click',async()=>{
  if(!original)return M.toast('Original not available in this session.');
  if(!confirm('Restore the original photograph? Current edits and annotations on this copy will reset.'))return;
  await M.loadImage(original.image.src,original.meta);M.toast('Original image restored.');
 });
 updatePreview();
}
function renderAnalysis(){
 const x=S.analysis,regions=S.regions,detected=regions.filter(r=>r.status!=='Rejected'&&r.status!=='Superseded');
 const approved=S.manual.filter(r=>['Accepted','Edited'].includes(r.status));
 return '<h3>Computer vision</h3>'+
 '<p>Classification identifies what may be present; detection locates candidates; segmentation traces boundaries at pixel level. Each is a different task with different ground truth.</p>'+
 '<div class="detail-action"><button id="runVision" class="button strong">Analyze current image</button><button id="openRegionReview" class="button subtle">Review candidates</button></div>'+
 (x?'<div class="detail-rule"></div>'+
 '<h3>Classification · source vs model</h3>'+
 '<div class="detail-row"><span>Source organ label</span><strong>'+esc(S.entry?.organ||'Unknown')+'</strong></div>'+
 '<div class="detail-row"><span>Model hypothesis</span><strong>'+esc(x.organ_hypothesis||'Not provided')+'</strong></div>'+
 '<p class="hint">Neither source metadata nor this image-model response is independent diagnostic ground truth.</p>'+
 '<div class="detail-rule"></div><h3>Detection · proposed boxes</h3><div class="metric-grid">'+
 '<div class="metric"><strong>'+detected.length+'</strong><span>Visible candidates</span></div>'+
 '<div class="metric"><strong>'+(S.analysisLatencyMs?Math.round(S.analysisLatencyMs)/1000+'s':'—')+'</strong><span>Recorded model latency</span></div></div>'+
 detected.map((r,i)=>'<div class="detail-row"><span>'+esc(r.label)+'</span><strong>'+esc(r.status)+'</strong></div>').join('')+
 '<div class="detail-rule"></div><h3>Segmentation · actual pixel masks</h3>'+
 '<div class="detail-row"><span>Accepted manual polygons</span><strong>'+approved.length+'</strong></div>'+
 '<p class="hint">AI candidate boxes are not segmentation masks. Draw polygons, use Brush or test color region growth in Annotations.</p>'+
 '<div class="detail-rule"></div><h3>Visible morphology</h3><p>'+esc(x.morphology||'Not provided')+'</p>'+
 '<p class="hint">Model: '+esc(x.model||'Unspecified')+'. Uncalibrated findings; specialist review required.</p>'
 :'<div class="detail-alert">No model result yet. The available free research model produces preliminary visual descriptions and location proposals. It is not a clinically validated classifier, detector or segmentation network.</div>')+
 '<div class="detail-action"><button id="toAnnotate" class="button subtle">Open annotation tools</button></div>';
}
function wireAnalysis(){
 $('runVision')?.addEventListener('click',()=>{if(!S.image)return M.toast('Open a specimen image first.');M.analyze();});
 $('openRegionReview')?.addEventListener('click',M.openResults);
 $('toAnnotate')?.addEventListener('click',()=>window.MopecStudioNav?.show('annotations'));
}
function renderReview(){
 return '<h3>Human review</h3><p>Accepted regions remain researcher-reviewed proposals until qualified experts establish a separate reference standard.</p>'+
 '<div class="detail-row"><span>AI boxes</span><strong>'+S.regions.length+'</strong></div>'+
 '<div class="detail-row"><span>Accepted / redrawn</span><strong>'+[...S.regions,...S.manual].filter(x=>['Accepted','Edited'].includes(x.status)).length+'</strong></div>'+
 '<div class="detail-row"><span>Pending review</span><strong>'+[...S.regions,...S.manual].filter(x=>x.status==='Pending').length+'</strong></div>'+
 '<div class="detail-row"><span>Image QC</span><strong>'+(quality?esc(qualityDecision):'Not checked')+'</strong></div>'+
 '<div class="detail-rule"></div>'+
 '<div class="detail-action"><button id="reviewRegions" class="button subtle">Review annotation list</button><button id="downloadReview" class="button strong">Export review JSON</button></div>'+
 '<div class="detail-action"><button id="downloadMask" class="button subtle">Export candidate mask PNG</button></div>'+
 '<p class="hint">Records include source identifiers, model version, reviewer actions, and unverified status. No medical signoff is represented.</p>';
}
function wireReview(){
 $('reviewRegions')?.addEventListener('click',()=>M.openResults());
 $('downloadReview')?.addEventListener('click',()=>M.reviewDialog());
 $('downloadMask')?.addEventListener('click',()=>window.MopecStudioAnnotations?.saveMask());
}
function getQC(){return quality;}
function getTransformHistory(){return processedHistory.slice();}
window.MopecStudioWorkbench={renderQuality,wireQuality,renderPreprocess,wirePreprocess,renderAnalysis,wireAnalysis,renderReview,wireReview,
 localQuality,getQC,getTransformHistory,resetForImage,showQualityOverlay,drawLargeQC};
window.addEventListener('mopecstudio:case',resetForImage);
new ResizeObserver(drawLargeQC).observe($('imageStage'));
$('imageCanvas').addEventListener('pointermove',()=>requestAnimationFrame(drawLargeQC));
$('imageCanvas').addEventListener('wheel',()=>requestAnimationFrame(drawLargeQC));
for(const id of ['zoomIn','zoomOut','fitBtn'])$(id)?.addEventListener('click',()=>requestAnimationFrame(drawLargeQC));

})();