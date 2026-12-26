// Stations are metres along the valley, independent of the floating origin.
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
const bell = x => Math.exp(-x*x);

export function winterChapter(stages, index) {
  // A quiet start, a wind slab to learn packing, then a choice before the ice.
  // Leave the original difficulty, stages and occasional fords in later passes.
  const wind = index === 0 ? 1 : stages.findIndex(s => s.difficulty === 1 && s.type !== 'logs');
  const crossing = index === 0 ? 2 : stages.findIndex((s,i) => i !== wind && s.difficulty === 2 && s.type !== 'ford' && i < 8);
  for (const [i, type, title] of [[wind,'drift','Снежные языки'], [crossing,'glaze','Ледяной распадок']]) {
    if (i < 0 || (index !== 0 && (index + (type === 'glaze' ? 1 : 0)) % 3 === 0)) continue;
    Object.assign(stages[i], { type, title, fork: type === 'glaze' });
  }
  if (index === 0) {
    // Don't stack a third fork directly against the introductory one.
    if (stages[3].fork) stages[3].fork = false;
    stages[0].variant = 0;
  }
}

// Values in cm. -1 denotes exposed ice. Both the mesh and tyre lookup use this field.
export function snowCover(hit, t) {
  const {stage:s, d, dx, b} = hit;
  const u = (t-s.start)/s.metres;
  const edge = ease((t-s.start-1)/5)*ease((s.end-t-1)/5);
  const difficulty = ease(t/1150);
  const wave = Math.sin(.24*t + .82*dx) * Math.cos(.37*t - .11*dx);
  const shoulder = ease((d-1.42-.14*wave)/1.62);
  const base = 5 + 3*wave + shoulder*(26+10*wave+14*difficulty);
  if (d > 6 || !edge) return Math.round(base);
  if (s.type === 'glaze') {
    // Dark blue direct cut vs longer snow shelf. The shoulders retain some bite.
    if (!b && edge > .58 && d < 1.96 + .24*wave) return -1;
    return Math.min(74,Math.round(base + (b ? 9+16*difficulty : 0)*edge));
  }
  if (s.type === 'drift') {
    const lee = s.sign*(1.55+0.25*difficulty)*Math.sin(2*Math.PI*u);
    const slabs = bell((u-.34-.022*dx)/.16)+bell((u-.66+.022*dx)/.16);
    return Math.round(Math.min(74,base + (31+23*difficulty)*slabs*edge*bell((dx-lee)/2.12)));
  }
  if (!b && s.type === 'bank' && s.variant%2 && edge>.8 && dx*s.sign>0 && d<1.6) return -1;
  return Math.round(base + edge*(b?3:s.difficulty*2.5)*(1+.5*wave));
}

export function driftHeight(hit,t) {
  // Preserve the original spill maps around liquid water.
  if (hit.stage.type!=='drift' && hit.stage.type!=='glaze') return 0;
  const fade = ease((t-hit.stage.start)/4)*ease((hit.stage.end-t)/4);
  return fade * Math.max(0,snowCover(hit,t)-7)*.006;
}

export function weather(seconds, station, seed) {
  const night = .5+.5*Math.cos((seconds-19)*Math.PI/108);
  const gust = .5+.5*Math.sin(seconds*.061 + station*.011 + (seed%37)*.06);
  const storm = ease((gust-.54)/.46)*(.22+.78*ease(Math.max(station/170,seconds/75)));
  return {night,storm};
}
