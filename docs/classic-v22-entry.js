/* Classic v21 enhancement: REAL Mopec source/feature modules; no fake images or simulated results. */
(()=>{'use strict';
const el=id=>document.getElementById(id), q=s=>document.querySelector(s);
function start(){
  if(!el('page-analysis')||document.body.classList.contains('classic-v21'))return;
  document.body.classList.add('classic-v21');
  document.title='Mopec · Capture & Analysis · Classic v21';
  const m=window.Mopec;
  if(!m){return;}
  const nav=q('.nav');
  if(nav){
    const d=document.createElement('details');d.className='classic-v21-reference';d.id='v21Reference';
    const s=document.createElement('summary');s.textContent='Reference';s.setAttribute('aria-label','Reference and research pages');
    const area=document.createElement('section');
    for(const n of ['guidance','library','models']){
      const b=nav.querySelector('[data-nav="'+n+'"]');
      if(b){b.classList.add('nav-ref-button');area.append(b);b.addEventListener('click',()=>d.open=false);}
    }
    d.append(s,area);
    nav.insertBefore(d,nav.querySelector('.nav-foot'));
    nav.querySelectorAll('h3').forEach((h,i)=>{if(i>0)h.hidden=true;});
  }
  const toolrow=q('#page-analysis .toolrow');
  if(toolrow){
    const rename={move:'Pan',brush:'Draw',measure:'Measure'};
    toolrow.querySelectorAll('[data-tool]').forEach(b=>{if(rename[b.dataset.tool])b.textContent=rename[b.dataset.tool];});
    const d=document.createElement('details');d.className='classic-v21-extra';d.id='v21More';
    const s=document.createElement('summary');s.textContent='More';
    const area=document.createElement('div');area.className='classic-v21-extra-items';
    for(const sel of ['[data-tool="erase"]','#resetView','#imageExport','#overlayToggle']){
      let b=toolrow.querySelector(sel);
      if(!b)continue;
      if(b.id==='overlayToggle')b=b.closest('label')||b;
      area.append(b);
    }
    d.append(s,area);
    const analyze=el('analyzeBtn');
    if(analyze)toolrow.insertBefore(d,analyze);else toolrow.append(d);
    toolrow.querySelectorAll('.separator').forEach(e=>e.hidden=true);
  }
  const results=q('#page-analysis .split-results');
  let disclosure=null;
  if(results){
    disclosure=document.createElement('details');disclosure.className='classic-v21-results';
    const sum=document.createElement('summary');
    sum.innerHTML='<span>Analysis details & image QC</span><span class="v21-hint" id="v21Hint">Not assessed</span>';
    disclosure.append(sum);
    results.parentNode.insertBefore(disclosure,results);
    disclosure.append(results);
    disclosure.addEventListener('toggle',()=>requestAnimationFrame(()=>m.resizeCanvas?.()));
  }
  const actions=q('.top-actions');
  if(actions){
    const badge=document.createElement('span');badge.className='v21-research';badge.textContent='LTU RESEARCH · NOT FOR DIAGNOSIS';
    actions.insertBefore(badge,el('modelStatus'));
  }
  const firstViewLoaded=()=>Boolean(m.S?.image);
  // The screenshot mock had a fabricated kidney illustration. Load a real PUBLIC
  // specimen photograph through the existing /api/catalog and /api/specimen endpoints.
  // Never silently replace failed network images with invented microscopy.
  if(!firstViewLoaded()&&!/\/practice(?:\.html)?$/.test(location.pathname)){
    let attempts=0;
    const timer=setInterval(async()=>{
      attempts++;
      if(firstViewLoaded()||m.S?.caseId){clearInterval(timer);return;}
      const catalog=m.S?.catalog;
      if(Array.isArray(catalog)&&catalog.length){
        clearInterval(timer);
        const renal=catalog.find(c=>c.id==='kidney-cysts')||catalog.find(c=>/kidney|renal/i.test(c.organ||''));
        if(renal){
          try{await m.loadSpecimen(renal);}catch(e){console.warn('Public specimen image unavailable',e);}
        }
        return;
      }
      if(attempts>=80)clearInterval(timer);
    },100);
  }
  // Accurate status text is read from existing running QC / inference; never fake success.
  const update=()=>{
    const f=el('findCount')?.textContent?.trim()||'—';
    const qc=el('qcStatus')?.textContent?.trim()||'QC not run';
    const h=el('v21Hint');if(h)h.textContent='AI: '+f+' · '+qc;
  };
  const obs=window.MutationObserver?new MutationObserver(update):null;
  for(const e of [el('findCount'),el('qcStatus')])if(e&&obs)obs.observe(e,{childList:true,characterData:true,subtree:true});
  update();
  el('analyzeBtn')?.addEventListener('click',()=>{if(disclosure)disclosure.open=true;});
  el('v14LocalQC')?.addEventListener('click',()=>{if(disclosure)disclosure.open=true;});
  window.addEventListener('mopec:analysis-complete',()=>{if(disclosure)disclosure.open=true;update();});
  document.addEventListener('pointerdown',e=>{
    for(const id of ['v21More','v21Reference']){
      const d=el(id);if(d?.open&&!d.contains(e.target))d.open=false;
    }
  });
  for(const b of document.querySelectorAll('.nav button[data-nav]')){
    const label=b.textContent.trim();if(label)b.setAttribute('title',label);
  }
  window.addEventListener('resize',()=>requestAnimationFrame(()=>m.resizeCanvas?.()));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(start),{once:true});else requestAnimationFrame(start);
})();