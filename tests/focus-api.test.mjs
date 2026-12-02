import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const post=(path,body)=>new Request('https://mopec.example'+path,{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

test('Focused confidence answer abstains from fabricated percentages without an AI call',async()=>{
 let called=false;
 const env={AI:{run:async()=>{called=true;throw Error('should not run AI')}}};
 const res=await worker.fetch(post('/api/focus/ask-fast',{
  question:'How is the confidence score determined and verified?',
  source:'Gross specimen photograph, Kidney'}),env);
 const data=await res.json();
 assert.equal(res.status,200);assert.equal(called,false);
 assert.equal(data.type,'research_methodology');
 assert.match(data.answer,/not established/i);
 assert.match(data.answer,/Brier score/);
 assert.match(data.answer,/independently reviewed/);
 assert.ok(data.sources.some(x=>x.source_url.includes('fda.gov')));
});

test('Focused quick and alternate routes remain bounded research services',async()=>{
 const data='data:image/jpeg;base64,'+Buffer.from('public-synthetic-image').toString('base64');
 const calls=[];
 const env={AI:{run:async(model,args)=>{calls.push({model,args});return {response:JSON.stringify({
  morphology:'A source-labeled gross specimen has visible external contours.',
  organ_hypothesis:'Unknown',candidates:[],quality_flags:[],possible_considerations:[],
  suggested_next_review:'Check photograph, identity and source.'
 })}}}};
 const quick=await worker.fetch(post('/api/focus/vision-fast',{image:data,source:'gross image; organ hint: unknown'}),env);
 const alt=await worker.fetch(post('/api/focus/vision',{image:data,source:'gross image; organ hint: unknown'}),env);
 assert.equal(quick.status,200);assert.equal(alt.status,200);
 assert.match(calls[0].model,/mistral/i);assert.match(calls[1].model,/qwen/i);
 for(const c of calls)assert.equal(c.args.stream,false);
 assert.equal((await quick.json()).confidence,'Not calibrated');
 assert.equal((await alt.json()).confidence,'Not calibrated');
});

test('Focused help does not claim independent ground truth',async()=>{
 const env={AI:{run:async()=>({response:'Reference only; not a diagnosis.'})}};
 const out=await worker.fetch(new Request('https://mopec.example/api/focus/health'),env);
 const d=await out.json();
 assert.equal(d.validated_clinical_model,false);
 assert.equal(d.calibrated_confidence_available,false);
 assert.equal(d.training_service_connected,false);
 assert.equal(d.rag_service_connected,false);
});


test('Focused image-aware Clippy withholds unsupported dimensions and tactile claims',async()=>{
 const fakeImage='data:image/jpeg;base64,'+Buffer.from('public-synthetic-image').toString('base64');
 const msg=[
   'Visible findings:',
   '- Reddish-brown irregular gross specimen surface',
   '- Specimen length approximately 11 cm',
   '- Cysts filled with clear fluid',
   '- Translucent fluid-filled cysts are visible',
   '- This is a benign or malignant process',
   '- Solid tissue areas are firm',
   '- Areas of necrosis present',
   'Review before diagnosis'
 ].join('\n');
 const env={AI:{run:async()=>({response:msg})}};
 const resp=await worker.fetch(post('/api/focus/ask-fast',{
  question:'Describe visible features in this research image',
  source:'Gross specimen photograph, source label: Kidney',
  image:fakeImage
 }),env);
 const j=await resp.json();
 assert.equal(resp.status,200);
 assert.equal(j.type,'review_needed');
 assert.match(j.answer,/Reviewer warning/);
 assert.match(j.answer,/Reddish-brown irregular/);
 assert.doesNotMatch(j.answer,/\b11 cm\b/);
 assert.doesNotMatch(j.answer,/filled with clear fluid/);
 assert.doesNotMatch(j.answer,/fluid-filled cysts/);
 assert.doesNotMatch(j.answer,/benign or malignant process/);
 assert.doesNotMatch(j.answer,/areas are firm/);
 assert.doesNotMatch(j.answer,/necrosis present/);
 assert.ok(j.removed_unsupported_claim_categories.includes('physical_dimensions'));
});
