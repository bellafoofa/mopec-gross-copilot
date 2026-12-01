import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const host='https://mopec-gross-copilot.example.workers.dev';
const image='data:image/jpeg;base64,/9j/AA==';
const env=()=>({AI:{run:async(model,input)=>({
  response: input.messages[0].content.includes('gross pathology research image')
  ? JSON.stringify({organ_hypothesis:'Kidney',morphology:'Visible gross cut surface; research fixture only',quality_flags:[],possible_considerations:[],candidates:[],suggested_next_review:'PA verification'})
  : 'An exploratory research response, not a medical diagnosis.'
})}});

test('v19 Qwen health is isolated from legacy model routing',async()=>{
  const e=env();
  const newRes=await worker.fetch(new Request(host+'/api/v19/health'),e);
  const oldRes=await worker.fetch(new Request(host+'/api/health'),e);
  const v19=await newRes.json(), old=await oldRes.json();
  assert.equal(v19.configured,true);
  assert.equal(v19.model,'@cf/qwen/qwen3.8-27b');
  assert.equal(old.model,'@cf/mistralai/mistral-small-3.1-24b-instruct');
  assert.equal(v19.validated_clinical_model,false);
});

test('v19 only allows expected research endpoints',async()=>{
  const bad=await worker.fetch(new Request(host+'/api/v19/invalid'),env());
  assert.equal(bad.status,404);
});

test('v19 image analysis uses Qwen without exposing browser keys',async()=>{
  let requested='';
  const e={AI:{run:async(model,payload)=>{
    requested=model;
    return {response:JSON.stringify({
      organ_hypothesis:'Kidney', morphology:'Synthetic gross kidney example',
      quality_flags:[],possible_considerations:[],candidates:[],suggested_next_review:'Verify reference image'
    })};
  }}};
  const res=await worker.fetch(new Request(host+'/api/v19/vision',{
    method:'POST',headers:{Origin:host,'Content-Type':'application/json'},
    body:JSON.stringify({image,source:'Public kidney research image'})
  }),e);
  const payload=await res.json();
  assert.equal(res.status,200);
  assert.equal(requested,'@cf/qwen/qwen3.8-27b');
  assert.equal(payload.model,requested);
  assert.equal(payload.status,'preliminary');
  assert.equal(payload.confidence,'Not calibrated');
});

test('v19 API refuses cross-origin model requests',async()=>{
  const e=env();
  const res=await worker.fetch(new Request(host+'/api/v19/vision',{
    method:'POST',headers:{Origin:'https://not-the-same-origin.example','Content-Type':'application/json'},
    body:JSON.stringify({image,source:'kidney'})
  }),e);
  assert.equal(res.status,403);
});

test('v19 reports unavailable model without pretending it ran',async()=>{
  const res=await worker.fetch(new Request(host+'/api/v19/health'),{});
  const d=await res.json();
  assert.equal(d.configured,false);
  assert.equal(d.validated_clinical_model,false);
});
