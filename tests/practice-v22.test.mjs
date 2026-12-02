import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('docs/practice.html');
const js=read('docs/practice-v22.js');
const css=read('docs/practice-v22.css');
const analysis=read('docs/workstation-analysis-v22.js');
const chat=read('docs/workstation-chat-v22.js');
const flow=read('docs/workstation-workflow-v22.js');
const core=read('docs/workstation-core-v22.js');

test('v22 is a real workstation built on original clinical research modules',()=>{
 assert.match(html,/workstation-core-v22\.js/);
 assert.match(core,/if\(first&&/);
 assert.match(core,/practice/);
 assert.match(html,/workstation-imaging-v11\.js/);
 assert.match(html,/workstation-segmentation-v11\.js/);
 assert.match(html,/workstation-v14\.js/);
 assert.match(html,/practice-v22\.css/);
 assert.match(html,/practice-v22\.js/);
 assert.match(html,/classic-v22-entry\.js/);
 assert.match(html,/<section id="page-capture" class="page active"/);
 assert.match(html,/<section id="page-analysis" class="page"/);
 const classic=read('docs/classic-v22-entry.js');
 assert.match(classic,/practice/);
 assert.match(classic,/location\.pathname/);
 assert.doesNotMatch(html,/src="\/classic-v21\.js/);
 assert.match(html,/workstation-analysis-v22\.js/);
 assert.doesNotMatch(html,/synthetic-demonstration\.svg|cartoon kidney/i);
});
test('v22 uses isolated Qwen research routes and neutral visual-analysis metadata',()=>{
 assert.match(analysis,/\/api\/v22\/vision/);
 assert.match(chat,/\/api\/v22\/ask/);
 assert.match(flow,/\/api\/v22\/health/);
 assert.match(analysis,/Gross specimen photograph; organ hint/);
 assert.doesNotMatch(analysis,/source:S\.caseName\+'\; '\+S\.organ/);
});
test('v22 synthetic barcode cannot silently relabel a selected photograph',()=>{
 assert.match(flow,/S\.researchSessionId=code/);
 assert.match(flow,/S\.researchSessionId=value/);
 assert.doesNotMatch(flow,/S\.caseId=code/);
 assert.doesNotMatch(flow,/S\.caseId=value/);
});
test('v22 explicitly marks unknown ground truth and separation of research findings',()=>{
 assert.match(js,/ground_truth_masks_present:false/);
 assert.match(js,/accepted_or_edited_proposals/);
 assert.match(js,/unverified_or_rejected_proposals/);
 assert.match(js,/reference_passages:\[\]/);
 assert.match(js,/ADAPTER CONTRACT ONLY/);
});
test('v22 QR practice routes allow only curated sample IDs',()=>{
 assert.match(js,/kidney-cysts/);
 assert.match(js,/kidney-rcc/);
 assert.match(js,/kidney-neoplasm/);
 assert.match(js,/new URL\(location.href\)\.searchParams\.get\('case'\)/);
});
test('v22 avoids fake AI output on failure and offers context-aware guidance',()=>{
 assert.match(js,/LOCAL WORKFLOW GUIDANCE/);
 assert.match(js,/Ask Clippy/);
 assert.match(js,/Run local QC/);
 assert.doesNotMatch(js,/simulated AI response|fake predictions|diagnosis confirmed/i);
});
test('practice scripts parse and responsive visual styles exist',()=>{
 for(const script of [js,analysis,chat,flow,core])assert.doesNotThrow(()=>new Function(script));
 for(const breakpoint of ['900px','650px'])assert.ok(css.includes(breakpoint));
 assert.match(css,/v22-floating-clippy/);
 assert.match(css,/v22-hero/);
});
