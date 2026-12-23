import { bakeGeography, geography, riverLevel } from '../game/biomes/geography.js';
import { mulberry32, makeSimplex2D } from '../world/noise.js';

export const W = 76, H = 251, STEP = 4, N = W * H;
export const X = id => id % W, Y = id => Math.floor(id / W);
const dist = (a,b) => Math.hypot(X(a)-X(b),Y(a)-Y(b));
const dirs = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
export const defaults = {seed: 76, density: 28, bends: 45, extra: 7, ends: 4, hard: 45};
export const profiles = [
  {name:'Грунтовая', color:'#ffc76d', width:[3.5,5], slope:.70, depth:.70, wet:3, forest:1.2, turn:1},
  {name:'Лесовозная', color:'#e4875e', width:[2.5,4], slope:.85, depth:.95, wet:1, forest:.2, turn:1},
  {name:'Техническая', color:'#c4a1ff', width:[2,3], slope:1.35, depth:1, wet:.6, forest:.4, turn:2},
  {name:'Заброшенная', color:'#b6dc8b', width:[2,3.5], slope:1, depth:1, wet:.3, forest:.15, turn:2}
];
export function terrain(seed) {
  const [h,wet,forest,valley,depth,gx,gy] = Array.from({length:7},()=>new Float32Array(N));
  let old=-1, sample;
  for(let y=0;y<H;y++){
    const chunk=Math.floor(y*STEP/60);
    if(chunk!==old){sample=geography(bakeGeography(seed,chunk));old=chunk;}
    for(let x=0;x<W;x++){
      const i=y*W+x, a=x*STEP-150,b=30-y*STEP+chunk*60;
      h[i]=sample(a,b); wet[i]=sample(a,b,1); forest[i]=sample(a,b,2);
      valley[i]=sample(a,b,3); depth[i]=Math.max(0,riverLevel-h[i]);
    }
  }
  for(let i=0;i<N;i++){
    gx[i]=(h[X(i)<W-1?i+1:i]-h[X(i)?i-1:i])/(X(i)===0||X(i)===W-1?STEP:2*STEP);
    gy[i]=(h[Y(i)<H-1?i+W:i]-h[Y(i)?i-W:i])/(Y(i)===0||Y(i)===H-1?STEP:2*STEP);
  }
  return {h,wet,forest,valley,depth,gx,gy};
}
function landmark(t,i){
  const relief=(t.h[i+W] + t.h[i-W] - 2*t.h[i]) || 0;
  const across=(t.h[i+1]+t.h[i-1]-2*t.h[i]) || 0;
  if(t.depth[i]>0) return 'Брод';
  if(t.valley[i]>.85) return 'Берег';
  if(t.wet[i]>.72 && t.h[i]<7) return 'Низина';
  if(relief*across<-.012) return 'Перевал';
  if(t.h[i]>10 && relief+across<-.12) return 'Вершина';
  if(t.valley[i]>.5) return 'Долина';
  return t.forest[i]>.52?'Лес':'Поляна';
}
function landmarks(t,o,rng){
  const points=[], bands=Math.ceil(o.density/3);
  for(let row=0;row<bands;row++){
    const count=Math.min(3,o.density-points.length);
    for(let col=0;col<count;col++){
      const side=(row===0 && col===0)?'north':(row===bands-1 && col===count-1)?'south':
        (row===Math.floor(bands/3)&&col===0)?'west':(row===Math.floor(2*bands/3)&&col===count-1)?'east':'';
      let best=-Infinity, id;
      for(let j=0;j<24;j++){
        let x=Math.round((col+.12+.76*rng())*(W-1)/count);
        let y=Math.round((row+.12+.76*rng())*(H-1)/bands);
        if(side==='north')y=0;if(side==='south')y=H-1;
        if(side==='west')x=0;if(side==='east')x=W-1;
        const i=y*W+x, kind=landmark(t,i);
        const score=rng() + (['Вершина','Перевал','Брод','Берег'].includes(kind)?.45:0)
          -2*Math.hypot(t.gx[i],t.gy[i])-3*Math.max(0,t.depth[i]-.35);
        if(score>best){best=score;id=i;}
      }
      points.push({id,kind:landmark(t,id),exit:!!side});
    }
  }
  return points;
}
function connections(points,o,rng){
  const pairs=[], parent=points.map((_,i)=>i), tree=[], extra=[], adj=points.map(()=>[]);
  const root=i=>{while(i!==parent[i])i=parent[i];return i;};
  for(let b=1;b<points.length;b++)for(let a=0;a<b;a++){
    const d=dist(points[a].id,points[b].id);
    pairs.push({a,b,d,rank:d*(.88+.24*rng())});
  }
  pairs.sort((u,v)=>u.rank-v.rank);
  const add=e=>{adj[e.a].push(e.b);adj[e.b].push(e.a);};
  for(const e of pairs){
    const a=root(e.a),b=root(e.b);
    if(a===b)continue;
    parent[a]=b; tree.push(e);add(e);
  }
  const leaves=new Set(adj.flatMap((v,i)=>v.length===1?[i]:[]).sort((a,b)=>Number(points[a].exit)-Number(points[b].exit)).slice(0,o.ends));
  for(const e of pairs){
    if(extra.length>=o.extra)break;
    if(leaves.has(e.a)||leaves.has(e.b)||adj[e.a].includes(e.b)||Math.max(adj[e.a].length,adj[e.b].length)>=4)continue;
    if(e.d>55)continue;
    extra.push(e);add(e);
  }
  return [...tree,...extra];
}
class Heap {
  items=[];
  push(entry){
    const a=this.items;let i=a.length;a.push(entry);
    while(i){const p=(i-1)>>1;if(a[p][0]<=entry[0])break;a[i]=a[p];i=p;}a[i]=entry;
  }
  pop(){
    const a=this.items,top=a[0],last=a.pop();if(!a.length)return top;
    let i=0;
    while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1][0]<a[j][0])j++;
      if(a[j][0]>=last[0])break;a[i]=a[j];i=j;}a[i]=last;return top;
  }
}
const key=(a,b)=>Math.min(a,b)*N+Math.max(a,b);
function search(t,start,end,p,network,noise,bends){
  const cost=new Float64Array(N).fill(Infinity), prev=new Int32Array(N).fill(-1), dir=new Int8Array(N).fill(-1);
  const heap=new Heap();cost[start]=0;heap.push([dist(start,end),start,0]);
  for(let visits=0;heap.items.length&&visits<18000;visits++){
    const [,i,g]=heap.pop();if(g!==cost[i])continue;
    if(i===end){const path=[];for(let j=i;j!==-1;j=prev[j])path.push(j);return path.reverse();}
    for(let d=0;d<8;d++){
      const [dx,dy]=dirs[d],x=X(i)+dx,y=Y(i)+dy;
      if(x<0||x>=W||y<0||y>=H)continue;
      const j=y*W+x,len=dx&&dy?Math.SQRT2:1;
      const turn=dir[i]<0?0:Math.min(Math.abs(dir[i]-d),8-Math.abs(dir[i]-d));
      const along=Math.abs(t.h[j]-t.h[i])/(STEP*len),cross=Math.abs(t.gx[j]*dy-t.gy[j]*dx)/len;
      if(turn>p.turn||along>p.slope||cross>p.slope||t.depth[j]>p.depth)continue;
      if(dx&&dy&&network.edges.has(key(i+dx,i+dy*W)))continue;
      const overlap=network.edges.has(key(i,j))?15:network.deg[j]?2:0;
      const step=len*(1+along*3/p.slope+cross*2/p.slope+p.wet*(t.depth[j]*3+Math.max(0,t.wet[j]-.55))
        +p.forest*t.forest[j]+overlap+bends*noise[j])+turn*.5;
      const next=g+step;if(next>=cost[j])continue;
      cost[j]=next;prev[j]=i;dir[j]=d;heap.push([next+dist(j,end),j,next]);
    }
  }
}
export function generate(t,o){
  const rng=mulberry32(o.seed), points=landmarks(t,o,rng), roads=[],edges=new Set(),deg=new Uint8Array(N);
  const field=makeSimplex2D(o.seed^371),noise=Float32Array.from({length:N},(_,i)=>1+field(X(i)/9,Y(i)/9));
  let failed=0;
  for(const e of connections(points,o,rng)){
    const type=rng()*100<o.hard?(rng()<.55?2:3):(rng()<.55?0:1),p=profiles[type];
    const path=search(t,points[e.a].id,points[e.b].id,p,{edges,deg},noise,o.bends/22);
    if(!path){failed++;continue;}
    const width=p.width[0]+rng()*(p.width[1]-p.width[0]);
    roads.push({path,type,width});
    for(let k=1;k<path.length;k++){
      const a=path[k-1],b=path[k],id=key(a,b);
      if(!edges.has(id)){edges.add(id);deg[a]++;deg[b]++;}
    }
  }
  // Round isolated bends inside their surveyed cell. Junctions and shared segments stay anchored.
  for(const r of roads){
    r.line=[];const p=profiles[r.type];
    r.path.forEach((id,k)=>{
      const a=r.path[k-1],b=r.path[k+1],x=X(id),y=Y(id);
      if(a===undefined||b===undefined||deg[id]!==2){r.line.push([x,y]);return;}
      const trim=.42, d1=dist(a,id),d2=dist(id,b);
      const ax=x+(X(a)-x)*trim/d1,ay=y+(Y(a)-y)*trim/d1;
      const bx=x+(X(b)-x)*trim/d2,by=y+(Y(b)-y)*trim/d2;
      const curve=[0,.5,1].map(u=>[(1-u)**2*ax+2*u*(1-u)*x+u*u*bx,(1-u)**2*ay+2*u*(1-u)*y+u*u*by]);
      if(curve.every(([cx,cy])=>{const i=Math.round(cy)*W+Math.round(cx);return t.depth[i]<=p.depth&&Math.hypot(t.gx[i],t.gy[i])<=p.slope;}))r.line.push(...curve);
      else r.line.push([x,y]);
    });
  }
  const parent=new Int32Array(N);for(let i=0;i<N;i++)parent[i]=i;
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  let length=0;
  for(const e of edges){const a=Math.floor(e/N),b=e%N;parent[root(a)]=root(b);length+=STEP*dist(a,b);}
  const nodes=Array.from(deg.keys()).filter(i=>deg[i]),components=new Set([...nodes,...points.map(p=>p.id)].map(root)).size;
  const isolated=points.filter(p=>!deg[p.id]).length;
  return {points,roads,junctions:nodes.filter(i=>deg[i]>=3),stats:{roads:roads.length,length:Math.round(length),
    forks:nodes.filter(i=>deg[i]>=3).length,loops:edges.size-nodes.length-isolated+components,
    ends:nodes.filter(i=>deg[i]===1&&!points.some(p=>p.exit&&p.id===i)).length,components,failed}};
}
