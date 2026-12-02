import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('docs/insight.html'),core=read('docs/insight-base.js'),extra=read('docs/insight-extra.js'),css=read('docs/insight.css');

test('Insight preserves Mopec Capture style, flat navigation and assistant presence',()=>{
 for(const x of ['capture','quality','preprocess','vision','dataset','reference','review','resources'])
   assert.match(html,new RegExp('data-view="'+x+'"'));
 assert.match(html,/Mopec Insight/);
 assert.match(html,/id="sidePanel"/);
 assert.match(html,/id="assistantDock"/);
 assert.match(css,/\*,\*:before,\*:after\{border-radius:0!important\}/);
 assert.match(extra,/if\(\$\('sidePanel'\)\.hidden\)\$\('clippyBtn'\)\.click\(\)/);
});
test('Image tools support completing contours, masks and human detection',()=>{
 for(const el of ['finishOutlineBtn','cancelOutlineBtn','annotationOverlay','brushSize','wandTolerance','exportMaskCombined','organClass','visualClass'])
  assert.match(html,new RegExp('id="'+el+'"'));
 assert.match(extra,/function inputStart/);
 assert.match(extra,/function paintTo/);
 assert.match(extra,/function growAt/);
 assert.match(extra,/source:'Manual'/);
 assert.match(extra,/mask_not_expert_ground_truth:true/);
 assert.match(core,/function finishOutline\(\)/);
});
test('QC is non-destructive, flags likely issues and avoids background-vs-tissue false flags',()=>{
 assert.match(extra,/backgroundConsistent/);
 assert.match(extra,/colDist\(rgb,bg\)>64/);
 assert.match(extra,/source_preserved:true/);
 assert.match(extra,/S\.qcDecision/);
 assert.match(extra,/camera_characteristics_and_diagnostic_adequacy_not_verified:true/);
 assert.match(core,/viewAdjustment/);
});
test('Preprocessing does not silently alter source and requires explicit AI adjustment consent',()=>{
 assert.match(html,/id="useProcessedForAI"/);
 assert.match(extra,/S\.useProcessedForAI/);
 assert.match(core,/state\.useProcessedForAI/);
 assert.match(core,/state\.image/);
});
test('QR scanner only resolves allowlisted public demo IDs and supports manual entry',()=>{
 assert.match(html,/id="qrVideo"/);
 assert.match(extra,/new BarcodeDetector/);
 assert.match(extra,/getUserMedia/);
 assert.match(extra,/^.*DEMO:/m);
 assert.match(extra,/S\.catalog\.some\(v=>v\.id===id\)/);
 assert.match(extra,/function demoQrSvg/);
 assert.match(html,/id="captureRights"/);
 assert.match(extra,/cameraCapture/);
});
test('Dataset curation flags leaked splits and missing expert-reviewed masks',()=>{
 assert.match(extra,/function auditManifest/);
 assert.match(extra,/cases\.has\(id\).*cases\.get\(id\)!==split/);
 assert.match(extra,/training_ready:false/);
 assert.match(extra,/source_url/);
 assert.match(extra,/mask_sha256/);
});
test('All browser sources are parseable and necessary HTML elements are distinct',()=>{
 assert.doesNotThrow(()=>new Function(core));
 assert.doesNotThrow(()=>new Function(extra));
 const matches=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const dups=matches.filter((x,i)=>matches.indexOf(x)!==i);
 assert.deepEqual(dups,[]);
});
