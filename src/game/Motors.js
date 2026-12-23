import { ENGINES, engineFriction } from '../vehicle/engines.js';
import { fleet } from './Fleet.js';
export const standard = { lc: 'v8', jimny: 'f6', hilux: 'uz' };
export const sounds = {
  I3: [3, 1.68],
  I4: [4, 1.27],
  I6: [6, 1.1],
  V8: [8, 1],
  'V8 Turbo': [8, 0.84],
  D4: [4, 0.89],
  D5: [5, 0.82],
  D6: [6, 0.74],
  Truck: [8, 0.55],
  R2: [2, 1.55],
  R3: [3, 1.31],
};
export const motors = {};
const data = {
  v8: [180, 4.6, 'V8'],
  works: [218, 5, 'V8'],
  v35: [165, 3.5, 'V8'],
  tdi300: [250, 2.5, 'D4'],
  td5: [265, 2.5, 'D5'],
  puma: [215, 2.4, 'D4'],
  g500: [230, 4, 'V8 Turbo'],
  lancia: [145, 2, 'I4'],
  kamaz: [930, 10.85, 'Truck'],
  yamz: [1250, 14.86, 'Truck'],
};
function profile(id, e, [mass, litres, voice]) {
  motors[id] = {
    source: id,
    name: e.name,
    voice,
    mass,
    litres,
    position: 0.68,
    height: 0.78,
    idleRpm: e.idleRpm,
    redlineRpm: e.redlineRpm,
    limiterRpm: e.limiterRpm,
    shiftRpm: e.shiftRpm,
    inertia: e.inertia,
    frictionScale: e.frictionScale ?? 1,
    response: 0.065,
    braking: 1,
    torque: e.torque,
  };
}
for (const [id, e] of Object.entries(ENGINES)) profile(id, e, data[id]);
for (const id of ['jimny', 'hilux']) {
  const f = fleet[id];
  profile(
    standard[id],
    {
      name: f.motor,
      torque: f.curve,
      idleRpm: f.idle,
      redlineRpm: f.red,
      limiterRpm: f.red + 180,
      shiftRpm: f.red - 500,
      inertia: f.fly,
      frictionScale: id === 'jimny' ? 0.24 : 1,
    },
    id === 'jimny' ? [83, 0.66, 'I3'] : [185, 4, 'V8'],
  );
}
// Additional game curves are shaft values at control points. Convert to solver input once.
function add(id, name, spec, idle, limit, I, net) {
  const scale = Math.min(1.6, spec[1] / 4);
  profile(
    id,
    {
      name,
      idleRpm: idle,
      redlineRpm: limit - 250,
      shiftRpm: limit - 450,
      limiterRpm: limit,
      inertia: I,
      frictionScale: scale,
      torque: [[0, 0], ...net.map(([r, t]) => [r, t + engineFriction(r) * scale])],
    },
    spec,
  );
}
add('m13', 'Suzuki M13A', [107, 1.33, 'I4'], 820, 6750, 0.14, [
  [800, 68],
  [2200, 96],
  [4100, 110],
  [6000, 99],
  [6800, 68],
]);
add('kz', 'Toyota 1KZ-TE', [275, 3, 'D4'], 730, 4600, 0.38, [
  [700, 135],
  [1400, 245],
  [2000, 289],
  [3000, 263],
  [4000, 220],
  [4700, 60],
]);
add('hd', 'Toyota 1HD-FTE', [365, 4.16, 'D6'], 650, 4300, 0.5, [
  [650, 210],
  [1200, 350],
  [1600, 430],
  [3200, 430],
  [3400, 421],
  [4400, 110],
]);
add('fz', 'Toyota 1FZ-FE', [295, 4.48, 'I6'], 700, 5200, 0.35, [
  [700, 208],
  [1800, 325],
  [3600, 373],
  [4600, 321],
  [5300, 150],
]);
add('jz', 'Toyota 2JZ-GTE', [255, 3, 'I6'], 770, 7000, 0.23, [
  [750, 132],
  [2000, 267],
  [3600, 435],
  [4800, 398],
  [5600, 350],
  [6800, 265],
  [7100, 150],
]);
add('13b', 'Mazda 13B-REW Turbo', [138, 1.308, 'R2'], 940, 8100, 0.086, [
  [450, 31],
  [950, 68],
  [2100, 119],
  [3100, 213],
  [4000, 284],
  [5000, 314],
  [6000, 310],
  [6500, 302],
  [7200, 270],
  [8000, 204],
  [8300, 110],
]);
add('20b', 'Mazda 20B Turbo · Sport', [195, 1.962, 'R3'], 900, 8400, 0.12, [
  [900, 100],
  [2400, 188],
  [3800, 370],
  [5100, 465],
  [6900, 433],
  [8200, 300],
  [8500, 115],
]);
add('us', 'American 5.7 V8 · Custom', [224, 5.7, 'V8'], 690, 6150, 0.32, [
  [650, 230],
  [1600, 390],
  [3400, 495],
  [4900, 470],
  [6200, 295],
]);
add('sc', '6.2 V8 Supercharged · Custom', [267, 6.2, 'V8 Turbo'], 760, 6800, 0.27, [
  [700, 340],
  [2000, 630],
  [3900, 870],
  [5200, 833],
  [6400, 714],
  [6900, 490],
]);
export const ranges = {
  mass: [45, 1600, 1, 'Масса, кг'],
  position: [-0.8, 0.95, 0.01, 'Вперёд, доля полубазы'],
  height: [0.3, 1.6, 0.01, 'Высота ЦМ, м'],
  litres: [0.2, 20, 0.01, 'Объём, л · тембр'],
  idleRpm: [450, 1800, 10, 'Холостой ход'],
  shiftRpm: [1200, 11500, 50, 'Переключение ↑'],
  redlineRpm: [1400, 12000, 50, 'Красная зона'],
  limiterRpm: [1500, 12000, 50, 'Отсечка'],
  inertia: [0.05, 4, 0.005, 'Инерция, кг·м²'],
  frictionScale: [0.1, 3, 0.01, 'Потери ×'],
  response: [0.015, 1, 0.005, 'Отклик газа, с'],
  braking: [0, 3, 0.05, 'Торможение ×'],
};
export function check(e) {
  if (
    !e ||
    typeof e.name !== 'string' ||
    !e.name.trim() ||
    e.name.length > 64 ||
    !Object.hasOwn(sounds, e.voice)
  )
    throw Error('Проверь имя и звук');
  for (const [k, [a, b, , label]] of Object.entries(ranges))
    if (!Number.isFinite(e[k]) || e[k] < a || e[k] > b) throw Error(label + ' · ' + a + '…' + b);
  if (!(e.idleRpm + 300 < e.shiftRpm && e.shiftRpm <= e.redlineRpm && e.redlineRpm <= e.limiterRpm))
    throw Error('Холостой ход < переключение ≤ красная зона ≤ отсечка');
  if (
    !Array.isArray(e.torque) ||
    e.torque.length < 2 ||
    e.torque.length > 64 ||
    e.torque.some(
      (p, i) =>
        !Array.isArray(p) ||
        p.length !== 2 ||
        !p.every(Number.isFinite) ||
        p[0] < 0 ||
        p[0] > 14000 ||
        p[1] < 0 ||
        p[1] > 3500 ||
        (i && p[0] <= e.torque[i - 1][0]),
    )
  )
    throw Error('Нужны 2–64 точки по возрастанию оборотов, до 3500 Н·м');
  const values = Object.fromEntries([...Object.keys(ranges), 'torque', 'name', 'voice'].map((k) => [k, e[k]]));
  if (typeof e.source === 'string' && Object.hasOwn(motors, e.source)) values.source = e.source;
  return values;
}
export function dyno(e) {
  const rows = [];
  let hp = -Infinity,
    nm = -Infinity,
    pr,
    tr;
  for (let r = 0, i = 1; r <= e.limiterRpm; r++) {
    while (i < e.torque.length - 1 && e.torque[i][0] < r) i++;
    const [x, y] = e.torque[i - 1],
      [u, v] = e.torque[i];
    const t =
      y + (v - y) * Math.max(0, Math.min(1, (r - x) / (u - x))) - engineFriction(r) * (e.frictionScale ?? 1);
    const p = (t * r) / 9549 / 0.73549875;
    if (p > hp) {
      hp = p;
      pr = r;
    }
    if (t > nm) {
      nm = t;
      tr = r;
    }
    if (!(r % 40) || r === e.limiterRpm) rows.push([r, t, p]);
  }
  return { rows, hp: Math.round(hp), nm: Math.round(nm), pr, tr };
}
export function weigh(P, items) {
  const m = P.bodyMass + P.axles.reduce((n, a) => n + a.mass, 0),
    [, y, z] = P.com;
  let mass = m,
    Y = m * y,
    Z = m * z;
  for (const [dm, h, d, x = 0] of items) {
    mass += dm;
    Y += dm * h;
    Z += dm * d;
    const dy = (h - y) ** 2,
      dz = (d - z) ** 2;
    [dy + dz, dz + x * x, dy + x * x].forEach((v, i) => (P.bodyInertia[i] += dm * v));
  }
  P.com = [0, Y / mass, Z / mass];
  const dy = (P.com[1] - y) ** 2,
    dz = (P.com[2] - z) ** 2;
  [dy + dz, dz, dy].forEach((v, i) => (P.bodyInertia[i] = Math.max(100, P.bodyInertia[i] - mass * v)));
  P.bodyMass += mass - m;
}
export function install(P, raw) {
  const e = check(raw),
    old = motors[standard[P.id]];
  const part = (o, sign) => [sign * o.mass, o.height, (-o.position * P.wheelbase) / 2];
  weigh(P, [part(old, -1), part(e, 1)]);
  const [cyl, tone] = sounds[e.voice];
  P.profile = {
    ...P.profile,
    sound: {
      cyl,
      tone: tone * (4 / e.litres) ** 0.09,
      rotary: e.voice.startsWith('R'),
      diesel: /^D|Truck/.test(e.voice),
    },
  };
  Object.assign(P.engine, e, {
    fuel: /^D|Truck/.test(e.voice) ? 'diesel' : 'petrol',
    startFlare: Math.min(700, e.idleRpm * 0.55),
    starterTorque: Math.max(110, e.inertia * 1100),
    compressionTorque: Math.min(200, 40 * e.litres),
  });
  P.limit = 0;
}
