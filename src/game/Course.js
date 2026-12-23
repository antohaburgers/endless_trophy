import { makeChunkPlan } from './WorldGenerator.js';
export const wildStations = [
  ['Зелёное болото', 'bog', { variant: 3 }],
  ['Вязкая грязь', 'deep'],
  ['Лесовозная колея', 'haul', { rough: false }],
  ['Лужа с ямой', 'pond', { variant: 4 }],
  ['Лесные ворота', 'narrow', { width: 1.91 }],
  ['Высокая трава', 'field'],
  ['Брод · 0,4 м/с', 'river', { flow: 0.4 }],
  ['Брод · 2,8 м/с', 'river', { flow: 2.8 }],
  ['Чистый подъём', 'climb'],
  ['Каменистый подъём', 'crag'],
  ['Подъём в грязи', 'mire'],
  ['Косогор · 24°', 'bank', { camber: 24 }],
  ['Диагональная промоина', 'scour'],
];
// Only applied to the central yard chunk. Keep the ends and both neighbours intact.
export const stations = [
  'Бревно',
  'Три бревна',
  'Щебень',
  'Крупные камни',
  'Уступ',
  'Канава',
  'Диагональ',
  'Гребёнка',
  'Мокрый грунт',
  'Мягкая грязь',
  'Глубокая грязь',
  'Болото',
  'Грязевой подъём',
  'Яма с дном',
  'Колея туда и обратно',
  'Грязь · диагональ',
  'Каменная лестница',
  'Подъём и спуск',
  'Косогор',
  'Узкие ворота 1,90 м',
  'Брод',
  'Сброс 60 см',
  'Опрокидывание',
  'Глубокая диагональ',
  'Разгон и торможение',
  'Тесный разворот',
  'Малый газ и блокировки',
  ...wildStations.map((row) => row[0]),
];
export function course(id) {
  return (plan) => {
    if (id >= 27) {
      const [label, type, settings] = wildStations[id - 27];
      const next = makeChunkPlan(plan.seed, plan.index, {
        type,
        straight: true,
        difficulty: 2,
        grade: 31,
        direction: 1,
        span: 14,
        depth: 0.8,
        soft: false,
        ...settings,
      });
      Object.assign(plan, next, { label });
      return;
    }
    const old = plan.heightAt;
    const sat = (x) => Math.min(1, Math.max(0, x));
    const blend = (z) => sat((29 - Math.abs(z)) / 6);
    plan.type = id >= 16 ? 'rocky' : id >= 8 ? 'mud' : id === 2 || id === 3 || id === 4 ? 'rocky' : 'logs';
    plan.label = stations[id];
    plan.routeAtZ = () => 0;
    plan.pools = [];
    plan.rocks = [];
    if (id >= 16) plan.riverZ = null;
    if (id === 19)
      for (const x of [-1.77, 1.77])
        for (const z of [8, 4, 0]) plan.rocks.push({ x, z, radius: 0.82, sunk: 0 });
    if (id === 20) plan.pools.push({ x: 0, z: 0, y: -0.04, rx: 9, rz: 8 });
    plan.trees = plan.trees.filter((t) => Math.abs(t.x) > 7);
    for (const z of [-17, -7, 7, 23])
      for (const x of [-5, 5]) plan.trees.push({ x, z, radius: 0.28, height: 7 });
    if (id === 24) plan.trees.push({ x: 9, z: 14, radius: 0.28, height: 7 });
    plan.logs = (id === 0 ? [0.14] : id === 1 ? [0.08, 0.13, 0.18] : []).map((r, k) => ({
      r,
      x: 0,
      y: r * 0.7,
      z: 12 - 6 * k,
      length: 6,
      angle: 0,
    }));
    plan.near = (x, z) => ({ d: Math.abs(x), w: 3, dx: x, b: 0 });
    plan.muddy = (x, z) => id >= 8 && id < 16 && Math.abs(x) < 4 && Math.abs(z) < 17;
    plan.limit = () => [0.045, 0.14, 0.32, 0.58, 0.26, 0.18, 0.24, 0.27][id - 8];
    plan.surface = (x, z) =>
      id === 20 && Math.abs(z) < 6 && Math.abs(x) < 7
        ? 'water'
        : plan.muddy(x, z)
          ? 'mud'
          : Math.abs(x) > 4
            ? 'grass'
            : plan.type === 'rocky'
              ? 'rock'
              : 'dirt';
    plan.heightAt = (x, z) => {
      const g = blend(z) * sat((10 - Math.abs(x)) / 3);
      if (!g) return old(x, z);
      const t = sat((16 - Math.abs(z)) / 3);
      let y = 0;
      if (id === 2 || id === 3)
        y = (id === 2 ? 0.062 : 0.22) * Math.abs(Math.sin(x * 5 + z * 2.7) * Math.sin(z * 4.3 - x));
      if (id === 4) y = 0.22 * sat((8 - z) * 2);
      if (id === 5) y = -0.36 * Math.exp(-((z - 9) ** 2) / 0.55);
      if (id === 6 || id === 15) y = 0.245 * Math.sin(1.6 * x) * Math.sin(z * 1.4);
      if (id === 7) y = 0.075 * Math.sin(z * 3);
      if (id === 12) y = 2.2 * sat((12 - z) / 12);
      if (id === 13) y = -0.36 * sat((10 - Math.abs(z)) / 3);
      if (id === 16) for (let k = 0; k < 4; k++) y += (0.18 + k * 0.055) * sat((10 - z - k * 2.35) * 3);
      if (id === 17) y = 3.45 * sat((11 - Math.abs(z)) / 6);
      if (id === 18 || id === 22)
        y = Math.max(-2, Math.min(2, x)) * (id === 18 ? 0.48 : 1.55) * sat((12 - z) / 10);
      if (id === 20) y = -0.35 * sat((7 - Math.abs(z)) / 2);
      if (id === 21) y = -0.6 * sat((8 - z) * 4);
      if (id === 23) y = 0.43 * Math.sin(x * 1.85) * Math.sin(z * 1.18) * sat((13 - z) / 3);
      if (id === 26) y = 0.22 * sat((10 - z) * 3);
      return y * t * g + (g === 1 ? 0 : (1 - g) * old(x, z));
    };
  };
}
