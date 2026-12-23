import { PRESETS } from '../../engine-sound-lab/presets.mjs';

const sourceKeys = { f6:'f6a', m13:'m13a', kz:'kz', hd:'hd', jz:'jz', uz:'uz', '13b':'mazda', '20b':'r20', yamz:'yamz' };
const sourceVoice = { f6:'I3', m13:'I4', kz:'D4', hd:'D6', jz:'I6', uz:'V8', '13b':'R2', '20b':'R3', yamz:'Truck' };
const defaultSource = { jimny:'f6', hilux:'uz' };
const voices = { I3:'f6a', I4:'m13a', I6:'jz', V8:'uz', 'V8 Turbo':'uz', D4:'kz', D5:'kz',
  D6:'hd', Truck:'yamz', R2:'mazda', R3:'r20' };
const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
const finite = (v,d) => Number.isFinite(v) ? v : d;

export function soundProfile(P) {
  const e=P.engine||{}, old=P.profile?.sound||{};
  const id=e.source||defaultSource[P.id];
  let voice=e.voice || sourceVoice[id];
  if (!voice) {
    const n=old.cyl||8;
    voice=old.rotary ? (n===3?'R3':'R2') : old.diesel ? (n>=8?'Truck':'D'+n) : (n===8?'V8':'I'+n);
  }
  const matched=!!sourceKeys[id]&&(!e.voice||e.voice===sourceVoice[id]);
  const key=matched?sourceKeys[id]:(voices[voice]||'uz');
  const p=PRESETS[key];
  const rotor = voice === 'R2' || voice === 'R3';
  const units = (rotor?Number(voice[1]):voice==='Truck'||voice.startsWith('V8')?8:Number(voice[1]))||p.cylinders;
  const genericBoost=voice==='V8 Turbo'||/^D[456]$/.test(voice);
  const turbo=matched?(p.turbo||id==='f6'):(genericBoost||rotor);
  return {...p, name:e.name||p.name,
    layout:rotor?'R'+units:voice==='Truck'||voice.startsWith('V8')?'V8':'I'+units,
    cylinders:units, order:units===p.cylinders?p.order:undefined,
    fuel:voice==='Truck'||voice.startsWith('D')?'diesel':'gas',
    idle:finite(e.idleRpm,p.idle), redline:finite(e.redlineRpm,p.redline),
    liters:finite(e.litres,p.liters), turbo, boost:turbo ? (id==='f6'?.74:p.boost) : 0};
}
export function driveTelemetry(d,profile) {
  const rpm=clamp(finite(d.rpm,0),0,12000),load=clamp(finite(d.load,0),0,1),throttle=clamp(finite(d.thr,0),0,1);
  // The drivetrain currently has no measured manifold pressure.
  const estimated=profile.boost * clamp((rpm-profile.idle)/(profile.redline*.52),0,1) * (.22+.78*throttle) * (.42+.58*load);
  const boost=profile.turbo&&d.running ? clamp(finite(d.boost,estimated),0,1.8) : 0;
  return {rpm,load,throttle,boost,running:+!!d.running,starter:+!!d.cranking};
}

export async function vehicleEngine(ctx, destination, {labURL, legacyURL, onFallback=()=>{}, createNode}){
  const make=createNode??((name,channels)=>new AudioWorkletNode(ctx,name,{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[channels]}));
  const load=async(url,name,channels)=>{await ctx.audioWorklet.addModule(url);return make(name,channels);};
  const [labResult,oldResult]=await Promise.allSettled([
    load(labURL,'engine-sound-lab-v1',1),load(legacyURL,'engine-v8',2),
  ]);
  let lab=labResult.status==='fulfilled'?labResult.value:null;
  const legacy=oldResult.status==='fulfilled'?oldResult.value:null;
  if(!lab&&!legacy)throw new Error('Neither engine worklet could start');
  function output(node){
    if(!node)return null;
    const gain=ctx.createGain();gain.gain.value=0;gain.connect(destination);
    return {node,gain,connected:false,values:Object.create(null)};
  }
  const now=()=>ctx.currentTime, modern=output(lab), old=output(legacy);
  const connect=(o,yes)=>{
    if(!o||o.connected===yes)return;
    if(yes)o.node.connect(o.gain);else o.node.disconnect(o.gain);
    o.connected=yes;
  };
  function set(o,name,value,timeConstant=.04){
    if(!o||!Number.isFinite(value)||Math.abs((o.values[name]??Infinity)-value)<.0001)return;
    const p=name==='volume'?o.gain.gain:o.node.parameters.get(name);
    if(!p)return;
    const t=now();p.cancelScheduledValues(t);p.setTargetAtTime(value,t,timeConstant);
    o.values[name]=value;
  }
  let last=null,profile=null,starterTail=-1,activeMode=lab?'lab':'legacy';
  function fallback(err){
    if(activeMode==='legacy')return;
    activeMode='legacy';lab=null;connect(modern,false);
    if(old)connect(old,true);
    onFallback(err,!!old);
  }
  if(lab){connect(modern,true);lab.addEventListener('processorerror',fallback);}
  else {connect(old,true);onFallback(labResult.reason,true);}
  return {
    get mode(){return activeMode;},
    tick(P,d,volume){
      if(last!==P){
        last=P;profile=soundProfile(P);
        modern?.node.port.postMessage({config:profile});
        if(P.profile?.sound)old?.node.port.postMessage(P.profile.sound);
      }
      const a=driveTelemetry(d,profile),level=clamp(finite(volume,0),0,1);
      if(lab) {
        set(modern,'volume',.68*level);
        for(const name of ['rpm','load','throttle','boost','running'])set(modern,name,a[name]);
        if(a.starter)starterTail=now()+.16;
        connect(old,now()<starterTail);
      }
      if(old?.connected){
        set(old,'volume',.18*level);
        for(const name of ['rpm','load','throttle','starter'])set(old,name,a[name]);
        set(old,'running',lab?0:a.running);
      }
    }
  };
}
