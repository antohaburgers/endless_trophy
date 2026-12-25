// mu, rolling coefficient, relative bearing strength, viscous drag, recovery time (s)
export const soils = [
 ['Мокрый грунт', .62,.037,1.42,.35,.18],
 ['Жидкая грязь', .34,.055,1.02,.68,.38],
 ['Вязкая грязь', .47,.085,.94,1.35,.55],
 ['Глина', .43,.069,1.08,1.12,1.8],
 ['Глубокая грязь', .44,.077,.86,1.18,.68],
 ['Торф', .46,.064,.60,1.05,.74],
].map(([label,mu,crr,bearing,viscosity,recovery],id)=>({label,mu,crr,bearing,viscosity,recovery,id}));

export function ground(n,t,recipe) {
 const s=n.stage, sign=s.sign, lateral=n.dx*sign;
 const peat=recipe.includes('bog'), rut=recipe.includes('ruts');
 const wave=.5+.5*Math.sin(t*.38+s.phase+n.dx*.87);
 const edge=Math.min(1,(t-s.start-2)/4,(s.end-t-2)/4);
 const line=rut?Math.max(0,1-Math.abs(n.d-(.84+.18*Math.sin(t*.14+s.phase)))/.78):
   Math.max(0,Math.min(1,(2.9-Math.abs(lateral+.52-.35*Math.sin(t*.32)))/1.35));
 const pocket=peat?.36+.64*wave:.68+.32*wave;
 const depth=Math.max(.035,Math.min(.8,edge*line*pocket*(n.b?.21:[.14,.36,.59,.8][s.difficulty])));
 const id=depth<.10?0:peat?5:depth>.47?4:1+(s.variant+Math.floor(wave*1.9))%3;
 const profile=soils[id];
 return {depth,profile,bearing:profile.bearing*(peat?.8+.48*(1-wave):1),moisture:.52+.48*wave,grip:profile.mu/.42};
}
