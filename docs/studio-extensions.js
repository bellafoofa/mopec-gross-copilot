/* Mopec Studio navigation, persistent Insight and privacy-constrained QR case intake. */
(()=>{'use strict';
const M=window.MopecStudio,W=window.MopecStudioWorkbench,D=window.MopecStudioDatasets,A=window.MopecStudioAnnotations;
if(!M||!W||!D||!A)return;
const $=id=>document.getElementById(id),S=M.state;
let screen='capture',qrStream=null,qrFrame=0,qrDetector=null,qrBusy=false,caseOpenedFromUrl=false;
const detailMap={
 quality:['IMAGE QUALITY','Image quality',()=>W.renderQuality(),()=>W.wireQuality()],
 preprocess:['PREPROCESSING','Image corrections',()=>W.renderPreprocess(),()=>W.wirePreprocess()],
 analysis:['COMPUTER VISION','Image analysis',()=>W.renderAnalysis(),()=>W.wireAnalysis()],
 annotations:['ANNOTATION TOOLS','Annotations',()=>A.renderAnnotations(),()=>A.wireAnnotations()],
 review:['HUMAN VERIFICATION','Review & export',()=>W.renderReview(),()=>W.wireReview()]
};
const fullMap={
 dataset:['DATA MANAGEMENT','Dataset quality','Inspect image batches, screen duplicates and quarantine incomplete examples.',()=>D.renderDataset(),()=>D.wireDataset()],
 sources:['REFERENCE SOURCES','Image sources','Gross-specimen resources, training rights, and appropriate annotation data.',()=>D.renderSources(),()=>{}],
 models:['AI INFRASTRUCTURE','Models & training','Research model choice, controlled learning and source-supported assistants.',()=>D.renderModels(),()=>D.wireModels()]
};
function show(next){
 if(next==='assistant'){M.setPanel('chat');if(innerWidth<880)$('studioNav').classList.remove('open');return;}
 if(next!=='capture'&&!detailMap[next]&&!fullMap[next])return;
 screen=next;W.showQualityOverlay(next==='quality'&&!!W.getQC());
 for(const item of document.querySelectorAll('[data-screen]')){
  item.classList.toggle('selected',item.dataset.screen===next);
  item.setAttribute('aria-current',item.dataset.screen===next?'page':'false');
 }
 $('studioNav').classList.remove('open');
 $('workMode').textContent=({
  capture:'CAPTURE / SPECIMEN WORKSTATION',quality:'CAPTURE / IMAGE QUALITY',
  preprocess:'CAPTURE / PREPROCESSING',analysis:'AI ANALYSIS / COMPUTER VISION',
  annotations:'IMAGE ANALYSIS / ANNOTATION',review:'REVIEW / HUMAN VALIDATION',
  dataset:'DATA / QUALITY CONTROL',sources:'DATA / PROVENANCE',models:'MODELS / TRAINING'
 })[next];
 const full=!!fullMap[next];
 $('fullPage').hidden=!full;$('imageWorkbench').hidden=full;
 if(full){
  $('detailPanel').hidden=true;
  const [k,t,sub,render,wire]=fullMap[next];
  $('fullKicker').textContent=k;$('fullTitle').textContent=t;$('fullSubtitle').textContent=sub;
  $('fullBody').innerHTML=render();wire();
 }else if(detailMap[next]){
  $('detailPanel').hidden=false;
  const [k,t,render,wire]=detailMap[next];
  $('detailOverline').textContent=k;$('detailTitle').textContent=t;
  $('detailBody').innerHTML=render();wire();
 }else{$('detailPanel').hidden=true;}
 requestAnimationFrame(()=>{M.resize();A.renderOverlay();});
}
function refreshIf(name){if(screen===name)show(name);}
function stopQR(){
 if(qrFrame){cancelAnimationFrame(qrFrame);qrFrame=0;}
 if(qrStream){qrStream.getTracks().forEach(t=>t.stop());qrStream=null;}
 const v=$('qrVideo');if(v)v.srcObject=null;
 $('qrFeedback').textContent='Scanner stopped';
}
function caseIdFromQR(input){
 const v=String(input||'').trim();
 if(!v||v.length>1024)throw Error('QR data is empty or too long');
 let id='';
 if(v.startsWith('MOPEC-DEMO:'))id=v.slice('MOPEC-DEMO:'.length);
 else{
  const u=new URL(v,location.href);
  if(u.origin!==location.origin)throw Error('This QR points outside the approved research website.');
  if(!/^\/(?:studio(?:\.html)?|focus(?:\.html)?)\/?$/.test(u.pathname))throw Error('This QR does not point to an approved specimen view.');
  id=u.searchParams.get('case')||'';
 }
 if(!/^[a-z0-9_-]{2,70}$/i.test(id))throw Error('The QR contains no valid public specimen ID.');
 if(!S.catalog.some(item=>item.id===id))throw Error('This case is not present in the public research image catalog. No hospital record connection exists.');
 return id;
}
async function handleQR(text){
 try{
  const id=caseIdFromQR(text);
  if(S.image&&(S.manual.length||S.regions.some(r=>r.status!=='Pending'))&&!confirm('Opening another specimen will discard unsaved annotations. Continue?'))return;
  $('specimenSelect').value=id;
  stopQR();$('qrDialog').close();
  show('capture');await M.openSelected();M.toast('Opened sourced public specimen '+id+'.');
 }catch(e){$('qrFeedback').textContent=e.message;}
}
async function tickQR(){
 if(!qrStream||!$('qrDialog').open)return;
 if(!qrBusy&&qrDetector&&$('qrVideo').readyState>=2){
  qrBusy=true;
  try{
   const found=await qrDetector.detect($('qrVideo'));
   if(found.length){await handleQR(found[0].rawValue);qrBusy=false;return;}
  }catch(e){$('qrFeedback').textContent='Scanner could not read frame; use manual QR text or the device camera.';}
  finally{qrBusy=false;}
 }
 qrFrame=requestAnimationFrame(tickQR);
}
async function startQR(){
 if(!navigator.mediaDevices?.getUserMedia){
  $('qrFeedback').textContent='Camera APIs are unavailable. Paste a case QR link below or use your device camera to open it.';return;
 }
 if(!('BarcodeDetector' in window)){
  $('qrFeedback').textContent='This browser does not support in-page QR detection. Use the iPad/phone Camera app to open the case link, or paste the QR data.';return;
 }
 try{
  qrDetector=new BarcodeDetector({formats:['qr_code']});
  qrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
  $('qrVideo').srcObject=qrStream;await $('qrVideo').play();
  $('qrFeedback').textContent='Point the camera at an approved Mopec public-demo QR.';
  qrFrame=requestAnimationFrame(tickQR);
 }catch(e){stopQR();$('qrFeedback').textContent='Camera unavailable or permission denied. Use the device camera or paste a QR link.';}
}
function openQR(){
 const dialog=$('qrDialog');if(!dialog.open)dialog.showModal();
 $('qrFeedback').textContent='Checking camera availability…';
 startQR();
}
function bind(){
 for(const button of document.querySelectorAll('[data-screen]'))button.addEventListener('click',()=>show(button.dataset.screen));
 $('detailClose').onclick=()=>show('capture');
 $('navToggle').onclick=()=>$('studioNav').classList.toggle('open');
 $('scanTop').onclick=openQR;$('qrClose').onclick=()=>{$('qrDialog').close();stopQR();};
 $('qrStop').onclick=stopQR;$('qrManualGo').onclick=()=>handleQR($('qrManual').value);
 $('qrDialog').addEventListener('close',stopQR);
 $('qrDialog').addEventListener('click',e=>{if(e.target===$('qrDialog'))$('qrDialog').close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')$('studioNav').classList.remove('open');});
 for(const event of ['mopecstudio:analysis','mopecstudio:annotations','mopecstudio:markings'])window.addEventListener(event,()=>{
  if(screen==='analysis'||screen==='review'||screen==='annotations')refreshIf(screen);
 });
 window.addEventListener('mopecstudio:quality-check',()=>refreshIf('quality'));
 window.addEventListener('mopecstudio:case',()=>{if(screen==='dataset'||screen==='models'||screen==='sources')return;show(screen);});
 window.addEventListener('mopecstudio:catalog',async()=>{
  if(caseOpenedFromUrl)return;caseOpenedFromUrl=true;
  const id=new URLSearchParams(location.search).get('case');
  if(id&&S.catalog.some(x=>x.id===id)){
   $('specimenSelect').value=id;
   try{await M.openSelected();}catch(e){M.toast('Case link could not be opened.');}
  }
 });
 $('clippyBtn').title='Toggle Mopec Insight';
 $('chatInput').placeholder='Ask Mopec Insight about this specimen…';
 $('chatModel').textContent='Research AI · verify evidence';
 // The assistant is always present on desktop. Users can collapse it.
 M.setPanel('chat');show('capture');
}
window.MopecStudioNav={show,refreshIf,openQR,caseIdFromQR,stopQR};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();