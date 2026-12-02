/* v22 Practice: real public photos, explicit human review, proactive local Clippy cues. */
(()=>{'use strict';
const $=id=>document.getElementById(id), M=()=>window.Mopec, S=()=>M().S;
const SAVE_KEY='mopec-v22-public-practice';
let last='';
function tell(t){M().toast(t);}
function dirty(){const s=S();return !!(s.strokes?.length||s.polygons?.length||s.measures?.length||s.reviewDecision||s.notes?.trim()||Object.values(s.reviewDecisions||{}).some(Boolean));}
function cue(){
const s=S();
if(!s.image)return {id:'start',title:'Open a research specimen',text:'Select an attributed photograph, verify its source and open the case. An image caption is not clinical ground truth.',page:'capture',button:'Open capture',q:'How should a PA verify a specimen and image association?'};
if(!s.qc)return {id:'qc',title:'Inspect image quality',text:'Run local QC, check image completeness and look for a scale. The automatic screen is only a heuristic.',page:'analysis',button:'Run local QC',q:'What image quality and orientation checks are relevant to this gross kidney photograph?'};
if(!s.analysis&&!s.polygons?.length&&!s.strokes?.length)return {id:'analyze',title:'Make or request an annotation',text:'Use the drawing tools or request research-model observations. No automated tumor diagnosis is validated.',page:'analysis',button:'Open analysis',q:'Describe the visible morphology without assuming the source label proves a diagnosis.'};
const pending=(s.analysis?.candidates||[]).filter((f,i)=>!s.reviewDecisions?.[i]).length;
if(pending)return {id:'regions',title:pending+' proposed region(s) to verify',text:'Select each candidate and accept, edit or reject. Model confidence estimates are not clinically calibrated.',page:'analysis',button:'Review proposals',q:'What evidence should I verify before accepting a proposed gross tissue region?'};
if(!s.reviewDecision)return {id:'review',title:'Complete the human review',text:'Record your judgment and outstanding uncertainties. You remain responsible for any accepted annotation.',page:'review',button:'Open review',q:'What needs to be confirmed before I export a gross specimen annotation?'};
return {id:'export',title:'Research handoff is ready',text:'Export Objective 1 findings separately from unverified model proposals, and pass context to Objective 2.',page:'review',button:'Export research handoff',q:'How can my verified annotations help a source-grounded pathology RAG assistant?'};
}
function update(){
 const c=cue();last=c.id;
 for(const id of ['v22CueTitle','v22CaseTitle'])if($(id))$(id).textContent=c.title;
 for(const id of ['v22CueBody','v22CaseBody'])if($(id))$(id).textContent=c.text;
 if($('v22CueNext'))$('v22CueNext').textContent=c.button;
 const s=S(),st=$('v22Status');
 if(st)st.textContent=(s.image?s.caseName:'No specimen selected')+'  ·  '+(s.qc?(s.qc.flags?.length?s.qc.flags.length+' QC flag(s)':'QC screened'):'QC not run')+'  ·  '+(s.analysis?(s.analysis.candidates||[]).length+' proposals':'AI not run')+'  ·  '+(s.reviewDecision||'Review pending');
 const dock=$('v22FloatingClippy'),aside=$('assistant');
 if(dock&&aside)dock.hidden=!aside.classList.contains('collapsed');
}
function openAsk(){M().openChat?.(true);const input=$('chatInput');if(input){input.value=cue().q;input.focus();}}
function next(){
 const c=cue();if(c.id==='qc'){M().nav('analysis');M().v14?.runLocalQC?.();return}
 if(c.id==='export'){handoff();return}
 M().nav(c.page);update();
}
async function demoCase(id){
 const s=S(),m=M();let entry=s.catalog?.find(x=>x.id===id);
 for(let n=0;!entry&&n<40;n++){await new Promise(r=>setTimeout(r,130));entry=s.catalog?.find(x=>x.id===id);}
 if(!entry){tell('Source library unavailable. Use Open approved image instead.');return false}
 const b=$('v22Start');b.disabled=true;b.textContent='Opening…';
 try{
  const ok=await m.loadSpecimen(entry);if(!ok)return false;
  s.researchSessionId=s.researchSessionId||('DEMO-'+new Date().toISOString().replace(/\D/g,'').slice(0,12));
  if($('accessionInput'))$('accessionInput').value=s.researchSessionId;
  m.nav('analysis');tell('Real public image loaded. Run local QC, then draw or analyze.');update();return true;
 }finally{b.disabled=false;b.textContent='Start kidney practice'}
}
function capture(){
 const page=$('page-capture');if(!page||$('v22Capture'))return;
 const header=page.querySelector('.page-title'),old=page.querySelector('.two-col');
 header.querySelector('h2').textContent='Capture & specimen intake';
 header.querySelector('p').textContent='Source-first workflow · synthetic/public images only';
 const root=document.createElement('div');root.id='v22Capture';root.className='v22-capture';
 root.innerHTML=[
 '<section class="v22-hero"><div class="v22-hero-copy">',
 '<div class="v22-overline">LTU × MOPEC · CLINICAL WORKFLOW RESEARCH</div>',
 '<h3>Start with the specimen.</h3><p>Open a sourced gross-tissue photograph. Screen image quality, annotate and review visible features, then export a traceable research record.</p>',
 '<div class="v22-buttons"><select id="v22Select" aria-label="Choose a public kidney specimen"><option value="kidney-cysts">Polycystic kidney · CDC</option><option value="kidney-rcc">Renal specimen · CDC</option><option value="kidney-neoplasm">Nephrectomy specimen · Commons</option></select>',
 '<button type="button" class="btn primary" id="v22Start">Start kidney practice</button>',
 '<button type="button" class="btn" id="v22Import">Open approved image</button>',
 '<button type="button" class="btn" id="v22Camera">Use camera</button></div>',
 '<div class="v22-source-caption">PUBLIC PHOTO · NOT CLINICAL GROUND TRUTH · NO PATIENT DATA</div></div>',
 '<figure class="v22-source-img"><img src="/api/specimen?id=kidney-cysts" alt="Actual gross polycystic kidney photograph from CDC PHIL #861"><figcaption>CDC PHIL #861 — real gross specimen photograph, public-domain source</figcaption></figure></section>',
 '<section class="v22-lower"><div class="v22-procedure"><h4>Practice sequence</h4><ol><li>Identify and open sample</li><li>Run local image QC</li><li>Annotate or request AI proposals</li><li>Human review and export</li></ol></div>',
 '<div class="v22-case-coach"><div class="v22-overline">CLIPPY · NEXT STEP</div><h4 id="v22CaseTitle">Open a research specimen</h4><p id="v22CaseBody">Choose a public kidney photograph to begin.</p><button class="btn" id="v22AskHere" type="button">Ask Clippy about this</button></div></section>',
 '<details class="v22-intake-extra" id="v22IntakeExtra"><summary>Advanced intake: synthetic code, camera and dictated notes</summary><div id="v22IntakeSlot"></div><button id="v22ClearSave" class="btn small" type="button">Clear this device’s saved public practice case</button></details>',
 '<p class="v22-research-warning">RESEARCH USE ONLY — No verified patient records, diagnosis, cancer staging or hospital-system connectivity. Imported images must be authorized and free of identifiers.</p>'
 ].join('');
 old.parentNode.insertBefore(root,old);root.querySelector('#v22IntakeSlot').append(old);
 $('v22Start').onclick=()=>demoCase($('v22Select').value);
 $('v22Import').onclick=()=>$('filePicker').click();
 $('v22Camera').onclick=()=>{$('v22IntakeExtra').open=true;$('v22IntakeExtra').scrollIntoView({behavior:'smooth',block:'nearest'});$('startCamera').click();};
 $('v22AskHere').onclick=openAsk;
 $('v22ClearSave').onclick=()=>{localStorage.removeItem(SAVE_KEY);tell('Saved public practice case cleared.');};
 const v=new URL(location.href).searchParams.get('case');
 if(['kidney-cysts','kidney-rcc','kidney-neoplasm'].includes(v))$('v22Select').value=v;
 const refreshPreview=()=>{const id=$('v22Select').value,entry=S().catalog?.find(x=>x.id===id);const pic=root.querySelector('.v22-source-img img'),caption=root.querySelector('.v22-source-img figcaption');if(pic){pic.src='/api/specimen?id='+encodeURIComponent(id);pic.alt='Gross pathology source image for '+(entry?.name||id);}if(caption)caption.textContent=(entry?.origin||'Public source')+' · '+(entry?.name||id)+' · source metadata, not AI findings';};
 $('v22Select').addEventListener('change',refreshPreview);refreshPreview();
}
function clippy(){
 const aside=$('assistant');if(!aside||$('v22Coach'))return;
 const box=document.createElement('section');box.id='v22Coach';box.className='v22-coach';
 box.innerHTML='<div class="v22-overline">LOCAL WORKFLOW GUIDANCE</div><h4 id="v22CueTitle">Open a specimen</h4><p id="v22CueBody">Choose a source photograph.</p><div><button class="btn primary small" type="button" id="v22CueNext">Next step</button><button class="btn small" type="button" id="v22CueAsk">Ask about this</button></div><small>Guidance is locally determined. Asking the AI uses a separate, user-initiated model request; source excerpts are research drafts unless verified.</small>';
 aside.insertBefore(box,$('chatMessages'));$('v22CueNext').onclick=next;$('v22CueAsk').onclick=openAsk;
 const top=$('chatToggle');if(top){top.classList.add('v22-clippy-top');top.innerHTML='<svg><use href="#i-chat"></use></svg><span>Ask Clippy</span>';}
 const floating=document.createElement('button');floating.className='v22-floating-clippy';floating.id='v22FloatingClippy';floating.type='button';floating.innerHTML='<span class="v22-clip-icon">⌁</span><span><strong>Ask Clippy</strong><small>See the next step</small></span>';floating.onclick=()=>M().openChat(true);document.body.append(floating);
 const strip=document.createElement('div');strip.id='v22Status';strip.className='v22-status';
 const viewer=$('viewer');viewer.parentNode.insertBefore(strip,viewer.nextSibling);
}
function exportData(){
 const s=S(),m=M(),all=m.exportRecord(),a=s.analysis?.candidates||[];
 const proposals=a.map((x,i)=>({id:x.id||'F'+(i+1),label:x.label,box:x.box,review:s.reviewDecisions?.[i]||'Pending',model:s.analysis?.model||null}));
 const approved=proposals.filter(x=>['Accepted','Edited'].includes(x.review));
 const unresolved=[];
 if(!s.qc)unresolved.push('Image QC not run');
 if(s.qc?.flags?.length)unresolved.push(s.qc.flags.length+' heuristic quality flags');
 if(!s.calibration)unresolved.push('No operator-verified physical scale');
 if(proposals.some(x=>x.review==='Pending'))unresolved.push('Unreviewed model proposals');
 if(!s.reviewDecision)unresolved.push('Case review pending');
 return {schema:'ltu-mopec-obj1-to-obj2/0.2',timestamp:new Date().toISOString(),research_only:true,not_clinical_ground_truth:true,session_id:s.researchSessionId||null,
  case:m.caseMeta(),image:{width:s.imageWidth,height:s.imageHeight,view_id:s.activeViewId||null},
  objective_1:{model:s.analysis?.model||null,accepted_or_edited_proposals:approved,unverified_or_rejected_proposals:proposals.filter(x=>!approved.includes(x)),human_polygons:(s.polygons||[]).map(p=>({label:p.label,points:p.points,status:p.review||'Pending'})),measurements:(s.measures||[]).map(x=>({pixels:x.pixels,physical_mm:s.mmPerPixel?x.pixels*s.mmPerPixel:null,operator_calibrated:!!s.mmPerPixel})),reviewer_decision:s.reviewDecision||'Pending',notes:s.notes||'',ground_truth_masks_present:false},
  objective_2:{retrieval_query:'Retrieve approved kidney grossing guidance relevant to the human-reviewed observations and unresolved questions.',organ:s.organ||null,accepted_visible_labels:approved.map(x=>x.label),reference_passages:[],integration_status:'ADAPTER CONTRACT ONLY — Ashlyn’s RAG not yet connected',policy:'Use approved/versioned sources; cite exact excerpts; abstain when evidence absent'},
  unresolved,source_provenance:{caption:s.caseName,source_url:s.sourceUrl,license:s.license},raw_research_export:all};
}
function handoff(){
 const s=S();if(!s.image){tell('Open a public or authorized image first.');M().nav('capture');return}
 M().blobDownload(JSON.stringify(exportData(),null,2),'application/json',(s.researchSessionId||s.caseId||'DEMO')+'-obj1-obj2.json');
 tell('Research handoff exported. Unverified AI proposals remain separate.');
}
const saveKeys=['analysis','qc','strokes','measures','reviewDecisions','reviewChecks','reviewDecision','reviewer','notes','captureNotes','polygons','mmPerPixel','calibration','qcAcknowledged','qcReviewNote','viewChecks','feedback','reviewEvents'];
function save(){
 const s=S();if(!s.image||s.sourceType!=='catalog'){tell('Browser checkpoints are for public library photos only. Export JSON for other images.');return}
 const data={version:2,case:s.caseId,session:s.researchSessionId||null,review:{},draft:$('draftGross')?.value||''};
 for(const key of saveKeys)data.review[key]=s[key]??null;
 try{const str=JSON.stringify(data);if(str.length>2500000)throw Error('size');localStorage.setItem(SAVE_KEY,str);tell('Active public-image review saved locally. Additional photo views are not saved.');}catch{tell('Browser storage full or unavailable; export JSON instead.')}
}
async function restore(){
 let data;try{data=JSON.parse(localStorage.getItem(SAVE_KEY)||'null')}catch{}
 if(!data||data.version!==2){tell('No previous public demo checkpoint on this device.');return}
 if(dirty()&&!confirm('Replace current unsaved annotations with saved public practice data?'))return;
 const entry=S().catalog?.find(x=>x.id===data.case);if(!entry){tell('Saved image source unavailable.');return}
 if(!await M().loadSpecimen(entry))return;
 for(const [key,val] of Object.entries(data.review))S()[key]=val;
 S().researchSessionId=data.session;if($('draftGross'))$('draftGross').value=data.draft;
 M().renderQC?.();M().renderFindings?.();M().renderReview?.();M().draw?.();M().nav('analysis');tell('Active public view restored. Verify the annotations before exporting.');update();
}
function review(){
 const page=$('page-review');if(!page||$('v22Handoff'))return;
 const title=page.querySelector('.page-title'),actions=document.createElement('div');actions.className='v22-export-actions';
 actions.innerHTML='<button class="btn" id="v22Save" type="button">Save demo</button><button class="btn" id="v22Restore" type="button">Restore</button><button class="btn primary" id="v22Handoff" type="button">Export Obj 1 → 2</button>';
 title.append(actions);$('v22Save').onclick=save;$('v22Restore').onclick=restore;$('v22Handoff').onclick=handoff;
 const explain=document.createElement('p');explain.className='v22-bridge-note';explain.textContent='Objective 1 → 2 handoff keeps PA-reviewed annotations separate from raw AI suggestions and prepares structured retrieval context. No production RAG integration or clinical approval is implied.';title.after(explain);
}
function guard(){
 document.addEventListener('change',e=>{if(e.target?.id!=='caseSelect'||!dirty())return;
  if(!confirm('A different specimen will clear unsaved annotations. Save or export your work first. Continue?')){
   e.stopImmediatePropagation();e.target.value=S().sourceType==='catalog'?S().caseId:'local';
  }
 },true);
 $('caseQueue')?.addEventListener('click',e=>{if(!e.target.closest('.case-line')||!dirty())return;
  if(!confirm('Open a different specimen and discard this unsaved review?')){e.stopImmediatePropagation();e.preventDefault();}
 },true);
 window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
}
function init(){
 if(!M()?.S||$('v22Capture'))return;
 document.body.classList.add('practice-v22');document.title='Mopec · Gross Copilot Research Practice';
 capture();clippy();review();guard();M().nav('capture');
 window.addEventListener('mopec:case-changed',update);
 window.addEventListener('mopec:analysis-complete',update);
 document.addEventListener('click',()=>setTimeout(update,70));
 setInterval(update,1500);update();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(init),{once:true});else requestAnimationFrame(init);
})();