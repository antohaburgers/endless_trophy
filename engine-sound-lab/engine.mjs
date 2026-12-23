export class EngineSound {
 constructor(){this.context=null;this.node=null;this.ready=null;this.volume=.66;}
 async start(config) {
   if(!this.context){
     const Context=globalThis.AudioContext || globalThis.webkitAudioContext;
     if(!Context)throw Error('Web Audio недоступен в этом браузере.');
     this.context=new Context({latencyHint:'interactive'});
   }
   const ctx=this.context;
   if(!ctx.audioWorklet)throw Error('AudioWorklet требует HTTPS или http://localhost.');
   // resume is called in the same user gesture, before awaiting module loading.
   const resume=ctx.resume();
   if(!this.ready)this.ready=ctx.audioWorklet.addModule(new URL('./worklet.mjs',import.meta.url)).then(()=>{
    this.node=new AudioWorkletNode(ctx,'engine-sound-lab-v1',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[1]});
    this.gain=ctx.createGain();this.gain.gain.value=this.volume;
    this.node.connect(this.gain).connect(ctx.destination);
   }).catch(e=>{this.ready=null;throw e;});
   await Promise.all([resume,this.ready]);
   if(config)this.configure(config);
   this.set('running',1,.045);
 }
 set(name,value,tc=.034){
  const p=this.node?.parameters.get(name);
  if(p&&Number.isFinite(value)){
   const at=this.context.currentTime;p.cancelScheduledValues(at);p.setTargetAtTime(value,at,tc);
  }
 }
 configure(config){this.node?.port.postMessage({config});}
 update({rpm,throttle,load,boost}) {
   this.set('rpm',rpm);this.set('throttle',throttle);this.set('load',load);this.set('boost',boost);
 }
 setVolume(value){
   this.volume=Math.max(0,Math.min(1,value));
   if(this.gain){const t=this.context.currentTime;this.gain.gain.cancelScheduledValues(t);this.gain.gain.setTargetAtTime(this.volume,t,.04);}
 }
 stop(){this.set('running',0,.025);}
}
