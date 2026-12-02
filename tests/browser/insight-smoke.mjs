import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('docs');let mode='success',comparisons=0;
const specimen='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#162daa"/><ellipse cx="320" cy="240" rx="200" ry="170" fill="#bc5f41"/><circle cx="260" cy="200" r="34" fill="#412420"/><circle cx="370" cy="280" r="26" fill="#cac7a9"/></svg>';
const candidates=[{id:'D1',target_id:'rounded',label:'Rounded cyst-like region',box:[350,342,116,154]},{id:'D2',target_id:'red',label:'Dark red tissue region',box:[534,525,91,121]}];
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');const json=(x,code=200)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(x));};
 if(u.pathname==='/api/catalog')return json([{id:'kidney-cysts',name:'Synthetic kidney test',organ:'Kidney',origin:'Test fixture',license:'Synthetic'}]);
 if(u.pathname==='/api/specimen'){res.writeHead(200,{'Content-Type':'image/svg+xml'});return res.end(specimen);}
 if(u.pathname==='/api/insight/detect'){if(mode==='failure')return json({error:'Simulated outage'},503);return json({status:'preliminary',model:'Mock native detector',candidates:mode==='empty'?[]:candidates,searches:[],scope_excluded:[],review_budget_excluded:0});}
 if(u.pathname==='/api/insight/interpret')return json({answer:'Synthetic visual assessment.',model:'Mock vision model',sources:[]});
 if(u.pathname==='/api/insight/ask'){let body='';for await(const c of req)body+=c;const data=JSON.parse(body);if(data.comparison_regions?.length===2&&data.image?.startsWith('data:image/jpeg'))comparisons++;return json({answer:'AI 1 and AI 2 have different visible appearances.',model:'Mock vision model',sources:[]});}
 if(u.pathname.startsWith('/api/'))return json({});
 const path=resolve(root,'.'+(u.pathname==='/'?'/insight.html':u.pathname));if(!path.startsWith(root+sep))return res.writeHead(403).end();
 try{const buf=await readFile(path);const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'});res.end(buf);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const errors=[];
const origin='http://127.0.0.1:'+server.address().port;
async function open(width=1440,height=900){const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto(origin+'/insight.html?demo=1');await page.waitForFunction(()=>document.getElementById('caseName')?.textContent.includes('Synthetic kidney test'));return page;}
const waitDone=p=>p.waitForFunction(()=>!window.MopecInsightBridge.state.working&&!!window.MopecInsightBridge.state.analysis);
try{
 const p=await open();await p.locator('#aiBtn').click();await waitDone(p);
 assert.equal(await p.evaluate(()=>window.MopecInsightBridge.availableRegions().length),2);
 assert.equal(await p.locator('#regionsList article.region').count(),2);
 await p.locator('#assistantTab').click();await p.locator('#chatInput').fill('compare AI 1 to AI 2');await p.locator('#sendBtn').click();await p.waitForFunction(()=>!window.MopecInsightBridge.state.chatBusy&&document.getElementById('chatMessages').textContent.includes('different visible appearances'));assert.equal(comparisons,1);
 assert.match(await p.locator('#chatMessages').innerText(),/different visible appearances/);
 mode='empty';await p.locator('#findingsTab').click();await p.locator('#rerunAnalysis').click();await waitDone(p);
 assert.equal(await p.evaluate(()=>window.MopecInsightBridge.availableRegions().length),2);
 assert.match(await p.locator('#statusText').innerText(),/previous proposals retained/);
 await p.close();
 mode='failure';const q=await open(1024,768);await q.locator('#aiBtn').click();await waitDone(q);
 const local=await q.evaluate(()=>({mode:window.MopecInsightBridge.state.analysis.localization_mode,regions:window.MopecInsightBridge.availableRegions().map(r=>({model:r.model,box:r.box}))}));
 assert.equal(local.mode,'local');assert.equal(local.regions.length,2);assert.ok(local.regions.every(r=>r.model==='Local pixel contrast v1'&&r.box.every(Number.isFinite)));
 assert.equal(await q.locator('#regionsList article.region').count(),2);assert.match(await q.locator('#statusText').innerText(),/pixel proposals/);
 await q.close();assert.deepEqual(errors,[]);console.log('Browser smoke passed: desktop cloud proposals, actual comparison payload, empty rerun retention, tablet fallback overlays, no page exceptions.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
