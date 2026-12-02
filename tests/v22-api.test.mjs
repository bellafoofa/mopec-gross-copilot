import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const image='data:image/jpeg;base64,'+Buffer.from('synthetic-test-bytes').toString('base64');
function req(path,body){return new Request('https://mopec.example'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
test('v22 model health names Qwen accurately and does not claim validation',async()=>{
 const env={AI:{run:async()=>({response:''})}};
 const out=await worker.fetch(new Request('https://mopec.example/api/v22/health'),env);
 const data=await out.json();
 assert.equal(out.status,200);
 assert.match(data.provider,/Qwen/);
 assert.match(data.model,/@cf\/qwen/);
 assert.equal(data.clinical_accuracy_verified,false);
 assert.equal(data.ground_truth_masks_available,false);
});
test('v22 Qwen asks provider for JSON without claiming provider compliance',async()=>{
 let args;
 const env={AI:{run:async(model,request)=>{args=request;return {response:JSON.stringify({
  organ_hypothesis:'Kidney',morphology:'Externally visible irregular tissue contours.',
  quality_flags:[],possible_considerations:[],candidates:[],suggested_next_review:'Verify scale.'
 })}}}};
 const r=await worker.fetch(req('/api/v22/vision',{image,source:'Gross specimen photograph; organ hint: Kidney'}),env);
 const data=await r.json();
 assert.equal(r.status,200);
 assert.equal(args.response_format.type,'json_object');
 assert.equal(data.status,'preliminary');
 assert.deepEqual(data.candidates,[]);
 assert.equal(data.confidence,'Not calibrated');
});
test('v22 unstructured Qwen output is explicitly narrative-only and never invents boxes',async()=>{
 const env={AI:{run:async()=>({response:'The image appears to show a gross specimen with irregular contours; verify all structures.'})}};
 const out=await worker.fetch(req('/api/v22/vision',{image,source:'Gross specimen photograph'}),env);
 const data=await out.json();
 assert.equal(out.status,200);
 assert.equal(data.status,'preliminary_narrative_only');
 assert.deepEqual(data.candidates,[]);
 assert.deepEqual(data.possible_considerations,[]);
 assert.equal(data.ground_truth,false);
 assert.equal(data.structured_output,false);
 assert.match(data.morphology,/irregular contours/);
});
test('legacy v19 still refuses unstructured JSON rather than changing its response contract',async()=>{
 const env={AI:{run:async()=>({response:'An unsupported response form.'})}};
 const out=await worker.fetch(req('/api/v19/vision',{image,source:'Gross specimen photograph'}),env);
 assert.equal(out.status,503);
});
test('empty or reasoning-only Qwen text is not passed off as morphology',async()=>{
 const env={AI:{run:async()=>({response:'<think>unfinished internal reasoning without closing tag'})}};
 const out=await worker.fetch(req('/api/v22/vision',{image,source:'Gross specimen photograph'}),env);
 const data=await out.json();
 assert.equal(out.status,503);
 assert.equal(data.type,'unstructured_output');
});
