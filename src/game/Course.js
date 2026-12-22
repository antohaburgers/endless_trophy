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
];
export function course(id) {
  return (plan) => {
    const old = plan.heightAt;
    const sat = (x) => Math.min(1, Math.max(0, x));
    const blend = (z) => sat((29 - Math.abs(z)) / 6);
    plan.type = id >= 8 ? 'mud' : id === 2 || id === 3 || id === 4 ? 'rocky' : 'logs';
    plan.label = stations[id];
    plan.routeAtZ = () => 0;
    plan.pools = [];
    plan.rocks = [];
    plan.trees = plan.trees.filter((t) => Math.abs(t.x) > 7);
    plan.logs = (id === 0 ? [0.14] : id === 1 ? [0.08, 0.13, 0.18] : []).map((r, k) => ({
      r,
      x: 0,
      y: r * 0.7,
      z: 12 - 6 * k,
      length: 6,
      angle: 0,
    }));
    plan.near = (x, z) => ({ d: Math.abs(x), w: 3, dx: x, b: 0 });
    plan.muddy = (x, z) => id >= 8 && Math.abs(x) < 4 && Math.abs(z) < 17;
    plan.limit = () => [0.045, 0.14, 0.32, 0.58, 0.26, 0.18, 0.24, 0.27][id - 8];
    plan.surface = (x, z) =>
      plan.muddy(x, z) ? 'mud' : Math.abs(x) > 4 ? 'grass' : plan.type === 'rocky' ? 'rock' : 'dirt';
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
      return y * t * g + (g === 1 ? 0 : (1 - g) * old(x, z));
    };
  };
}
