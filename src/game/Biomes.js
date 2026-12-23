// Geometry plans are immutable with respect to the weather. SI except slope angles.
export const climate = {
  temperature: 18,
  rain: 0,
  snowfall: 0,
  moisture: 0,
  water: 0,
  snow: 0,
  freeze: 0,
  thaw: 0,
  materials: {},
  vegetation: 'summer',
  waterState: 'open',
};
export const winter = {
  mud: 'powder',
  deep: 'deepSnow',
  haul: 'frozenRuts',
  bog: 'frozenPeat',
  pond: 'slush',
  field: 'virginSnow',
  river: 'ice',
  climb: 'packedSnow',
  crag: 'glaze',
};
export function cover(plan, x, z, weather = climate) {
  const local = plan.soilAt?.(x, z);
  const override = weather.materials[plan.type];
  return {
    temperature: weather.temperature,
    waterState: weather.waterState,
    vegetation: weather.vegetation,
    material: plan.type,
    depth: 0,
    bearing: 1,
    grip: 1,
    ...local,
    ...override,
    moisture: Math.min(1, (local?.moisture || 0) + weather.moisture),
  };
}
export const labels = {
  haul: 'Лесовозная дорога',
  bank: 'Косогор',
  narrow: 'Узкий проезд',
  scour: 'Косая промоина',
  climb: 'Тяговый подъём',
  crag: 'Каменный подъём',
  bog: 'Торфяное болото',
  deep: 'Тяжёлая грязь',
  pond: 'Затопленная яма',
  mire: 'Грязевой подъём',
  field: 'Разнотравье',
  river: 'Переправа',
};
export function describe(type, difficulty, random) {
  const variant = Math.floor(random() * 5);
  const grade = [12, 20, 30, 40][difficulty] + random() * (difficulty === 3 ? 15 : 9);
  return {
    type,
    difficulty,
    variant,
    grade,
    camber: [10, 13, 19, 30][difficulty] + random() * 9,
    width: [4.3, 2.8, 2.2, 1.8][difficulty] + random() * [0, 0.7, 0.6, 0.4][difficulty],
    direction: random() < 0.5 ? -1 : 1,
    rough: random() < 0.5,
    flooded: random() < 0.55,
  };
}

const choices = [
  ['forest', 'glade', 'hills', 'field', 'field'],
  ['field', 'logs', 'wash', 'scour', 'narrow', 'fork', 'rocky', 'climb', 'mud', 'pond', 'haul', 'river'],
  ['haul', 'bank', 'narrow', 'crag', 'climb', 'stairs', 'river', 'bog', 'deep', 'mire', 'pond'],
  ['bank', 'narrow', 'climb', 'crag', 'bog', 'deep', 'haul', 'river'],
];
// Only the elevated pass is a linked sequence. The spare slots can be sampled
// independently in either travel direction without carrying RNG state.
export function segment(seed, index, unit) {
  if (index === 0) return { type: 'forest', difficulty: 0 };
  const slot = ((index % 20) + 20) % 20;
  const raw = (i) => {
    const roll = unit(seed, i, 131);
    const difficulty = roll < 0.25 ? 0 : roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3;
    const pool = choices[difficulty];
    return { difficulty, type: pool[Math.floor(unit(seed, i, 132) * pool.length)] };
  };
  if (slot >= 7 && slot <= 9 && unit(seed, index - slot, 133) < 0.38)
    return { type: ['snake', 'ledge', 'descent'][slot - 7], difficulty: [2, 1, 2][slot - 7] };
  const current = raw(index),
    previous = raw(index - 1);
  if (current.difficulty === 3 && previous.difficulty === 3) return { type: 'glade', difficulty: 0 };
  if (current.type === previous.type) {
    const pool = choices[current.difficulty];
    current.type = pool[(pool.indexOf(current.type) + 1) % pool.length];
  }
  return current;
}
