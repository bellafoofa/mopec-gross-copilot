import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const b=readFileSync('docs/insight-base.js','utf8'),e=readFileSync('docs/insight-extra.js','utf8'),h=readFileSync('docs/insight.html','utf8'),w=readFileSync('src/worker.js','utf8'),g=readFileSync('functions/guides.js','utf8');
const between=(s,a,z)=>{const i=s.indexOf(a),j=s.indexOf(z,i);assert.ok(i>=0&&j>i);return s.slice(i,j);};
const clean=w.replace(/^import[^\n]+\n/gm,'').replace(/export default /g,'const __default__ = ').replace(/export (?=(async )?function|const |class )/g,'');
const worker=new Function('GUIDES','Response','Headers','fetch',clean+';return {detectGross,checkGrossCrops,ask,regionScope};')(new Function(g.replace('export const','const')+';return GUIDES;')(),{json:(data,opts)=>({data,status:opts.status})},class{},async()=>{throw Error('unexpected network');});
const req=body=>({method:'POST',url:'https://example.test/api/insight/detect',headers:{get:()=>null},text:async()=>JSON.stringify(body)}),image='data:image/jpeg;base64,AAAA';
test('2.9 syntax and static controls',()=>{
 new Function(b);new Function(e);new Function(clean);
 const ids=[...h.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 const missing=[...new Set([...b.matchAll(/\$\('([^']+)'\)/g),...e.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]))].filter(x=>!h.includes('id="'+x+'"')&&!b.includes('id="'+x+'"')&&!e.includes('id="'+x+'"'));assert.deepEqual(missing,[]);
});
test('region identifiers survive order, rename, supersession and trace',()=>{
 const state={regions:[{id:'a',source:'AI',label:'Rounded',status:'Pending',box:[0,0,100,100]},{id:'b',source:'AI',label:'Blue',status:'Pending',box:[500,0,100,100]},{id:'c',source:'AI',label:'Nodule',status:'Pending',box:[700,0,100,100]}],manual:[],measurements:[],selected:'a',naturalWidth:1000,naturalHeight:800};
 const f=new Function('state','analysisCurrent','geometryOK',between(b,'function ensureRegionNames(){','function activeContext(){')+';return {resolveRegion,regionBox,pointInContour};')(state,()=>true,({box})=>Array.isArray(box)&&box.length===4);
 assert.equal(f.resolveRegion('what is specifically "AI 3"',true).region.id,'c');
 state.regions[2].label='Renamed';state.regions.reverse();
 assert.equal(f.resolveRegion('what is AI 3?',true).region.label,'Renamed');
 assert.equal(f.resolveRegion('what is this region?',true).region.id,'a');
 state.regionContextId='c';assert.equal(f.resolveRegion('whole specimen?',true).region,null);assert.equal(f.resolveRegion('what is AI 1?',true).region.id,'a');
 state.regions.find(x=>x.id==='c').status='Superseded';assert.ok(f.resolveRegion('what is AI 3?',true).error);assert.equal(f.resolveRegion('AI 1 and AI 2?',true).regions.length,2);assert.ok(f.resolveRegion('AI 1?',false).error);
 state.manual.push({id:'trace',display_id:'AI 3',status:'Pending',points:[{x:100,y:100},{x:200,y:100},{x:200,y:200},{x:100,y:200}],derived_from:'c'});
 assert.equal(f.resolveRegion('AI 3?',true).region.id,'trace');assert.deepEqual(f.regionBox(state.manual[0]),[100,125,100,125]);assert.equal(f.pointInContour({x:150,y:150},state.manual[0].points),true);
});
test('whole-specimen shape excluded from single-region results, crop scope and targeted search',async()=>{
 const broad={x_min:.1,y_min:.01,x_max:.47,y_max:.96},valid={x_min:.5,y_min:.3,x_max:.65,y_max:.45};let calls=0;
 const env={AI:{run:async()=>{calls++;return {objects:[broad,valid]};}}};
 const r=await worker.detectGross(req({image}),env);assert.equal(r.status,200);assert.equal(r.data.scope_excluded.length,3);assert.equal(r.data.candidates.length,3);
 calls=0;const t=await worker.detectGross(req({image,target_id:'rounded'}),env);assert.equal(calls,1);assert.equal(t.data.candidates.length,1);
 const bad=await worker.detectGross(req({image,target_id:'invalid'}),env);assert.equal(bad.status,400);
 const c=await worker.checkGrossCrops(req({crops:[{id:'D1',target_id:'rounded',image}]}),{AI:{run:async()=>({answer:'DISTRIBUTED'})}});assert.equal(c.data.checks[0].check,'distributed');
});
test('assistant provider receives typed identifier and cropped-image context',async()=>{
 let payload;const r=await worker.ask(req({image,source:'Organ hint only: kidney',question:'What is AI 3?',region_context:{box:[500,300,150,150],label:'Blue-gray region',display_id:'AI 3',status:'Pending'}}),{CLIPPY_PROVIDER:'cloudflare',AI:{run:async(_,p)=>{payload=p;return {response:'The rounded appearance is compatible with a cystic structure.'};}}},undefined,{focused:true});
 assert.equal(r.status,200);assert.ok(JSON.stringify(payload).includes('region identifier: AI 3'));assert.ok(JSON.stringify(payload).includes('crop of the selected region'));
});
test('four overlapping tile geometry maps back to original image',()=>{
 const f=new Function(between(b,'function splitRegionTiles','function tileCrop')+';return {splitRegionTiles,mapTileBox};')();const tiles=f.splitRegionTiles([100,50,400,800]);assert.equal(tiles.length,4);assert.deepEqual(f.mapTileBox(tiles[0],[100,200,500,500]),[124,146,120,240]);
});
test('binary mask round-trip preserves selected pixels',()=>{
 const pixels=new Uint8ClampedArray(48);[0,1,4,5,6,11].forEach(i=>pixels[i*4+3]=255);
 const mask=new Function('mask','maskWidth','maskHeight',between(e,'function encodeWorkingMask(){','let previewRecord=')+';return encodeWorkingMask();')({getContext:()=>({getImageData:()=>({data:pixels})})},4,3);assert.deepEqual(mask.runs,[0,2,4,3,11,1]);
 let decoded;new Function('maskWidth','maskHeight','canvas','record',between(e,'function paintRecord(canvas,record){','function decodeWorkingMask(record)')+';paintRecord(canvas,record);')(4,3,{getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(48)}),putImageData:x=>decoded=x.data})},mask);assert.equal([...decoded].filter((v,i)=>i%4===3&&v>70).length,6);
});
test('measurements use original pixel geometry and calibrated units only when confirmed',()=>{
 const state={mmPerPixel:.5,scaleVerified:false};const f=new Function('state',between(b,'function labelMeasure(m){','function point(e)')+';return labelMeasure;')(state);const m={a:{x:0,y:0},b:{x:3,y:4}};
 assert.equal(f(m),'5 px (uncalibrated)');state.scaleVerified=true;assert.equal(f(m),'2.50 mm (manual calibration)');
});
