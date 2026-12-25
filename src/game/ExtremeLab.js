import {TYPES} from './TechnicalRoute.js';
const get=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const type=query.get('obstacle');
export const trial=Object.hasOwn(TYPES,type)?{type,grade:Math.min(3,Math.max(0,(Number(query.get('grade'))||3)-1|0))}:null;
const panel=document.createElement('dialog');
panel.id='terrainPicker';
panel.innerHTML=`<form><h2>Лаборатория препятствий</h2>
<label>Участок<select name="obstacle"></select></label>
<label>Сложность<select name="grade"><option value="1">Лёгкая</option><option value="2">Техническая</option><option value="3">Тяжёлая</option><option value="4">Экстремальная</option></select></label>
<label>Сид<input name="seed" inputmode="numeric" type="number" min="0" max="4294967295" required></label>
<button type="button" id="shuffleSeed">Случайный сид</button>
<button class="launch">Выбрать машину и сборку</button>
<button type="button" id="cancelTrial">Назад</button></form>`;
document.body.append(panel);
const fields=panel.querySelector('form').elements;
for(const [id,[name]] of Object.entries(TYPES))fields.obstacle.add(new Option(name,id));
fields.obstacle.value=trial?.type??'cascade';
fields.grade.value=(trial?.grade??2)+1;
fields.seed.value=Number(query.get('seed')??76)>>>0;
get('shuffleSeed').onclick=()=>fields.seed.value=crypto.getRandomValues(new Uint32Array(1))[0];
get('cancelTrial').onclick=()=>panel.close();
get('pickTrial').onclick=()=>panel.showModal();

let ui,readout,pad,focus=false,free=false,stamp=0;
let x=0,z=0,alt=9,yaw=0,tilt=.66;
export function bindTrial(restart,garage){
 if(!trial)return;
 get('labFromMenu').textContent='К обычному путешествию';
 get('labFromMenu').onclick=()=>location.assign(location.pathname);
 get('home').onclick=get('labFromMenu').onclick;
 ui=document.createElement('div');ui.id='trialTools';
 ui.innerHTML=`<button id="trialReset">↺ Старт</button><button id="trialCam">Обзор</button><button id="trialData">Данные</button><pre hidden></pre>
 <div hidden id="flyPad"><button>−</button><button>+</button><button>↶</button><button>↷</button><button>↑</button><button>↓</button></div>`;
 document.body.append(ui);
 readout=ui.querySelector('pre');pad=get('flyPad');
 get('trialReset').onclick=()=>{free=false;pad.hidden=true;restart();};
 get('trialData').onclick=()=>readout.hidden=!readout.hidden;
 get('trialCam').onclick=()=>{free=!free;focus=free;pad.hidden=!free;};
 const actions=[()=>alt=Math.max(1,alt-2),()=>alt=Math.min(36,alt+2),()=>yaw-=.32,()=>yaw+=.32,
  ()=>tilt=Math.min(1.55,tilt+.18),()=>tilt=Math.max(.15,tilt-.18)];
 [...pad.children].forEach((b,i)=>b.onclick=actions[i]);
 let drag;
 pad.onpointerdown=e=>{
  if(e.target!==pad)return;
  pad.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];
 };
 pad.onpointermove=e=>{
  if(!drag)return;
  const dx=(drag[0]-e.clientX)*alt*.003,dz=(drag[1]-e.clientY)*alt*.003;
  x+=dx*Math.cos(yaw)+dz*Math.sin(yaw);
  z+=dz*Math.cos(yaw)-dx*Math.sin(yaw);
  drag=[e.clientX,e.clientY];
 };
 pad.onlostpointercapture=()=>drag=null;
 garage();
}
const f=n=>(n||0).toFixed(2);
export function trialFrame(camera,m,v,world,paused){
 if(!ui)return;
 ui.hidden=paused||!m?.technicalPlus;
 if(ui.hidden)return;
 if(!free){x=v.pos.x;z=v.pos.z;}
 else{
  if(focus){
   const c=m.chunks.get(m.originIndex-Math.round(v.pos.z/60));
   z=c.centerZ;x=c.plan.routeAtZ(0);focus=false;
  }
  const reach=alt/Math.tan(tilt);
  camera.position.set(x+reach*Math.sin(yaw),v.pos.y+alt,z+reach*Math.cos(yaw));
  camera.lookAt(x,v.pos.y,z);
 }
 if(readout.hidden||performance.now()-stamp<150)return;
 stamp=performance.now();
 let contact=false;
 for(const col of v.chassisColliders)world.contactPairsWith(col,other=>{
  world.contactPair(col,other,manifold=>{
   for(let j=0;j<manifold.numContacts();j++)if(manifold.contactDist(j)<=.002&&Math.abs(manifold.normal().y)>.5)contact=true;
  });
 });
 const rows=v.wheels.map(w=>{
  const c=m.chunks.get(m.originIndex-Math.round(w.P.z/60));
  const water=c?.plan.technicalWaterAt(w.P.x,w.P.z-c.centerZ);
  const slip=Math.abs(v.drivetrain.w[w.i+2]*w.Re-w.vcx)/Math.max(.25,Math.abs(w.vcx),Math.abs(v.drivetrain.w[w.i+2]*w.Re));
  return [w.i+1,f(w.layer),f(water?.depth),f(w.co.mu),f(w.co.crr),f(w.sink),Math.round(w.FnAvg),Math.round(100*slip)+'%'].join(' ');
 });
 readout.textContent=[TYPES[trial.type][0]+' · '+m.seed,'№ грязь вода μ Crr колея Н букс',...rows,
  'м · днище '+(contact?'контакт':'свободно')+' · '+Math.round(Math.abs(v.soilDrag||0))+' Н',
  [...new Set(v.wheels.map(w=>w.surf.profile?.label).filter(Boolean))].join(' / ')].join('\n');
}
