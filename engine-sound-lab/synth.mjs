const TAU=2*Math.PI;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const fireHz=(rpm,units,rotary)=>rpm*units/(rotary?60:120);
const between=(v,a,b,d)=>Number.isFinite(Number(v))?clamp(Number(v),a,b):d;
export function config(raw) {
  const rotary=/^R[1-4]$/.test(raw.layout), v=raw.layout==='V8',
    n=Math.round(between(raw.cylinders,1,rotary?4:12,4));
  const uniq=Array.isArray(raw.order)&&raw.order.length===n&&new Set(raw.order).size===n
    &&raw.order.every(i=>Number.isInteger(i)&&i>0&&i<=n);
  const order=uniq?raw.order.slice():Array.from({length:n},(_,i)=>i+1);
  const valid=Array.isArray(raw.intervals)&&raw.intervals.length===n&&raw.intervals.every(i=>Number.isFinite(i)&&i>0);
  const intervals=valid?raw.intervals:Array(n).fill(1), sum=intervals.reduce((a,b)=>a+b,0);
  let p=0;
  const events=intervals.map((d,i)=>{const e={phase:p,bank:v?((order[i]+1)&1):(rotary?(i&1):0),cylinder:order[i]}; p+=d/sum;return e;});
  return {rotary,v,n,events, diesel:raw.fuel==='diesel',turbo:!!raw.turbo,
   liters:between(raw.liters,.25,18,2), exhaust:between(raw.exhaust,0,1,.5),
   idle:between(raw.idle,500,1800,850),redline:between(raw.redline,1800,11000,7000),
   pipe:[0,1,2].map((i)=>between(raw.pipe?.[i],45,1800,[95,240,720][i])),
   shape:[0,1,2,3].map((i)=>between(raw.shape?.[i],0,1,[.25,.5,.15,.15][i]))};
}
class Band {
  constructor(f,q,sr){
    const w=TAU*f/sr,a=Math.sin(w)/(2*q), inv=1/(1+a);
    this.b=a*inv; this.a=-2*Math.cos(w)*inv; this.c=(1-a)*inv;
    this.x=0;this.xx=0;this.y=0;this.yy=0;
  }
  next(x){const y=this.b*(x-this.xx)-this.a*this.y-this.c*this.yy;this.xx=this.x;this.x=x;this.yy=this.y;this.y=y;return y;}
}
export class Voice {
 constructor(sr,raw){
  this.sr=sr; this.cfg=config(raw);const c=this.cfg;this.rpm=c.idle;this.thr=0;this.load=0;this.boost=0;
  this.phase=0; this.event=0; this.next=0; this.pulses=0;this.seed=7521;this.slow=0;this.fast=0;this.hum=0;
  this.r0=0;this.r1=0;this.p0=0;this.p1=0;this.mech=0;this.waste=0;this.tphase=0;this.dc=0;this.smooth=0;this.rough=0;this.tick=0;
  this.delay=new Float32Array(256);this.di=0;
  this.lag=Math.min(175,Math.round(sr*(c.v?.00152:c.rotary?.00073:.00045)));
  const scale=clamp((c.liters/2)**-.19,.63,1.37)*(.8+.44*c.exhaust);
  this.low=new Band(c.pipe[0]*scale,1.6,sr);
  this.pipe=new Band(c.pipe[1]*scale,2.7-1*c.exhaust,sr);
  this.edge=new Band(c.pipe[2]*scale,2.1,sr);
  this.intake=new Band(c.rotary?1670:990,1.15,sr);
  this.turb=new Band(2000,1,sr);
  this.tr=.0;
  this.damp=Math.exp(-1/(sr*(c.rotary?.0038:c.diesel?.0072:.0054)));
  this.flank=Math.exp(-1/(sr*(c.rotary?.00018:c.diesel?.00040:.00061)));
  this.mdec=Math.exp(-1/(sr*(c.diesel?.0042:.00155)));
  this.release=Math.exp(-1/(sr*.19));this.rate=1-Math.exp(-1/(sr*.027));
 }
 sample(rpm,throttle,load,boost){
  const c=this.cfg, rate=this.rate;
  this.rpm+=(rpm-this.rpm)*rate;this.thr+=(throttle-this.thr)*rate;this.load+=(load-this.load)*rate;
  this.boost+=(boost-this.boost)*(rate*.56);
  if(c.turbo && this.tr-throttle>.21 && this.boost>.12){this.waste=Math.min(.55,this.waste+.003*this.boost);}
  this.tr+=(throttle-this.tr)*rate*.66;
  this.seed^=this.seed<<13;this.seed^=this.seed>>>17;this.seed^=this.seed<<5;
  const noise=(this.seed>>>0)/2147483648-1;
  const rr=Math.min(1,this.rpm/Math.max(1600,c.redline));
  this.phase+=this.rpm/((c.rotary?60:120)*this.sr);
  if(this.phase>=this.next){
    const e=c.events[this.event];
    const bank=e.bank, variation=1+(.044+(!c.rotary&&c.n===3?.07:0))*noise+(e.cylinder%3-1)*.029;
    const hit=variation*(.30+.43*this.load+.35*this.thr)*(.89+.18*rr);
    if(bank===0){this.p0+=hit;this.r0+=hit;}else{this.p1+=hit;this.r1+=hit;}
    this.mech+=(c.diesel?.61:.22)*hit;this.pulses++;
    this.event++;
    if(this.event===c.n){this.event=0;this.phase-=1;}
    this.next=c.events[this.event].phase;
  }
  this.p0*=this.damp;this.p1*=this.damp;this.r0*=this.flank;this.r1*=this.flank;
  this.mech*=this.mdec;
  const b=this.p1-this.r1;
  this.delay[this.di]=b;
  const delayed=this.delay[(this.di+256-this.lag)&255];this.di=(this.di+1)&255;
  const pulse=(this.p0-this.r0)+(c.v||c.rotary?.67*b+.36*delayed:0);
  this.fast+=.44*(noise-this.fast);this.slow+=.052*(noise-this.slow);
  const grit=this.fast-this.slow;const exc=pulse*(1+grit*(.14+.17*this.load));
  const pipe=this.low.next(exc)*(.49+c.shape[1]*.34)+this.pipe.next(exc)*(.44+c.shape[0]*.50)
     +this.edge.next(exc)*(.19+c.shape[0]*.51)*(.55+.65*rr);
  const rattle=grit*this.mech*(c.diesel?.49:.16);
  const intake=this.intake.next(grit*(this.thr*.68+this.load*.21))*(.12+c.shape[3])*(.44+rr*.64);
  this.waste*=this.release;
  this.tphase+=(390+this.boost*1060+rr*440)/this.sr;if(this.tphase>=1)this.tphase-=1;
  const turbo=c.turbo?(Math.sin(TAU*this.tphase)*(.008+.03*rr)*this.boost+
         this.turb.next(grit)*(.10*this.boost*this.thr+.44*this.waste)):0;
  const y=(pipe*(1+c.shape[1]*.22)+rattle+intake+turbo)*(17/Math.sqrt(145+fireHz(this.rpm,c.n,c.rotary)));
  this.dc+=.005*(y-this.dc);const out=y-this.dc;
  return .78*out/(1+Math.abs(out));
 }
}
