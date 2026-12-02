/* Mopec Studio dataset intake, provenance, annotation QA and source directory.
 * No files are uploaded by this module: all inspections use local browser APIs.
 */
(()=>{'use strict';
const M=window.MopecStudio,S=M.state,$=id=>document.getElementById(id);
const records=[],maxFiles=35,maxEach=30_000_000;
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[x]));
const sources=[
 {name:'CDC Public Health Image Library (PHIL)',kind:'Gross photographs / selected public-domain photos',
  url:'https://phil.cdc.gov/',license:'Rights differ by photo; verify individual public-domain notices',
  value:'Useful public gross-image starting examples with documented source identifiers',
  training:'Requires task-specific expert labels and verification of each source'},
 {name:'Johns Hopkins Surgical Pathology Photo Website',kind:'Gross photographs / expert educational captions',
  url:'https://apps.pathology.jhu.edu/specimen-images/',license:'Educational gallery; training/reuse permission not established',
  value:'Highly relevant gross specimen views and labeled anatomy for reviewer discussions',
  training:'Request explicit permission and independent boundary masks before any ML training'},
 {name:'University of Cape Town Digital Pathology',kind:'Gross photographs and educational pathology',
  url:'https://www.digitalpathology.uct.ac.za/',license:'Generally CC BY-NC-SA 4.0, subject to individual-item conditions',
  value:'Anatomical/pathology diversity, educational source metadata',
  training:'Noncommercial limitation; verify derivatives, redistribution and training permission'},
 {name:'UAB Pathology Education Instructional Resource (PEIR)',kind:'Pathology teaching gallery',
  url:'https://peir.path.uab.edu/wiki/Main_Page',license:'Noncommercial educational limits; UAB terms apply',
  value:'Potentially useful tissue and specimen example imagery',
  training:'Not cleared for commercial model training or unrestricted reuse'},
 {name:'ASCPedia',kind:'Expert-reviewed educational images, including pathology categories',
  url:'https://www.ascp.org/education/education-resources-tools/ascpedia',license:'Access and training-use rights must be requested',
  value:'Adjudicated expert reference material may support a curated evaluation process',
  training:'Not a verified open gross-mask training dataset'},
 {name:'GDC / TCGA pathology imaging',kind:'MICROSCOPIC whole-slide histopathology, not gross photography',
  url:'https://portal.gdc.cancer.gov/',license:'Varies by data category/access; inspect GDC terms',
  value:'Useful for testing an additional microscopy model only',
  training:'Do not mix with gross-image validation or claim transfer accuracy'},
 {name:'Meta SAM 2',kind:'Segmentation model / NOT a pathology image dataset',
  url:'https://github.com/facebookresearch/sam2',license:'Model code/checkpoints: Apache 2.0 per official repo',
  value:'Candidate promptable segmentation technology for a future approved service',
  training:'Validate on gross-specimen images and expert masks before selection'}
];
function fileReviewStatus(r){
 if(r.quarantine)return 'Quarantined';
 if(r.flags.length)return 'Flagged';
 return r.reviewed?'Reviewed':'Unreviewed';
}
async function imageRecord(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('Unsupported image format: '+file.name);
 if(file.size>maxEach)throw Error('File too large for browser inspection: '+file.name);
 const bitmap=await createImageBitmap(file);
 const w=bitmap.width,h=bitmap.height;
 const scale=Math.min(1,320/Math.max(w,h));
 const sw=Math.max(12,Math.round(w*scale)),sh=Math.max(12,Math.round(h*scale));
 const preview=document.createElement('canvas');preview.width=sw;preview.height=sh;
 const q=preview.getContext('2d',{willReadFrequently:true});q.drawImage(bitmap,0,0,sw,sh);bitmap.close();
 const rgba=q.getImageData(0,0,sw,sh).data;
 const gray=new Uint8Array(sw*sh);let clipped=0,dark=0,mean=0,lapSum=0,lapSquares=0,num=0;
 for(let i=0;i<gray.length;i++){
  const j=i*4,v=Math.round(.2126*rgba[j]+.7152*rgba[j+1]+.0722*rgba[j+2]);
  gray[i]=v;mean+=v;clipped+=v>=246;dark+=v<=20;
 }
 for(let y=1;y<sh-1;y++)for(let x=1;x<sw-1;x++){
  const i=y*sw+x,v=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-sw]-gray[i+sw];
  lapSum+=v;lapSquares+=v*v;num++;
 }
 const edgeVariance=num?lapSquares/num-(lapSum/num)**2:0;
 const qcPreview={clipped_bright_pct:+(clipped/gray.length*100).toFixed(2),
  dark_pct:+(dark/gray.length*100).toFixed(2),laplacian_variance:+edgeVariance.toFixed(2),
  validated_thresholds:false};
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 const hex=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
 const flags=[];
 if(w<800||h<600)flags.push('Low resolution for detailed review');
 if(w/h>3||h/w>3)flags.push('Unusual aspect ratio; verify crop');
 if(w*h>20_000_000)flags.push('High-resolution image; tile for efficient processing');
 if(records.some(r=>r.hash===hex))flags.push('Exact file duplicate (SHA-256)');
 if(qcPreview.clipped_bright_pct>8)flags.push('Bright clipping / potential glare');
 if(qcPreview.dark_pct>38)flags.push('Excessive darkness / potential underexposure');
 if(qcPreview.laplacian_variance<30)flags.push('Low spatial detail / possible blur');
 return {id:records.length+1,fileName:file.name,mime:file.type,w,h,size:file.size,hash:hex,flags,qcPreview,maskReference:null,quarantine:flags.length>0,
  reviewed:false,organ:'Unknown',caseId:'',source:'Unverified local import',permission:'Not established',
  split:'Unassigned',groundTruth:'Not supplied',comment:''};
}
async function inspectReferenceMask(file){
 if(file.type!=='image/png'||file.size>maxEach)throw Error('Masks must be PNG files under 30 MB.');
 const image=await createImageBitmap(file),mw=image.width,mh=image.height;
 const c=document.createElement('canvas');c.width=Math.min(320,mw);c.height=Math.min(320,mh);
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,c.width,c.height);image.close();
 const pixels=x.getImageData(0,0,c.width,c.height).data;let intermediate=0,foreground=0,n=c.width*c.height;
 for(let i=0;i<pixels.length;i+=4){
  const v=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
  if(v>10&&v<245)intermediate++;foreground+=v>=128;
 }
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())))
  .map(v=>v.toString(16).padStart(2,'0')).join('');
 const clean=v=>String(v).toLowerCase().replace(/\.[^.]+$/,'').replace(/(?:[-_ ](?:mask|seg|segmentation|groundtruth|ground_truth|gt|label))$/,'');
 const name=clean(file.name),rec=records.find(r=>clean(r.fileName)===name);
 if(!rec)throw Error('No source matches '+file.name+'. Use image.png with image_mask.png.');
 const match=rec.w===mw&&rec.h===mh,binary=intermediate/n<.01;
 rec.maskReference={file_name:file.name,sha256:hash,dimensions:[mw,mh],dimensions_match:match,
  binary_screen_pass:binary,foreground_preview_fraction:+(foreground/n).toFixed(4),
  professional_review_verified:false,source_authorization_verified:false,training_ready:false};
 if(!match){rec.flags.push('Reference mask size mismatch');rec.quarantine=true;}
 if(!binary){rec.flags.push('Reference mask has intermediate gray levels');rec.quarantine=true;}
 return rec;
}
function datasetOverview(){
 const flagged=records.filter(r=>r.flags.length).length,quarantined=records.filter(r=>r.quarantine).length;
 const dup=records.filter(r=>r.flags.some(x=>x.includes('duplicate'))).length;
 return '<div class="full-columns"><section class="board"><h3>Local image batch screening</h3>'+
  '<p>Inspect dimensions, brightness clipping, darkness, possible low detail, exact duplicates, file format, and manifest completeness. This screening cannot independently verify anatomy, patient de-identification, labels, or clinical suitability.</p>'+
  '<label for="datasetFiles">Choose image files (processed locally only)</label><p><input id="datasetFiles" type="file" multiple accept="image/png,image/jpeg,image/webp"></p>'+
  '<label for="referenceFiles">Optional binary reference masks (PNG, matched by filename)</label><p><input id="referenceFiles" type="file" multiple accept="image/png"></p>'+ 
  '<div class="metric-grid"><div class="metric"><strong>'+records.length+'</strong><span>Images reviewed locally</span></div>'+
  '<div class="metric"><strong>'+flagged+'</strong><span>Screening flags</span></div>'+
  '<div class="metric"><strong>'+quarantined+'</strong><span>Quarantined pending review</span></div>'+
  '<div class="metric"><strong>'+dup+'</strong><span>Exact duplicates</span></div></div>'+
  '<div class="detail-alert">Image QC flags are not verified ground truth. A flagged image stays available for human assessment and is excluded from a candidate training shortlist until manually cleared.</div>'+
  '<div class="action-row"><button id="downloadDataset" class="button strong">Export dataset manifest</button><button id="clearDataset" class="button subtle">Clear local batch</button></div>'+
  '</section><section class="board"><h3>Training-data gates</h3>'+
  '<p><strong>Required before learning:</strong></p><ol><li>Rights to store, label and train on each photo.</li>'+
  '<li>Anonymous case ID, specimen/tissue taxonomy and view metadata.</li>'+
  '<li>Verified image identity, orientation and scale if needed.</li>'+
  '<li>Expert annotations with a controlled label ontology and disagreement review.</li>'+
  '<li>Case-level train/validation/test split, site/camera diversity and no leakage.</li>'+
  '<li>Prespecified metrics, uncertainty/error review and model version record.</li></ol>'+
  '<p class="small">This tool screens matching mask dimensions and binary coding, but cannot verify expert authorship, source authorization or clinical validity.</p></section></div>'+
  '<section class="board"><h3>Dataset inventory</h3>'+
  '<div style="overflow-x:auto"><table><thead><tr><th>Image</th><th>Dimensions</th><th>Review flags</th><th>Case group</th><th>Training use</th><th>Decision</th></tr></thead><tbody>'+
  (records.length?records.map(r=>'<tr><td><strong>'+esc(r.fileName)+'</strong><div class="small">'+(r.size/1024/1024).toFixed(1)+' MB</div></td>'+
   '<td>'+r.w+' × '+r.h+'</td><td>'+(r.flags.length?'<span class="table-status flag">'+esc(r.flags.join('; '))+'</span>':'<span class="table-status ok">No basic flags</span>')+'</td>'+
   '<td><input data-case="'+r.id+'" value="'+esc(r.caseId)+'" placeholder="Anonymous case ID" style="width:105px"></td>'+
   '<td><select data-split="'+r.id+'"><option>Unassigned</option><option>Train</option><option>Validation</option><option>Test</option></select></td>'+
   '<td><select data-decision="'+r.id+'"><option>Quarantine</option><option>Needs review</option><option>Keep after review</option></select></td></tr>').join(''):
   '<tr><td colspan="6">No local images selected.</td></tr>')+
  '</tbody></table></div><p class="small">A category label in a file name is not independently verified pathology ground truth. Duplicate detection is exact-file only; visually similar images need further review.</p></section>';
}
function wireDataset(){
 $('datasetFiles')?.addEventListener('change',async e=>{
  const files=[...e.target.files].slice(0,maxFiles);if(!files.length)return;
  if(files.length>=maxFiles)M.toast('Processing the first '+maxFiles+' files only.');
  for(const file of files){
   try{records.push(await imageRecord(file));}catch(err){M.toast(err.message);}
  }
  const nav=window.MopecStudioNav;nav?.show('dataset');
 });
 $('referenceFiles')?.addEventListener('change',async e=>{
  let matched=0;
  for(const f of [...e.target.files].slice(0,maxFiles)){
   try{await inspectReferenceMask(f);matched++;}catch(error){M.toast(error.message);}
  }
  if(matched)M.toast(matched+' masks paired. Expert review and source permissions remain unverified.');
  window.MopecStudioNav?.show('dataset');
 });
 for(const el of document.querySelectorAll('[data-case]'))el.addEventListener('change',()=>{
  const item=records.find(r=>r.id===Number(el.dataset.case));if(item)item.caseId=el.value.replace(/[^a-z0-9_-]/gi,'').slice(0,60);
 });
 for(const el of document.querySelectorAll('[data-split]')){
  const item=records.find(r=>r.id===Number(el.dataset.split));if(item)el.value=item.split;
  el.addEventListener('change',()=>{if(item)item.split=el.value;});
 }
 for(const el of document.querySelectorAll('[data-decision]')){
  const item=records.find(r=>r.id===Number(el.dataset.decision));
  if(item)el.value=item.quarantine?'Quarantine':item.reviewed?'Keep after review':'Needs review';
  el.addEventListener('change',()=>{
   if(!item)return;item.quarantine=el.value==='Quarantine';item.reviewed=el.value==='Keep after review';
   M.toast('Disposition recorded locally. Validation remains pending.');
  });
 }
 $('downloadDataset')?.addEventListener('click',()=>{
  if(!records.length)return M.toast('Select local image files before exporting.');
  const payload={
   schema:'ltu-mopec-dataset-screen/0.2',created_at:new Date().toISOString(),
   training_ready:false,ground_truth_verified:false,permissions_verified:false,phi_scan_completed:false,
   required_next_steps:['Verify data rights','Confirm de-identification','Obtain expert reviewed masks','Group by specimen/case','Hold-out test set'],
   records:records.map(({fileName,mime,w,h,size,hash,flags,qcPreview,maskReference,quarantine,reviewed,organ,caseId,source,permission,split,groundTruth,comment})=>({
    file_name:fileName,mime,dimensions:[w,h],bytes:size,sha256:hash,quality_screen_flags:flags,local_qc_heuristics:qcPreview,reference_mask:maskReference,
    disposition:quarantine?'Quarantine':reviewed?'Operator reviewed':'Needs review',
    anonymous_case_id:caseId||null,source,permission,split,
    expert_reference_status:groundTruth,clinical_label_verified:false,
    training_eligible:false,comment
   }))
  };
  download('mopec-dataset-screen.json',payload);M.toast('Screening manifest exported. Not yet approved for model training.');
 });
 $('clearDataset')?.addEventListener('click',()=>{if(confirm('Clear the locally inspected dataset inventory?')){records.length=0;window.MopecStudioNav?.show('dataset');}});
}
function download(filename,contents){
 const blob=new Blob([JSON.stringify(contents,null,2)+'\n'],{type:'application/json'});
 const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=filename;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function renderSources(){
 return '<section class="board"><h3>Finding the right data</h3>'+
 '<p>Most easily available “pathology datasets” are microscopic H&E slides. This project targets <strong>macroscopic gross specimen photographs</strong>. Confirm image modality, rights and independent annotation availability before combining sources.</p>'+
 '<p><strong>Prioritize:</strong> first, properly licensed gross photographs with accurate specimen metadata; second, PA-reviewed masks for a single target; third, varied camera/image-quality examples and negative controls.</p></section>'+
 '<div class="full-columns"><section class="board"><h3>Verified source candidates</h3>'+
 sources.map((r,i)=>'<article class="source-card"><div class="source-type">'+esc(r.kind)+'</div>'+
 '<h3>'+esc(r.name)+'</h3><p>'+esc(r.value)+'</p>'+
 '<p class="small"><strong>Rights:</strong> '+esc(r.license)+'</p>'+
 '<p class="small"><strong>Training consideration:</strong> '+esc(r.training)+'</p>'+
 '<a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">Visit source & inspect terms</a></article>').join('')+
 '</section><section><div class="board"><h3>Suggested first annotation objective</h3>'+
 '<p><strong>Specimen foreground versus background</strong> on approved gross photographs is a measurable starting point. After expert labels are available, extend to one anatomically meaningful region for one specimen family (for example, renal tissue versus perinephric fat), not every diagnosis simultaneously.</p>'+
 '<p>Reference masks require verified PA/pathologist annotations. Model segmentation overlap with its own output is not independent evidence.</p></div>'+
 '<div class="board"><h3>What to request from Mopec / Roseann</h3>'+
 '<ol><li>One permitted tissue and one unambiguous annotation definition.</li><li>Source photographs with de-identified case/group IDs and equipment metadata.</li><li>Independent expert annotations and disagreements/adjudication.</li><li>Permitted training, deployment, retention and sharing uses.</li><li>Example failure cases: glare, blur, occlusions, scales and imperfect orientation.</li><li>A held-out sample from another camera or facility.</li></ol></div>'+
 '<div class="board"><h3>Useful technical references</h3>'+
 '<p><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8144276/" target="_blank" rel="noopener noreferrer">MGH gross-image archive (FHIR case/part association)</a></p>'+
 '<p><a href="https://github.com/facebookresearch/sam2" target="_blank" rel="noopener noreferrer">Meta SAM 2: prospective promptable segmentation tool</a></p>'+
 '<p><a href="https://www.fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/good-machine-learning-practice-medical-device-development-guiding-principles" target="_blank" rel="noopener noreferrer">FDA / IMDRF Good Machine Learning Practice</a></p>'+
 '</div></section></div>';
}
function renderModels(){
 return '<div class="full-columns"><section class="board"><h3>Assistant & vision models</h3>'+
 '<p>Cloudflare Workers AI supplies no-user-key multimodal research models for public/authorized sample images. Free allocation and rate limits apply; this is not an approved hospital AI gateway.</p>'+
 '<div class="source-card"><h3>Mopec Insight · default</h3><p>Llama 4 Scout (multimodal) completed one public kidney image analysis in about 9.6 seconds and an image-aware question in about 7.4 seconds. These are functional observations, not clinical-accuracy metrics.</p></div>'+
 '<div class="source-card"><h3>Alternative models</h3><p>Mistral Small 3.1 and Qwen 3.8 27B remain selectable for controlled comparison. Qwen has timed out in testing. A meaningful accuracy comparison requires the same cases, tasks and independent expert annotations.</p></div>'+
 '<div class="source-card"><h3>Pixel segmentation</h3><p>SAM 2 is a candidate licensed foundation model for a future authenticated inference server. The current browser provides manual polygons, brush masks and color-region growing; it does <strong>not</strong> run SAM 2.</p></div>'+
 '<button class="button strong" id="openModelChoice">Change research AI model</button>'+
 '<p class="small">Cloudflare AI has free-tier constraints, not unlimited free use. Hospital deployment needs a security-approved service and funding plan.</p></section>'+
 '<section><div class="board"><h3>Continuous learning, without drift</h3>'+
 '<ol><li>Collect an authorized source image and matching case information.</li>'+
 '<li>Run QC and quarantine unassessable images until checked.</li>'+
 '<li>Have a PA correct a proposed annotation or create a mask.</li>'+
 '<li>Require an independent reviewer for ground-truth inclusion.</li>'+
 '<li>Assign case-level splits before fitting the next model.</li>'+
 '<li>Train offline, freeze a candidate version and evaluate on untouched test cases.</li>'+
 '<li>Approve deployment only after expert performance and subgroup analysis.</li>'+
 '<li>Monitor errors and collect new feedback for the next controlled training cycle.</li></ol>'+
 '<p>Do not retrain automatically from unverified AI outputs or thumbs-up ratings. Keep the current model frozen until a reviewed release is validated.</p></div>'+
 '<div class="board"><h3>Source-aware Insight (Objective 2)</h3>'+
 '<p>The current assistant has limited student reference notes. Integrating Ashlyn’s knowledge graph, approved institutional SOPs and versioned citations is a separate next step. Licensed clinical protocols need explicit permission before indexing or model training.</p>'+
 '<p><a target="_blank" rel="noopener noreferrer" href="https://github.com/bellafoofa/mopec-gross-copilot/tree/main/training">Offline training and evaluation tools</a></p></div></section></div>';
}
function wireModels(){ $('openModelChoice')?.addEventListener('click',M.modelDialog); }
window.MopecStudioDatasets={records,renderDataset:datasetOverview,wireDataset,renderSources,renderModels,wireModels};
})();