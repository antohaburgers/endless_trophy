import {Voice,clamp} from './synth.mjs';
class Lab extends AudioWorkletProcessor {
 constructor(){
  super();this.v=null;this.old=null;this.mix=1;this.running=0;this.level=0;
  this.port.onmessage=({data:m})=>{
   if(m.config){this.old=this.v;this.v=new Voice(sampleRate,m.config);this.mix=this.old?0:1;}
  };
 }
 static get parameterDescriptors(){
  return [['rpm',850,0,12000],['throttle',0,0,1],['load',0,0,1],['boost',0,0,1.8],['running',0,0,1]]
   .map(([name,defaultValue,minValue,maxValue])=>({name,defaultValue,minValue,maxValue,automationRate:'k-rate'}));
 }
 process(_,out,p){
   const a=out[0]?.[0];if(!a||!this.v)return true;
   const rpm=p.rpm[0],thr=p.throttle[0],load=p.load[0],boost=p.boost[0],run=p.running[0];
   if(!run&&this.level<.00015){this.level=0;this.old=null;this.mix=1;a.fill(0);return true;}
   for(let i=0;i<a.length;i++){
    this.level+=(run-this.level)*.0019;
    let s=this.v.sample(clamp(rpm,0,12000),thr,load,boost);
    if(this.old){
     const o=this.old.sample(clamp(rpm,0,12000),thr,load,boost);
     this.mix=Math.min(1,this.mix+1/(sampleRate*.095));s=o+(s-o)*this.mix;
     if(this.mix===1)this.old=null;
    }
    a[i]=s*this.level;
   }
   return true;
 }
}
registerProcessor('engine-sound-lab-v1',Lab);
