import {PRESETS,MODEL_ORDER,caption} from './presets.mjs';
import {EngineSound} from './engine.mjs';
const $=id=>document.getElementById(id);
const sound=new EngineSound();
const motor=$('motor'), pedal=$('pedal'), controls=['load','boost','liters','units','exhaust','volume'];
let profile, config, compareAt=null, running=false, busy=false, rpm=0, configTimer=null, last=0, lastSend=0, browserInterrupted=false;
for(const key of MODEL_ORDER) motor.add(new Option(PRESETS[key].name,key));
function vals(){
 const j=id=>Number($(id).value);
 return {thr:j('pedal')/100,load:j('load')/100,boost:j('boost')/100,liters:j('liters'),n:j('units'),exhaust:j('exhaust')/100,vol:j('volume')/100};
}
function outputs(){
 const p=vals();
 const map={pedal:Math.round(p.thr*100)+'%',load:$('load').value+'%',boost:profile.turbo?p.boost.toFixed(2)+' бар':'нет',
  liters:p.liters.toFixed(2)+' л',units:p.n,exhaust:p.exhaust<.35?'приглушённый':p.exhaust>.65?'свободный':'средний',volume:$('volume').value+'%'};
 for(const id in map)$('n-'+id).value=map[id];
}
function cfgNow(){
 const p=vals();
 config={...config,liters:p.liters,cylinders:p.n,exhaust:p.exhaust};
 sound.configure(config);
}
function resetProfile(){
 compareAt=null;
 clearTimeout(configTimer);
 profile=PRESETS[motor.value];
 config={...profile};
 $('signature').textContent=caption(profile);
 $('liters').value=profile.liters;
 $('unitsLabel').textContent=profile.layout.startsWith('R')?'Роторы':'Цилиндры';
 $('units').max=profile.layout.startsWith('R')?4:12;
 $('units').value=profile.cylinders;
 $('boost').disabled=!profile.turbo;
 $('boost').value=profile.turbo?Math.round(profile.boost*100):0;
 $('load').value=35;$('exhaust').value=50;pedal.value=0;
 $('order').value=profile.order.join(' ');$('intervals').value=Array(profile.cylinders).fill(1).join(' ');$('ignition-status').textContent='';
 $('tach').max=profile.redline;cfgNow();outputs();
 if(running)rpm=Math.min(rpm,profile.redline);
}
function showState(label){
 $('state').textContent=label;
 $('power').textContent=running?'■ Остановить':'▶ Запустить';
}
function release(){if(pedal.value!=='0'){pedal.value=0;outputs();}}
function focusLost(){release();compareAt=null; if(running)showState('Холостой ход');}
async function start(){
 if(busy)return false;busy=true;$('power').disabled=true;
 try{
   await sound.start(config);running=true;
   if(!rpm)rpm=profile.idle;
   browserInterrupted=false;
   sound.context.onstatechange=()=>{
    if(running&&sound.context.state!=='running'){browserInterrupted=true;compareAt=null;release();
     $('power').textContent='▶ Возобновить';$('state').textContent='Звук прерван. Нажми «Возобновить».';
    }
   };
   showState('Стенд работает');return true;
 }catch(e){running=false;sound.stop();showState(e.message||'Не удалось запустить звук.');return false;}
 finally{busy=false;$('power').disabled=false;}
}
$('power').onclick=async()=>{
 if(running&&!browserInterrupted){running=false;compareAt=null;release();sound.stop();showState('Звук выключен');} else await start();
};
$('compare').onclick=async()=>{
 if(compareAt!==null){compareAt=null;release();showState('Стенд работает');return;}
 if((!running||browserInterrupted)&&!(await start()))return;
 release();compareAt=performance.now();showState('Сравнение: одинаковый профиль разгона');
};
motor.onchange=()=>{
 const repeat=compareAt!==null;
 resetProfile();
 if(running&&!browserInterrupted){if(repeat)compareAt=performance.now();else showState('Стенд работает');}
};
$('reset').onclick=()=>{$('volume').value=66;sound.setVolume(.66);resetProfile();if(running&&!browserInterrupted)showState('Настройки сброшены');};
for(const id of controls) $(id).oninput=()=>{
  outputs();
  if(id==='volume')sound.setVolume(vals().vol);
  if(id==='units'){
   const n=vals().n;
   config.order=n===profile.cylinders?profile.order.slice():Array.from({length:n},(_,i)=>i+1);
   delete config.intervals;$('order').value=config.order.join(' ');$('intervals').value=Array(n).fill(1).join(' ');
  }
  if(['liters','units','exhaust'].includes(id)){
   clearTimeout(configTimer);configTimer=setTimeout(cfgNow,110);
  }
};
$('apply').onclick=()=>{
 const arr=id=>$(id).value.trim().split(/[ ,;]+/).map(Number);
 const a=arr('order'),b=arr('intervals'),n=vals().n;
 if(a.length!==n||new Set(a).size!==n||!a.every(x=>Number.isInteger(x)&&x>=1&&x<=n)||
   b.length!==n||!b.every(x=>Number.isFinite(x)&&x>0&&x<1000)){
    $('ignition-status').textContent='Нужны '+n+' разных номеров 1–'+n+' и '+n+' положительных интервалов.';return;
 }
 config.order=a;config.intervals=b;cfgNow();$('ignition-status').textContent='Применено';
};
pedal.oninput=()=>{compareAt=null;outputs();if(running&&!browserInterrupted)showState('Ручной газ');};
for(const type of ['pointerup','pointercancel','lostpointercapture','keyup'])window.addEventListener(type,e=>{
 if(type!=='keyup'||e.target===pedal)release();
});
pedal.addEventListener('blur',release);window.addEventListener('blur',focusLost);
document.addEventListener('visibilitychange',()=>{if(document.hidden)focusLost();});
const lerp=(a,b,u)=>a+(b-a)*Math.max(0,Math.min(1,u));
const trace=t=>t<.65?[1500,.2,.39]:t<2.75?[lerp(1500,2200,(t-.65)/2.10),.72,.66]:
 t<3.15?[2200,.75,.66]:[lerp(2200,1500,(t-3.15)/1.55),0,.14];
function tick(t){
 const dt=Math.min(.075,(t-(last||t))/1000);last=t;
 if(t-lastSend>24){
  let {thr,load,boost}=vals(), target=0;
  if(running&&!browserInterrupted){
   target=profile.idle+(profile.redline-profile.idle)*Math.pow(thr,.72)*(1-.17*load);
   load=Math.min(1,load*.67+thr*.32);
   if(compareAt!==null){
    const sec=(t-compareAt)/1000;
    if(sec>4.8){compareAt=null;showState('Сравнение завершено. Выбери другой мотор и повтори.');}
    else [target,thr,load]=trace(sec);
   }
   boost=profile.turbo?boost*(.12+.88*thr)*Math.min(1,target/2600):0;
  }
  if(running&&!browserInterrupted&&target>0&&rpm<100)rpm=profile.idle;
  rpm+=(target-rpm)*(1-Math.exp(-Math.max(dt,.012)/(target>rpm?.058:.115)));
  let display=running?Math.round(rpm/10)*10:0;
  $('rpm').value=display;$('tach').value=display;
  sound.update({rpm,throttle:thr,load,boost});
  lastSend=t;
 }
 requestAnimationFrame(tick);
}
resetProfile();requestAnimationFrame(tick);
