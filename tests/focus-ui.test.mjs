import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const get=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=get('docs/focus.html'),js=get('docs/focus.js'),css=get('docs/focus.css');

test('focus workstation has one image-first surface, not tutorial navigation',()=>{
 assert.match(html,/<canvas id="imageCanvas"/);
 assert.match(html,/id="qcBtn"/);
 assert.match(html,/id="aiBtn"/);
 assert.match(html,/id="clippyBtn"/);
 assert.match(html,/id="regionsList"/);
 assert.doesNotMatch(html,/class="nav"|data-nav="cases"|data-nav="library"/);
 assert.doesNotMatch(html,/mock findings|simulated diagnosis|demo tutorial/i);
});
test('focus user must explicitly select a specimen',()=>{
 assert.match(js,/async function openSelected/);
 assert.match(js,/function permissionThen/);
 assert.match(js,/confirm\('Opening another image will discard unsaved research annotations/);
 assert.doesNotMatch(js,/loadSpecimen\(first\)/);
});
test('focus model outputs are never relabeled as clinical confidence or reference masks',()=>{
 assert.match(js,/calibrated_confidence:null/);
 assert.match(js,/thresholds_validated:false/);
 assert.match(js,/clinical_validation_status:'NOT_VALIDATED'/);
 assert.match(js,/uploaded_reference_is_not_independently_verified:true/);
 assert.match(js,/no_calibrated_confidence_available:true/);
 assert.match(js,/retrieval_service_connected:false/);
});
test('inference and assistant use real endpoints and abort safely',()=>{
 assert.match(js,/state\.modelMode==='quick'\?'\/api\/focus\/vision-fast':'\/api\/focus\/vision'/);
 assert.match(js,/state\.modelMode==='quick'\?'\/api\/focus\/ask-fast':'\/api\/focus\/ask'/);
 assert.match(js,/state\.request\.abort/);
 assert.match(js,/encodeImage\(state\.modelMode==='quick'\?620:740\)/);
 assert.match(js,/ctrl\.signal/);
});
test('mask agreement requires dimensions and independently attested reference',()=>{
 assert.match(js,/reference\.naturalWidth!==src\.naturalWidth/);
 assert.match(js,/referenceAttest/);
 assert.match(js,/Masks were resampled for browser preview/);
 assert.match(js,/reference_source_unverified:true/);
});
test('exports explicitly distinguish source model reviewer and training status',()=>{
 assert.match(js,/schema:'ltu-mopec-image-annotation-dataset\/0\.1'/);
 assert.match(js,/source_caption_is_not_model_ground_truth:true/);
 assert.match(js,/training_ready:false/);
 assert.match(js,/ratings:state\.chatFeedback/);
 assert.match(js,/clinical_validation_status:'NOT_VALIDATED'/);
});
test('only explicitly reviewed manual polygons can become candidate binary PNG masks',()=>{
 assert.match(js,/function exportManualMask\(\)/);
 assert.match(js,/state\.manual\.filter\(p=>\['Accepted','Edited'\]/);
 assert.match(js,/width\*height>16_000_000/);
 assert.match(js,/q\.fillStyle='#000'/);
 assert.match(js,/q\.fillStyle='#fff'/);
 assert.match(js,/manual-review-mask\.png/);
 assert.match(js,/Operator acceptance is NOT independent ground truth/);
});

test('accessible controls and responsive layouts',()=>{
 assert.match(html,/aria-expanded/);
 assert.match(html,/aria-live="polite"/);
 assert.match(html,/id="dialog"/);
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/@media\(max-width:420px\)/);
 assert.doesNotThrow(()=>new Function(js));
});
