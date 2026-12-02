/* Pixel-derived gross-image proposals. No trained model, diagnosis, or calibrated score. */
(function(root){
'use strict';
function propose(rgba,w,h){
 if(!rgba||rgba.length!==w*h*4||w<32||h<32||w*h>400000)return {status:'unsupported',candidates:[],reason:'Unsupported pixel dimensions'};
 const n=w*h, lum=new Float32Array(n),fg=new Uint8Array(n),hist=new Map(),border=[];
 const color=i=>[rgba[4*i],rgba[4*i+1],rgba[4*i+2]];
 const dist=(i,c)=>Math.hypot(rgba[4*i]-c[0],rgba[4*i+1]-c[1],rgba[4*i+2]-c[2]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;lum[i]=.299*rgba[4*i]+.587*rgba[4*i+1]+.114*rgba[4*i+2];if(x<3||y<3||x>=w-3||y>=h-3){border.push(i);const c=color(i),k=c.map(v=>Math.floor(v/32)).join(',');const a=hist.get(k)||[0,0,0,0];a[0]++;a[1]+=c[0];a[2]+=c[1];a[3]+=c[2];hist.set(k,a);}}
 const best=[...hist.values()].sort((a,b)=>b[0]-a[0])[0];const bg=best.slice(1).map(x=>x/best[0]);
 if(border.filter(i=>dist(i,bg)<65).length/border.length<.60)return {status:'unsupported',candidates:[],reason:'No sufficiently uniform image border; local fallback withheld'};
 for(let i=0;i<n;i++)fg[i]=dist(i,bg)>75?1:0;
 function components(mask){const seen=new Uint8Array(n),queue=new Int32Array(n),out=[];for(let i=0;i<n;i++){if(!mask[i]||seen[i])continue;let a=0,b=1,x0=w,y0=h,x1=0,y1=0,sum=0;queue[0]=i;seen[i]=1;while(a<b){const p=queue[a++],x=p%w,y=(p/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);sum+=lum[p];for(const q of [x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1])if(q>=0&&mask[q]&&!seen[q]){seen[q]=1;queue[b++]=q;}}out.push({x0,y0,x1,y1,count:b,mean:sum/b,pixels:Array.from(queue.subarray(0,b))});}return out;}
 const tissue=new Uint8Array(n);const main=components(fg).filter(c=>c.count>n*.025&&c.x1-c.x0>w*.12&&c.y1-c.y0>h*.15);
 if(!main.length)return {status:'empty',candidates:[],reason:'No sufficiently large foreground tissue-like area'};
 for(const c of main)for(const i of c.pixels)tissue[i]=1;
 const vals=[];for(let i=0;i<n;i++)if(tissue[i])vals.push(lum[i]);vals.sort((a,b)=>a-b);const med=vals[Math.floor(vals.length*.5)];
 const stride=w+1, integral=new Float64Array((w+1)*(h+1)),counts=new Uint32Array(integral.length);
 for(let y=1;y<=h;y++){let s=0,c=0;for(let x=1;x<=w;x++){const i=(y-1)*w+x-1;s+=lum[i]*tissue[i];c+=tissue[i];const p=y*stride+x;integral[p]=integral[p-stride]+s;counts[p]=counts[p-stride]+c;}}
 function mean(x,y,r){const l=Math.max(0,x-r),t=Math.max(0,y-r),rr=Math.min(w,x+r+1),b=Math.min(h,y+r+1);const a=t*stride+l,c=t*stride+rr,d=b*stride+l,e=b*stride+rr;return (integral[e]-integral[c]-integral[d]+integral[a])/(counts[e]-counts[c]-counts[d]+counts[a]||1);}
 const candidates=[];const rad=Math.max(9,Math.round(Math.min(w,h)*.085));
 for(const kind of ['dark','pale']){const mask=new Uint8Array(n);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(!tissue[i])continue;const l=lum[i],m=mean(x,y,rad),r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2];if(kind==='dark'?l<Math.min(125,med-10)&&m-l>8:l>Math.max(155,med+32)&&l-m>14&&Math.max(r,g,b)-Math.min(r,g,b)<90&&l<239)mask[i]=1;}
 const smooth=new Uint8Array(n);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(!tissue[i])continue;let k=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)k+=mask[i+dy*w+dx];smooth[i]=k>=5?1:0;}
 for(const c of components(smooth)){const bw=c.x1-c.x0+1,bh=c.y1-c.y0+1,area=bw*bh,fill=c.count/area;if(c.count<Math.max(18,n*.00045)||area>n*.065||Math.min(bw,bh)<6||Math.max(bw/bh,bh/bw)>3.3||fill<.36)continue;const pad=2,x0=Math.max(0,c.x0-pad),y0=Math.max(0,c.y0-pad),x1=Math.min(w,c.x1+1+pad),y1=Math.min(h,c.y1+1+pad);candidates.push({target_id:kind==='dark'?'local_dark':'local_pale',label:kind==='dark'?'Dark contrast region':'Pale contrast region',box:[x0/w*1000,y0/h*1000,(x1-x0)/w*1000,(y1-y0)/h*1000],confidence:null,review_tier:'uncertain',crop_check:'not_checked',model:'Local pixel contrast v1',rationale:'Pixel-derived contrast candidate; not a tissue classification. Inspect the original photograph.',rank:c.count*fill});}}
 candidates.sort((a,b)=>b.rank-a.rank);return {status:candidates.length?'preliminary':'empty',reason:candidates.length?'Unvalidated contrast regions; no disease or anatomy inferred':'No isolated contrast component passed the local screen',candidates:candidates.slice(0,12).map(({rank,...x},i)=>({...x,id:'L'+(i+1)}))};
}
root.MopecLocalizer={propose};
})(typeof globalThis!=='undefined'?globalThis:this);
