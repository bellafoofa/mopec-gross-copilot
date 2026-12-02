import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {ask} from '../src/worker.js';

const source=readFileSync(new URL('../docs/insight-base.js',import.meta.url),'utf8');
function extract(start,end){const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b);}
function fixture(){
 const a={id:'a',display_id:'AI 6',label:'Rounded cyst-like region',box:[500,300,150,180],status:'Pending'};
 const b={id:'b',display_id:'AI 11',label:'Dark rounded region',box:[700,400,100,100],status:'Accepted'};
 const state={regions:[a,b],manual:[],chatHistory:[]};
 const api=vm.runInNewContext(extract('function resolveRegion(','function syncRegionChip(')+extract('function comparisonRecords(','function encodeComparison(')+'\n({resolveRegion,comparisonEvidence})',{
 state,availableRegions:()=>state.regions.filter(r=>r.status!=='Rejected'&&r.status!=='Superseded'),geometryOK:({box})=>Array.isArray(box)&&box.length===4,regionBox:r=>r.box,ensureRegionNames:()=>{},regionName:r=>r.display_id,regionSpatialInfo:()=> 'middle right of photograph',regionExtent:r=>r.box.slice(2).join(' × ')+' px box',regionMeasurements:()=>[],labelMeasure:()=> ''
 });
 return {a,b,state,...api};
}
test('Insight screenshot regression: compare AI 6 to AI 11',()=>{const x=fixture();assert.equal(x.resolveRegion('compare ai 6 to ai 11',true).regions.length,2);assert.equal(x.resolveRegion('what is AI 6',true).region,x.a);});
test('comparison follow-up retains both active IDs; whole image overrides',()=>{const x=fixture();x.state.chatHistory=[{region_ids:['a','b']}];assert.equal(x.resolveRegion('what can you tell me then',true).regions.length,2);assert.equal(x.resolveRegion('describe the whole image',true).whole,true);});
test('missing and rejected region IDs are not silently substituted',()=>{const x=fixture();assert.ok(x.resolveRegion('compare AI 6 to AI 99',true).error);x.b.status='Rejected';assert.ok(x.resolveRegion('compare AI 6 to AI 11',true).error);});
test('local fallback states recorded box difference without claiming lesion dimensions',()=>{const x=fixture();const answer=x.comparisonEvidence([x.a,x.b]);assert.match(answer,/AI 6 has a larger annotation footprint than AI 11/);assert.match(answer,/not lesion diameter/);assert.match(answer,/No current linked measurement/);});
test('worker sends labeled comparison context to vision provider',async()=>{
 let seen;
 const env={CLIPPY_PROVIDER:'cloudflare',AI:{run:async(_model,args)=>{seen=args;return {response:'AI 6 appears gray; AI 11 appears darker red. Both appear rounded.'};}}};
 const request=new Request('https://example.com/api/insight/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'Compare AI 6 to AI 11',source:'Kidney',image:'data:image/jpeg;base64,AAAA',comparison_regions:[{display_id:'AI 6',label:'Rounded region'},{display_id:'AI 11',label:'Dark region'}]})});
 const result=await ask(request,env,fetch,{focused:true});assert.equal(result.status,200);const prompt=seen.messages[1].content[0].text;assert.match(prompt,/labeled contact sheet/);assert.match(prompt,/AI 6, AI 11/);assert.match(prompt,/do not infer relative size/);assert.match((await result.json()).answer,/AI 6/);
});
