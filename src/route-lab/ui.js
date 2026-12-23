import {defaults,profiles,W,H,N,X,Y} from './network.js';
const el=id=>document.getElementById(id), canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const base=document.createElement('canvas');base.width=W;base.height=H;
const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
const controls=[['density','Плотность сети · точки',20,35],['bends','Извилистость',0,100],['extra','Дополнительные связи',0,12],['ends','Тупиковые ветви',0,8],['hard','Сложные маршруты, %',0,100]];
for(const [key,label,min,max] of controls){
 const l=document.createElement('label');l.innerHTML=label+'<output></output><input type="range">';
 const input=l.lastElementChild;Object.assign(input,{id:key,min,max});input.oninput=()=>l.querySelector('output').value=input.value;
 el('settings').append(l);
}
function reset(){for(const [key,value] of Object.entries(defaults)){el(key).value=value;el(key).oninput?.();}}
reset();
for(const p of profiles){const s=document.createElement('span');s.innerHTML='<i></i>'+p.name;s.firstChild.style.background=p.color;el('legend').append(s);}
let result,activeSeed,zoom=1,panX=0,panY=0,scale=1,ox=0,oy=0;
function run(seed){
 activeSeed=seed>>>0;el('seed').value=activeSeed;
 const options={seed:activeSeed};for(const [key] of controls)options[key]=+el(key).value;
 document.querySelectorAll('button').forEach(b=>b.disabled=true);
 el('status').textContent='Прокладываем дороги…';worker.postMessage(options);
}
el('new').onclick=()=>{const input=el('seed');if(!input.reportValidity())return;
 run(input.value!==''&&+input.value!==activeSeed?+input.value:crypto.getRandomValues(new Uint32Array(1))[0]);};
el('roads').onclick=()=>run(activeSeed);
el('reset').onclick=()=>{reset();run(defaults.seed);};
function paintLand(t){
 const c=base.getContext('2d'),im=c.createImageData(W,H);
 for(let i=0;i<N;i++){
  const rgb=t.depth[i]>.01?[54,113,136]:t.wet[i]>.72&&t.h[i]<7?[86,111,79]:t.forest[i]>.52?[59,91,69]:[130,141,93];
  const shade=Math.max(.65,Math.min(1.3,.86+t.h[i]*.012+t.gx[i]*.33-t.gy[i]*.26));
  im.data.set([...rgb.map(v=>v*shade),255],4*i);
 }
 c.putImageData(im,0,0);
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
 canvas.width=w*dpr;canvas.height=h*dpr;if(!result)return;
 scale=Math.min((w-12)/W,(h-12)/H)*zoom;ox=(w-(W-1)*scale)/2+panX;oy=(h-(H-1)*scale)/2+panY;
 ctx.setTransform(dpr*scale,0,0,dpr*scale,dpr*ox,dpr*oy);ctx.drawImage(base,-.5,-.5);
 ctx.lineCap='round';ctx.lineJoin='round';
 for(const r of result.roads){ctx.strokeStyle=profiles[r.type].color;ctx.lineWidth=r.width/4;ctx.beginPath();
 r.line.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();}
 for(const i of result.junctions){ctx.beginPath();ctx.arc(X(i),Y(i),1.05,0,2*Math.PI);ctx.fillStyle='#23362b';ctx.fill();ctx.lineWidth=.42;ctx.strokeStyle='#fff3ce';ctx.stroke();}
 for(const p of result.points){const x=X(p.id),y=Y(p.id);ctx.fillStyle=p.exit?'#fff1b4':'#172b22';ctx.beginPath();
 if(p.exit){ctx.moveTo(x,y-2);ctx.lineTo(x+2,y);ctx.lineTo(x,y+2);ctx.lineTo(x-2,y);ctx.closePath();}else ctx.arc(x,y,.85,0,2*Math.PI);ctx.fill();}
}
const names={roads:'Дорог',length:'Длина, м',forks:'Развилок',loops:'Петель',ends:'Тупиков',components:'Компонент',failed:'Не удалось',ms:'Время, мс'};
function finish(error){document.querySelectorAll('button').forEach(b=>b.disabled=false);el('status').textContent=error||('Seed '+activeSeed);}
worker.onerror=e=>finish(e.message);
worker.onmessage=({data})=>{
 if(data.error){finish(data.error);return;}result=data;
 if(data.world){paintLand(data.world);zoom=1;panX=panY=0;}
 el('stats').replaceChildren(...Object.entries({...data.stats,ms:data.ms}).map(([k,v])=>{const s=document.createElement('span');s.textContent=names[k]+' · '+v;return s;}));
 draw();finish();
};
const touches=new Map();
const point=e=>{const box=canvas.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top];};
function gesture(){const [a,b]=[...touches.values()];return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0];}
function move(a,b,factor){const z=Math.max(.6,Math.min(12,zoom*factor)),r=z/zoom;
 panX=b[0]-canvas.clientWidth/2-(a[0]-canvas.clientWidth/2-panX)*r;
 panY=b[1]-canvas.clientHeight/2-(a[1]-canvas.clientHeight/2-panY)*r;zoom=z;draw();}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);const p=point(e);touches.set(e.pointerId,p);
 const near=result?.points.find(v=>Math.hypot(ox+scale*X(v.id)-p[0],oy+scale*Y(v.id)-p[1])<10);
 if(near)el('status').textContent=(near.exit?'Выход · ':'')+near.kind;};
canvas.onpointermove=e=>{if(!touches.has(e.pointerId))return;const a=gesture();touches.set(e.pointerId,point(e));const b=gesture();move(a,b,a[2]?b[2]/a[2]:1);};
canvas.onpointerup=canvas.onpointercancel=e=>touches.delete(e.pointerId);
canvas.addEventListener('wheel',e=>{e.preventDefault();move(point(e),point(e),Math.exp(-e.deltaY*.002));},{passive:false});
new ResizeObserver(draw).observe(canvas);run(defaults.seed);
