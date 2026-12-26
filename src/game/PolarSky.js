import * as T from 'three';
import { mulberry32 } from '../world/noise.js';
import { weather } from './Winter.js';

const skyShader=`
varying vec3 v;
uniform float time,night,storm;
uniform vec3 horizon;
float hash(vec2 p){
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main(){
  vec3 d=normalize(v);
  float a=atan(d.x,-d.z), y=d.y;
  vec3 top=mix(vec3(.11,.38,.72),vec3(.003,.008,.045),night);
  vec3 sky=mix(horizon,top,smoothstep(.01,.46,y));
  sky+=vec3(.36,.125,.08)*sin(night*3.14159)*exp(-9.*abs(y-.1));
  float moon=distance(d,normalize(vec3(.34,.19,-1.)));
  sky+=night*vec3(.62,.85,1.)*(1.-smoothstep(.023,.026,moon)+.24*exp(-20.*moon));
  vec2 stars=d.xz/(1.+abs(y))*340.;
  sky+=night*step(.986,hash(floor(stars)))*(1.-smoothstep(.03,.24,length(fract(stars)-.5)))*.84;
  float wave=a+.1*sin(time*.079);
  float low=.125+.044*sin(wave*5.)+.026*sin(wave*12.+time*.072)+.012*sin(wave*21.);
  float h=y-low;
  float rays=.72+.17*sin(62.*wave+sin(25.*wave)*3.)+.11*sin(wave*124.);
  float glow=smoothstep(-.018,.012,h)*exp(-max(0.,h)*13.)*rays;
  sky+=night*night*glow*mix(vec3(.025,.69,.36),vec3(.42,.12,.68),smoothstep(.025,.14,h));
  float ridge=.056+.025*sin(6.*a)+.022*cos(13.*a)+.011*sin(23.*a)+.006*cos(47.*a);
  vec3 hills=horizon*(.65+.25*smoothstep(ridge-.02,ridge,y));
  sky=mix(hills,sky,smoothstep(ridge-.002,ridge+.002,y));
  gl_FragColor=vec4(mix(sky,horizon,storm*.92),1.);
  #include <colorspace_fragment>
}`;

export function polarSky(scene,sky,sun,ambient){
  const normal=sky.material;
  const u={time:{value:0},night:{value:1},storm:{value:0},horizon:{value:scene.fog.color}};
  const polar=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:u,
    vertexShader:normal.vertexShader,fragmentShader:skyShader});
  const flakes=new Float32Array(1050*3),random=mulberry32(236);
  for(let i=0;i<flakes.length;i++)flakes[i]=random()*24-12;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(flakes,3));
  const wind={value:0};
  const snow=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{...u,wind},transparent:true,depthWrite:false,
    vertexShader:`
    uniform float time,wind,storm;
    varying float alpha;
    void main(){
      vec3 p=position+vec3(wind+sin(position.y+time*.86)*.51,-time*(.95+.025*position.z),0.);
      p=mod(p-cameraPosition+12.,24.)-12.;
      vec4 mv=viewMatrix*vec4(p+cameraPosition,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(12./max(1.,-mv.z),1.,4.);
      alpha=(.62+.2*storm)*smoothstep(.65,2.1,-mv.z)*(1.-smoothstep(8.,12.,length(p)));
    }`,
    fragmentShader:`varying float alpha;
    void main(){gl_FragColor=vec4(.9,.96,1.,alpha*(1.-smoothstep(.23,.5,length(gl_PointCoord-.5))));}`
  }));
  snow.frustumCulled=false;
  scene.add(snow);
  const dark=new T.Color(0x385574),cloud=new T.Color(0xb9cdd5),moon=new T.Color(0x93bdff);
  return function update(manager,v,cam,time,station,dt,preview,particles) {
    snow.visible=!!manager?.winter && !preview && particles;
    if(!manager?.winter || preview){
      sky.material=normal;
      scene.background.setHex(0xa9c5c6);scene.fog.color.copy(scene.background);
      sun.color.setHex(0xffebc9);sun.intensity=2.18;
      ambient.intensity=1.64;ambient.color.setHex(0xe6f3ff);ambient.groundColor.setHex(0xb39276);
      return;
    }
    const {night,storm}=weather(time,station,manager.seed);
    const lights=manager.lights;
    lights.car.value.copy(v.pos);lights.aim.value.copy(v.fwd);lights.beams.value=.15+night*.85;
    for(const c of manager.chunks.values())if(c.tracks.dirty){
      c.tracks.map.needsUpdate=true;
      c.tracks.dirty=false;
    }
    sky.material=polar;sky.position.copy(cam.position);sky.visible=true;
    u.time.value=time;u.night.value=night;u.storm.value=storm;
    wind.value+=dt*(.68+storm*4.5);
    geo.setDrawRange(0,Math.floor(230+810*storm));
    scene.fog.color.setHex(0xcfdfe8).lerp(dark,night).lerp(cloud,storm*.35);
    scene.background.copy(scene.fog.color);
    scene.fog.near=18-12*storm;
    scene.fog.far=54-28*storm;
    sun.color.setHex(0xffe6bf).lerp(moon,night);
    sun.intensity=(2.05-1.42*night)*(1-.55*storm);
    ambient.color.setHex(0xe6f3ff).lerp(moon,night*.78);
    ambient.groundColor.setHex(0x98b3cc);
    ambient.intensity=1.42-.66*night;
  };
}
