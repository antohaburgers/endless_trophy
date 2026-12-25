// The same half-metre triangles feed Rapier, fluid sampling and rendering.
// A negative signed depth means dry land. Clip each triangle at depth zero.
const stride=121;
export function bakeBasins(plan,vertices) {
 const levels=new Float32Array(101*stride), kinds=new Uint8Array(levels.length);
 const points=[], colors=[];
 for(const [left,right,front,back] of plan.waterBounds){
  for(let i=Math.max(0,Math.ceil(50+2*left));i<=Math.min(100,50+2*right);i++)
  for(let j=Math.max(0,Math.ceil(60-2*back));j<=Math.min(120,60-2*front);j++){
  const k=i*stride+j,x=vertices[k*3],z=vertices[k*3+2];
  const w=plan.technicalWaterAt(x,z,vertices[k*3+1]);
  if(!w)continue;
  levels[k]=w.level;
  kinds[k]=w.kind==='bog'?1:w.kind==='ford'?2:3;
 }
 }
 const height=k=>vertices[k*3+1];
 const palette=[null,[.156,.245,.068],[.059,.275,.238],[.236,.134,.061]];
 function triangle(a,b,c){
  const k=kinds[a]?a:kinds[b]?b:c;
  if(!kinds[k])return;
  const y=levels[k], tint=palette[kinds[k]], poly=[];
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const d=y-height(u), e=y-height(v);
   if(d>0)poly.push([vertices[3*u],vertices[3*u+2],d]);
   if((d>0)!==(e>0)){
    const t=d/(d-e);
    poly.push([vertices[3*u]+t*(vertices[3*v]-vertices[3*u]),vertices[3*u+2]+t*(vertices[3*v+2]-vertices[3*u+2]),0]);
   }
  }
  for(let i=2;i<poly.length;i++)for(const [x,z,d] of [poly[0],poly[i-1],poly[i]]){
   points.push(x,y,z);
   const shade=1.16-Math.min(.62,d*1.6);
   colors.push(tint[0]*shade,tint[1]*shade,tint[2]*shade);
  }
 }
 for(let i=0;i<100;i++)for(let j=0;j<120;j++){
  const a=i*stride+j;
  if(kinds[a]||kinds[a+121]||kinds[a+1])triangle(a,a+121,a+1);
  if(kinds[a+121]||kinds[a+122]||kinds[a+1])triangle(a+121,a+122,a+1);
 }
 return {levels,kinds,points:new Float32Array(points),colors:new Float32Array(colors)};
}
export function attachBasins(plan,vertices,{levels,kinds}){
 plan.technicalWaterAt=(x,z)=>{
  if(Math.abs(x)>25||Math.abs(z)>30)return null;
  const u=(x+25)*2,v=(30-z)*2,i=Math.min(99,Math.floor(u)),j=Math.min(119,Math.floor(v));
  let a=i*stride+j,s=u-i,t=v-j,step=1;
  if(s+t>1){a+=122;s=1-s;t=1-t;step=-1;}
  const b=a+121*step,c=a+step,k=kinds[a]?a:kinds[b]?b:c;
  if(!kinds[k])return null;
  const level=levels[k],depth=level-((1-s-t)*vertices[3*a+1]+s*vertices[3*b+1]+t*vertices[3*c+1]);
  if(depth<=0)return null;
  const kind=kinds[k]===1?'bog':kinds[k]===2?'ford':'puddle';
  return {kind,depth,level,flow:kind==='ford'?plan.flowAt(x,z):0};
 };
}
// Priority flood over the complete basin, including the other side of a chunk
// boundary. The minimum spill elevation caps the authored fill level.
export function spillMap(stage,pools,height,source){
 const l=Math.floor(2*Math.min(...pools.map(p=>p.x-p.rxBound*1.35)))-2;
 const r=Math.ceil(2*Math.max(...pools.map(p=>p.x+p.rxBound*1.35)))+2;
 const start=stage.start*2,rows=stage.metres*2+1;
 const size=(r-l+1)*rows, floor=new Float32Array(size), seen=new Uint8Array(size);
 const cap=new Float32Array(size),filled=new Float32Array(size);
 const heap=[],neighbors=[1,-1,rows,-rows,rows-1,1-rows];
 function push(k,y){
  filled[k]=y;seen[k]=1;
  let i=heap.length;
  while(i>0){
   const parent=(i-1)>>1;
   if(filled[heap[parent]]<=y)break;
   heap[i]=heap[parent];i=parent;
  }
  heap[i]=k;
 }
 for(let i=l;i<=r;i++)for(let j=0;j<rows;j++){
  const k=(i-l)*rows+j,x=i/2,t=(start+j)/2;
  const h=floor[k]=Math.fround(height(x,t));
  cap[k]=source(x,t,h)?.level??-Infinity;
  if(cap[k]<=h||i===l||i===r||!j||j===rows-1)push(k,h);
 }
 while(heap.length){
  const k=heap[0],last=heap.pop();
  if(heap.length){
   let i=0;
   while(2*i+1<heap.length){
    let child=2*i+1;
    if(child+1<heap.length&&filled[heap[child+1]]<filled[heap[child]])child++;
    if(filled[heap[child]]>=filled[last])break;
    heap[i]=heap[child];i=child;
   }
   heap[i]=last;
  }
  for(const delta of neighbors){
   const q=k+delta;
   if(seen[q]!==0)continue;
   push(q,Math.max(floor[q],filled[k]));
  }
 }
 return (x,t)=>filled[(Math.round(x*2)-l)*rows+Math.round(t*2)-start];
}
