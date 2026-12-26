import * as T from 'three';
import { SURFACES } from '../vehicle/tire.js';

const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const powder=Array.from({length:76},(_,cm)=>({
  ...SURFACES.grass,name:'Snow',snow:cm/100,soft:.82,dust:0,
  mu:.61-.16*Math.min(1,cm/50), crr:.028+.00125*cm
}));
const ice={...SURFACES.rock, name:'Ice', ice:true, mu:.145, crr:.014, kPeak:.09, aPeak:.095};
export const winterMaterial = cm => cm < 0 ? ice : powder[cm];

// One byte per 12.5 cm cell. No new bodies or collider rebuilds for snow.
// The CPU reads the same compaction that the ground shader displays.
const W=400,H=480;
export class SnowTracks {
  constructor(material, lights) {
    this.cells=new Uint8Array(W*H);
    this.touched=new Set();
    const map=this.map=new T.DataTexture(this.cells,W,H,T.RedFormat);
    map.magFilter=map.minFilter=T.LinearFilter;
    map.needsUpdate=true;
    this.material=material.clone();
    this.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,lights,{tracks:{value:map}});
      shader.vertexShader='varying vec3 gp; varying vec2 uvTrack; varying float damp; attribute float wet;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          gp=(modelMatrix*vec4(position,1.)).xyz;
          uvTrack=vec2(.5+position.x/50.,.5-position.z/60.);
          damp=wet;`);
      shader.fragmentShader='varying vec3 gp; varying vec2 uvTrack; varying float damp; uniform sampler2D tracks; uniform vec3 car,aim; uniform float beams;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec2 offset=gp.xz-car.xz;
          vec2 front=aim.xz/max(.01,length(aim.xz));
          float along=dot(front,offset);
          float side=abs(dot(vec2(front.y,-front.x),offset));
          float cone=1.-smoothstep(.06,.43,abs(side-.72)/(1.+max(0.,along)));
          float lamp=cone*smoothstep(1.,3.4,along)*(1.-smoothstep(4.,21.,along))*beams;
          float line=texture2D(tracks,uvTrack).r*step(0.,uvTrack.x)*step(uvTrack.x,1.);
          float blue=smoothstep(.15,.32,vColor.b-vColor.r)*(1.-smoothstep(.09,.27,vColor.r));
          float glaze=pow(1.-clamp(normalize(cameraPosition-gp).y,0.,1.),3.);
          outgoingLight += vec3(.12,.32,.49)*blue*(glaze+.13);
          outgoingLight += lamp*vec3(.69,.46,.21)*(.09+vColor.r);
          float belly=1.-smoothstep(.72,1.46,length(vec2(side*.86,along*.43)));
          outgoingLight *= 1.-.53*belly;
          outgoingLight += vec3(.115,.006,.001)*beams*(1.-smoothstep(.0,1.29,length(vec2(side-.78,along+2.35))));
          outgoingLight *= 1.-vec3(.54,.44,.32)*line;
          outgoingLight *= 1.-.24*smoothstep(1.,1.16,damp);
          #include <opaque_fragment>`);
    };
  }
  stamp(x,z,width,angleX,angleZ) {
    if(Math.abs(x)>25 || Math.abs(z)>30)return 0;
    const i=(x+25)*8-.5, j=(30-z)*8-.5;
    // Sample just ahead of the stamp to avoid reading the previous stamp's trailing edge.
    const a0=clamp(Math.round(i+angleX*.84),0,W-1);
    const b0=clamp(Math.round(j-angleZ*.84),0,H-1);
    const old=this.cells[b0*W+a0];
    for(let b=Math.max(0,Math.round(j)-2);b<=Math.min(H-1,Math.round(j)+2);b++){
      for(let a=Math.max(0,Math.round(i)-2);a<=Math.min(W-1,Math.round(i)+2);a++){
        const dx=(a-i)/8, dz=(j-b)/8;
        const along=Math.abs(dx*angleX+dz*angleZ), side=Math.abs(dx*angleZ-dz*angleX);
        const weight=clamp((width*.5+.058-side)/.1,0,1)*clamp((.16-along)/.1,0,1);
        if(!weight)continue;
        const k=b*W+a, last=this.cells[k];
        this.cells[k]=Math.min(255,last+Math.round(weight*105));
        if(!last && this.cells[k])this.touched.add(k);
      }
    }
    this.dirty=true;
    return old/255;
  }
  snapshot(){
    // Single integers for compact storage. Bound the save cost on heavily churned patches.
    const cells=[];
    for(const k of this.touched) {
      cells.push(k*256+this.cells[k]);
      if(cells.length>=6000)break;
    }
    return cells;
  }
  restore(snapshot){
    if(!Array.isArray(snapshot))return;
    for(const code of snapshot.slice(0,6000)){
      if(!Number.isInteger(code)||code<0||code>=W*H*256)continue;
      this.cells[code>>8]=code&255;
      this.touched.add(code>>8);
    }
    this.dirty=true;
  }
  dispose(){this.map.dispose();this.material.dispose();}
}

const impulse=new T.Vector3();
export function snowStep(manager,v,h) {
  let drag=0;
  for(const w of v.wheels) {
    if(!w.contact || !w.surf.snow || w.FnAvg<=0){w.packedSnow=0;w.snowDepth=0;w.track=null;continue;}
    const track=manager.colliderMap.get(w.collider?.handle);
    if(!track?.tracks)continue;
    const x=w.P.x,z=w.P.z-track.centerZ;
    // Sampling by distance prevents a stationary truck packing its own escape.
    if(w.track!==track || (x-w.tx)**2+(z-w.tz)**2>.013) {
      w.packedSnow=track.tracks.stamp(x,z,v.P.tire.width,w.fwd.x*(v.speed<0?-1:1),w.fwd.z*(v.speed<0?-1:1));
      w.tx=x;w.tz=z;w.track=track;
    }
    const depth=w.snowDepth=(w.surf.snow+.055*manager.storm)*(1-.68*w.packedSnow);
    const load=clamp(w.FnAvg/5200,.35,1.9);
    const footprint=(v.P.tire.width/.27)*Math.sqrt(22/v.current.psi);
    const churn=Math.min(1,Math.abs(w.slipVel)*.19);
    const plough=depth/v.R * Math.sqrt(load/footprint);
    drag+=w.FnAvg*Math.min(.65,plough*plough*(.31+.13*churn));
  }
  v.snowDrag=drag*Math.tanh(v.speed/.62);
  if(drag)v.body.applyImpulse(impulse.copy(v.fwd).multiplyScalar(-v.snowDrag*h),true);
}
