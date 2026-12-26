import { motors, check, weigh } from './Motors.js';
import { kit, fleet } from './Fleet.js';
export const boxes = {
  Короткая: [4.9, 3, 1.9, 1.28, 1],
  Стандарт: [3.7, 2.2, 1.45, 1, 0.81],
  Дорожная: [3.1, 1.98, 1.4, 1, 0.78, 0.59],
  Краулер: [6.3, 4, 2.7, 1.8, 1.2],
};
export const tyres = {
  Шоссе: [1.08, 0.64, 0.78, 1.08, 28],
  AT: [1, 1, 1, 1, 20],
  // Base, mud, rolling, carcass, default psi, ice, loose snow
  'Зимние шипы': [.91,.78,1.08,.96,20,2.38,1.02],
  'Снежная целина': [.88,.95,1.19,.86,13,.83,1.24],
  MT: [0.94, 1.15, 1.16, 0.93, 15],
  Экстрим: [0.82, 1.32, 1.4, 0.85, 12],
  Краулер: [1.03, 1.04, 1.3, 0.73, 9],
};
export const builds = {
  'Jimny Scout': ['jimny', 'f6', 29, 'Стандарт', 'AT', 3.65],
  'Jimny Rotary': ['jimny', '13b', 29, 'Короткая', 'Краулер', 4.2],
  'Jimny V8 Extreme': ['jimny', 'sc', 31, 'Дорожная', 'MT', 4],
  'LC76 Expedition': ['lc', 'hd', 35, 'Стандарт', 'AT', 4.4],
  'LC76 Heavy Diesel': ['lc', 'yamz', 37, 'Короткая', 'MT', 6],
  'Hilux Monster Crawler': ['hilux', 'uz', 42, 'Краулер', 'Краулер', 7],
  'Hilux KamAZ Experiment': ['hilux', 'kamaz', 44, 'Краулер', 'Экстрим', 8],
};
export function ready(name) {
  const [id, m, size, box, tread, low] = builds[name];
  return kit(id, {
    size,
    lift: size > fleet[id].size ? 0.1 : 0,
    rate: m === 'hd' ? 0.8 : 1,
    parts: {
      v: 1,
      engine: motors[m],
      ratios: boxes[box],
      tread,
      pressure: tyres[tread][4],
      low,
      ...(m === 'kamaz' ? { travel0: 0.68, travel1: 0.68, k0: 44000, k1: 24000 } : {}),
    },
  });
}
export const groups = {
  Коробка: {
    lockupCapacity: [100, 3000, 10, 'Блокировка ГТ, Н·м'],
    reverse: [1, 8, 0.01, 'Задний ход'],
    shiftTime: [0.08, 1.2, 0.01, 'Смена, с'],
    stallK: [60, 360, 1, 'Гидротрансф. K'],
    shiftCapacity: [200, 3000, 10, 'Фрикцион, Н·м'],
    down: [550, 5500, 50, 'Вниз, об/мин'],
    high: [0.6, 2.5, 0.01, 'Ряд H'],
    low: [1, 12, 0.05, 'Ряд L'],
    finalDrive: [2, 8, 0.01, 'Пара обоих мостов'],
    split: [0.15, 0.85, 0.01, 'Доля переднего'],
  },
  Колёса: {
    offset: [-60, 60, 1, 'Вылет от штата, мм'],
    belt: [0.7, 1.4, 0.05, 'Пояс шины ×'],
    rim: [0.48, 0.75, 0.01, 'Деформация боковины ×'],
    pressure: [8, 35, 1, 'Давление, psi'],
    width: [0.16, 0.6, 0.005, 'Ширина, м'],
    rimRadius: [0.14, 0.28, 0.005, 'Радиус диска, м'],
    mass: [15, 120, 1, 'Масса колеса, кг'],
    inertia: [0.6, 36, 0.1, 'Инерция, кг·м²'],
    kScale: [0.7, 1.25, 0.01, 'Жёсткость ×'],
    damping: [400, 1100, 10, 'Демпфер, Н·с/м'],
    grip: [0.4, 1.6, 0.01, 'Сцепление ×'],
    roll: [0.5, 2, 0.05, 'Сопротивление ×'],
    relaxX: [0.08, 0.6, 0.01, 'Продольная релаксация, м'],
    relaxY: [0.15, 1, 0.01, 'Боковая релаксация, м'],
  },
  Шасси: {
    equipment: [0, 300, 5, 'Оборудование спереди, кг'],
    track: [1.2, 2.3, 0.01, 'Колея, м'],
    maxAngle: [0.2, 0.78, 0.01, 'Руль, рад'],
    rate: [0.3, 4, 0.05, 'Руль, рад/с'],
    kingpinTrack: [0, 2, 0.01, 'Аккерман · база шкворней, м'],
    front: [300, 6500, 50, 'Тормоз перед, Н·м'],
    rear: [300, 6500, 50, 'Тормоз зад, Н·м'],
    ballast: [0, 900, 5, 'Балласт, кг'],
    z: [-1, 1, 0.01, 'Назад, доля полубазы'],
    y: [0.3, 2, 0.05, 'Высота груза, м'],
    pull: [10, 90, 1, 'Лебёдка, кН'],
  },
};
const axle = {
  stopScale: [0.5, 2, 0.05, 'Жёсткость упоров ×'],
  travel: [0.15, 0.75, 0.005, 'Полный ход, м'],
  preload: [0, 0.12, 0.005, 'Поджатие, м'],
  k: [9000, 140000, 500, 'Пружина, Н/м'],
  bump: [500, 14000, 50, 'Сжатие, Н·с/м'],
  rebound: [500, 18000, 50, 'Отбой, Н·с/м'],
  arb: [0, 40000, 100, 'Стабилизатор, Н·м/рад'],
  beam: [35, 260, 1, 'Мост без колёс, кг'],
};
for (const i of [0, 1])
  groups[i ? 'Задний' : 'Передний'] = Object.fromEntries(Object.entries(axle).map(([k, r]) => [k + i, r]));
export const diffs = { open: 'Открытый', lsd: 'LSD', switch: 'С кнопки', locked: 'Заблокирован' };
export const layout = { parttime: 'Part-time', awd: 'Постоянный' };
const fields = Object.assign({}, ...Object.values(groups));
export function validate(c) {
  if (!Object.hasOwn(fleet, c.id) || !Number.isInteger(c.paint) || c.paint < 0 || c.paint > 0xffffff)
    throw Error('Проверь автомобиль');
  const fit = kit(c.id, c),
    p = fit.parts;
  for (const k of ['lift', 'size', 'rate']) if (fit[k] !== c[k]) throw Error('Размер или лифт');
  if (c.parts && !p) throw Error('Версия компонентов');
  if (!p) return fit;
  for (const [k, v] of Object.entries(p)) {
    if (k === 'v') continue;
    if (k === 'engine') {
      p.engine = check(v);
      continue;
    }
    if (k === 'ratios') {
      if (
        !Array.isArray(v) ||
        !v.length ||
        v.length > 8 ||
        v.some((x, i) => !Number.isFinite(x) || x < 0.3 || x > 9 || (i && x >= v[i - 1]))
      )
        throw Error('Передачи должны идти по убыванию');
      continue;
    }
    const opts = { layout, tread: tyres, diff0: diffs, diff1: diffs, centre: diffs };
    if (Object.hasOwn(opts, k) && typeof v === 'string' && Object.hasOwn(opts[k], v)) continue;
    if (!Object.hasOwn(fields, k) || !Number.isFinite(v) || v < fields[k][0] || v > fields[k][1])
      throw Error('Недопустимый параметр ' + k);
  }
  if (p.ratios?.[0] * (p.low ?? 6) * (p.finalDrive ?? 5) > 660)
    throw Error('Слишком большое суммарное понижение');
  if (p.rimRadius > c.size * 0.0127 - 0.075) throw Error('Слишком большой диск');
  return fit;
}
export function parts(P, p) {
  if (!p) return P;
  P.tuned = true;
  const t = P.tire,
    dm = (p.mass ?? t.mass) - t.mass,
    track = (p.track ?? P.track) - 0.002 * (p.offset ?? 0);
  const items = [
    [p.equipment ?? 0, 0.7, -P.wheelbase * 0.57],
    [p.ballast || 0, p.y ?? 0.8, ((p.z ?? 0) * P.wheelbase) / 2],
  ];
  for (const [i, a] of P.axles.entries()) {
    const db = (p['beam' + i] ?? a.mass - 2 * t.mass) - (a.mass - 2 * t.mass);
    items.push([db, t.radius, a.z], [2 * dm, t.radius, a.z, track / 2]);
  }
  weigh(P, items);
  for (const [i, a] of P.axles.entries()) {
    const beam = p['beam' + i] ?? a.mass - 2 * t.mass;
    if (dm || p.track || p.offset || p['beam' + i])
      a.rollInertia = (beam / 3 + 2 * (t.mass + dm)) * (track / 2) ** 2;
    a.mass = beam + 2 * (t.mass + dm);
    for (const k in axle) if (k !== 'beam' && p[k + i] != null) a[k] = p[k + i];
    if (p.track || p.offset) {
      a.kingpinX += 0.5 * (track - P.track);
      for (const [name, geo] of a.gear || [])
        if (name === 'Beam' && geo.seg)
          for (const point of geo.seg) point[0] += Math.sign(point[0]) * 0.5 * (track - P.track);
    }
    a.mode = p['diff' + i] || 'switch';
    a.diff = a.mode === 'lsd' ? 'lsd' : 'open';
  }
  if (track !== P.track) {
    const delta = t.mass * (track ** 2 - P.track ** 2);
    P.bodyInertia[1] = Math.max(100, P.bodyInertia[1] + delta);
    P.bodyInertia[2] = Math.max(100, P.bodyInertia[2] + delta);
  }
  if (dm && !p.inertia) t.inertia *= 1 + dm / t.mass;
  for (const [key, obj] of Object.entries({ Колёса: t, Шасси: P.steer, Коробка: P.auto }))
    for (const k in groups[key])
      if (p[k] != null && !(key === 'Шасси' && !['maxAngle', 'rate', 'kingpinTrack'].includes(k)))
        obj[k] = p[k];
  if (p.width) t.widthIn = p.width / 0.0254;
  t.tread = tyres[p.tread];
  P.track = track;
  P.setup = p;
  P.pull = p.pull ?? 50;
  for (const k of ['front', 'rear']) if (p[k]) P.brakes[k] = p[k];
  if (p.ratios) P.auto.ratios = p.ratios;
  if (p.finalDrive) P.finalDrive = p.finalDrive;
  P.transfer.low = p.low ?? (P.id === 'lc' ? 4.9 : P.transfer.low);
  if (p.high) P.transfer.high = p.high;
  if (p.layout) P.drive.layout = p.layout;
  P.drive.centreSplit = p.split ?? 0.5;
  if (P.drive.layout !== 'parttime') {
    P.centerMode = p.centre || 'switch';
    if (p.centre === 'locked') P.drive.centre = 'locked';
    if (p.centre === 'lsd') {
      P.drive.centre = 'viscous';
      P.drive.viscous = 1.6;
    }
  }
  return P;
}
