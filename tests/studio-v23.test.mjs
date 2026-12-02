import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const file=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=file('docs/studio.html'),css=file('docs/studio.css');
const core=file('docs/studio-core.js'),nav=file('docs/studio-extensions.js');
const work=file('docs/studio-workbench.js'),draw=file('docs/studio-annotations.js');
const dataset=file('docs/studio-datasets.js');
test('complete classic medical workstation navigation and Insight',()=>{
 for(const screen of ['capture','quality','preprocess','analysis','annotations','review','dataset','sources','models','assistant'])
  assert.match(html,new RegExp('data-screen="'+screen+'"'));
 for(const id of ['caseName','specimenSelect','imageCanvas','qcBtn','aiBtn','chatMessages','qrDialog','scanTop','detailPanel','fullPage','brushSize','finishOutlineBtn'])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/Mopec Insight/);
 assert.doesNotMatch(html,/>Ask Clippy</);
 assert.match(css,/border-radius:0!important/);
 assert.match(css,/@media\(max-width:610px\)/);
});
test('all Studio JavaScript syntax compiles',()=>{
 for(const source of [core,nav,work,draw,dataset])assert.doesNotThrow(()=>new Function(source));
});
test('actual image tools and human-ground-truth boundaries are distinct',()=>{
 assert.match(draw,/function startBrush/);
 assert.match(draw,/function segmentFromSeed/);
 assert.match(draw,/provenance:'local_color_similarity_region_growing'/);
 assert.match(draw,/professional|expert|ground truth/i);
 assert.match(draw,/function saveMask/);
 assert.match(core,/function finishOutline/);
 assert.match(core,/regionLabel/);
 assert.match(core,/Math\.hypot\(\(p\.x-first\.x\)/);
});
test('QC and preprocessing are local, non-destructive and require human disposition',()=>{
 assert.match(work,/function localQuality/);
 assert.match(work,/edgeVariance/);
 assert.match(work,/possible blur|Low edge contrast/);
 assert.match(work,/qualityOverlayToggle/);
 assert.match(work,/Quarantine from candidate training set/);
 assert.match(work,/original_preserved_in_session:true/);
 assert.match(work,/image_disposition|imageDisposition/);
 assert.match(core,/studio_quality_screen/);
 assert.match(core,/preprocessing_history/);
});
test('QR intake only opens same-origin catalog cases and confirms unsaved changes once',()=>{
 assert.match(nav,/u\.origin!==location\.origin/);
 assert.match(nav,/caseIdFromQR/);
 assert.match(nav,/BarcodeDetector/);
 assert.match(nav,/MOPEC-DEMO:/);
 assert.match(nav,/S\.catalog\.some\(item=>item\.id===id\)/);
 assert.match(nav,/const loaded=await M\.openSelected/);
 assert.doesNotMatch(nav,/fetch\(['"]https?:\/\/.*patient/);
});
test('dataset QC retains provenance and does not claim independently verified labels',()=>{
 assert.match(dataset,/createImageBitmap/);
 assert.match(dataset,/SHA-256/);
 assert.match(dataset,/qcPreview/);
 assert.match(dataset,/Exact file duplicate/);
 assert.match(dataset,/Quarantine/);
 assert.match(dataset,/inspectReferenceMask/);
 assert.match(dataset,/professional_review_verified:false/);
 assert.match(dataset,/training_ready:false/);
 assert.match(dataset,/Johns Hopkins Surgical Pathology/);
 assert.match(dataset,/Meta SAM 2/);
});
test('assistant remains accessible and model results are provisional',()=>{
 assert.match(core,/setPanel\('chat'\)/);
 assert.match(core,/window\.MopecStudio=/);
 assert.match(core,/Mopec Insight/);
 assert.match(core,/replace\(\/\\\[DRAFT/);
 assert.match(core,/Calibrated confidence unavailable/);
 assert.match(work,/not a clinically validated classifier/);
});
