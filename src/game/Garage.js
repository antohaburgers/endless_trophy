import { groups, boxes, builds, ready, tyres, validate, diffs, layout } from './Parts.js';
import { el, select, field, library, motorMenu } from './Editor.js';
import { dyno } from './Motors.js';
import { staticRide } from '../vehicle/tuning.js';
let page = 'Быстро';
const names = (x) => Object.fromEntries(Object.keys(x).map((k) => [k, k]));
export function garage(root, c, P, set, test) {
  const scroll = root.closest('.pause-card'),
    top = scroll.scrollTop;
  root.replaceChildren();
  const p = c.parts || { v: 1 },
    t = P.tire,
    ride = staticRide(P),
    d = dyno(P.engine);
  const mass = P.bodyMass + P.axles.reduce((n, a) => n + a.mass, 0);
  const refresh = () => set(c),
    patch = (values) => {
      try {
        set(validate({ ...c, parts: { ...p, ...values } }));
      } catch (e) {
        alert(e.message);
        refresh();
      }
    };
  function treadSelect(){
    select(root, 'Протектор', { '': 'Штатный', ...names(tyres) }, p.tread || '', n => {
      if(n) return patch({tread:n,pressure:tyres[n][4],kScale:tyres[n][3]});
      const next={...p};
      delete next.tread;
      delete next.pressure;
      delete next.kScale;
      set({...c,parts:next});
    });
  }
  const simple = page === 'Быстро';
  root.closest('#prep').classList.toggle('advanced', !simple);
  const strip = el(root, 'div');
  strip.className = 'bank';
  select(
    strip,
    '',
    Object.fromEntries(
      ['Быстро', 'Engine Lab', ...Object.keys(groups), 'Мои сборки'].map((n) => [
        n,
        n === 'Быстро' ? 'Быстро' : '⚙ ' + n,
      ]),
    ),
    page,
    (v) => {
      page = v;
      refresh();
      scroll.scrollTop = 0;
    },
  ).id = 'category';
  el(strip, 'button', 'Полигон', test).id = 'trackTest';
  if (simple) {
    select(
      root,
      'Сборка',
      { '': 'Своя', ...names(builds) },
      Object.keys(builds).find((k) => JSON.stringify(ready(k)) === JSON.stringify(c)) || '',
      (n) => n && set(ready(n)),
    ).id = 'build';
    treadSelect();
    motorMenu(root, c, refresh, false);
    select(
      root,
      'Коробка',
      { '': 'Своя', ...names(boxes) },
      Object.keys(boxes).find((k) => boxes[k].join() === P.auto.ratios.join()) || '',
      (n) => n && patch({ ratios: boxes[n] }),
    );
    select(
      root,
      'Профиль',
      { '': 'Мосты', leaf: 'Рессорный', coil: 'Пружинный', long: 'Длинноходный', rock: 'Койловеры' },
      '',
      (n) => {
        if (!n) return;
        const [travel, rate, damping, arb] = {
          leaf: [0.29, 1.3, 0.46, 4200],
          coil: [0.38, 1, 0.38, 2600],
          long: [0.52, 0.83, 0.4, 1450],
          rock: [0.65, 0.76, 0.5, 800],
        }[n];
        const obj = {};
        for (const i of [0, 1]) {
          const m = (P.bodyMass * (0.5 + ((i ? 1 : -1) * P.com[2]) / P.wheelbase)) / 2,
            k = Math.min(135000, Math.max(9500, (rate * m * 9.81) / (travel * 0.4)));
          Object.assign(obj, {
            ['travel' + i]: travel,
            ['k' + i]: k,
            ['arb' + i]: arb,
            ['bump' + i]: Math.min(13500, 2 * damping * Math.sqrt(m * k)),
            ['rebound' + i]: Math.min(17500, 2.6 * damping * Math.sqrt(m * k)),
          });
        }
        patch(obj);
      },
    );
    select(
      root,
      'Блокировки',
      { '': 'Разные', ...diffs },
      (p.diff0 || 'switch') === (p.diff1 || 'switch') ? p.diff0 || 'switch' : '',
      (v) => v && patch({ diff0: v, diff1: v }),
    );
    field(root, groups.Колёса.pressure, t.pressure, (v) => patch({ pressure: v }));
    for(const i of [0,1]){
      const group=groups[i?'Задний':'Передний'], axle=P.axles[i];
      field(root,group['bump'+i],axle.bump,(v)=>patch({['bump'+i]:v}));
      field(root,group['rebound'+i],axle.rebound,(v)=>patch({['rebound'+i]:v}));
    }
    el(root, 'small', 'Профили меняют ход, пружины и демпфирование мостов.');
  } else if (page === 'Engine Lab') motorMenu(root, c, refresh, true);
  else if (page === 'Мои сборки') library(root, 'build', () => c, set, validate);
  else {
    const a = P.axles[0],
      b = P.axles[1],
      values = {
        ...P.auto,
        ...P.transfer,
        ...P.steer,
        ...P.brakes,
        ...t,
        rate: P.steer.rate ?? (1.35 * 17) / P.steer.ratio,
        low: p.low ?? (c.id === 'lc' ? 4.9 : P.transfer.low),
        finalDrive: P.finalDrive,
        split: P.drive.centreSplit ?? 0.5,
        down: P.auto.down ?? P.engine.shiftRpm * 0.625,
        track: P.track + 0.002 * (p.offset ?? 0),
        offset: 0,
        rim: 0.62,
        belt: 1,
        stopScale0: 1,
        stopScale1: 1,
        ballast: 0,
        z: 0,
        y: 0.8,
        pull: 50,
        roll: 1,
        kScale: t.kScale ?? 0.84,
        ...p,
      };
    if (page === 'Коробка') {
      select(root, 'Привод', layout, P.drive.layout || 'awd', (layout) => patch({ layout }));
      for (const [i, n] of ['Передний', 'Задний', 'Центр'].entries()) {
        if (i === 2 && P.drive.layout === 'parttime') break;
        const k = i === 2 ? 'centre' : 'diff' + i;
        select(root, n, diffs, p[k] || 'switch', (v) => patch({ [k]: v }));
      }
      const gears = P.auto.ratios;
      el(
        root,
        'small',
        'Меньшее число даёт больше скорости. Блокировка ГТ передаёт момент напрямую на высших передачах.',
      );
      field(root, [1, 8, 1, 'Число передач'], gears.length, (x) => {
        const ratios = gears.slice(0, x);
        while (ratios.length < Math.floor(x)) ratios.push(+(ratios.at(-1) * 0.84).toFixed(3));
        patch({ ratios });
      });
      gears.forEach((g, i) =>
        field(
          root,
          [
            0.3,
            9,
            0.01,
            i +
              1 +
              ' · ' +
              Math.round(
                (0.12 * Math.PI * t.radius * P.engine.limiterRpm) / g / P.transfer.high / P.finalDrive,
              ) +
              ' км/ч',
          ],
          g,
          (x) => patch({ ratios: gears.with(i, x) }),
        ),
      );
      el(
        root,
        'small',
        'Скорости в H у отсечки без скольжения. Пары синхронны. В L автомат удерживает первую.',
      );
    }
    if (page === 'Колёса') {
      select(
        root,
        'Диаметр шины',
        Object.fromEntries(P.profile.sizes.map((d) => [d, d + '″'])),
        c.size,
        (v) => {
          try {
            set(validate({ ...c, size: +v }));
          } catch (e) {
            alert(e.message);
            refresh();
          }
        },
      );
      treadSelect();
      el(root, 'small', 'Шипы помогают тормозить на льду. «Снежная целина» лучше тянет в рыхлом снегу, но скользит на льду. Чем ниже давление, тем больше пятно контакта.');
    }
    if (page === 'Шасси')
      el(
        root,
        'small',
        'Балласт перемещает центр массы. Снижение базы шкворней уменьшает разницу углов поворота.',
      );
    if (page === 'Шасси')
      select(root, 'Лебёдка', { 30: 'Scout', 50: 'Trophy', 80: 'Heavy' }, values.pull, (v) =>
        patch({ pull: +v }),
      );
    if (page === 'Передний' || page === 'Задний') {
      el(
        root,
        'small',
        'Мягкая пружина увеличивает осадку. Стабилизатор сдерживает крен и ограничивает артикуляцию.',
      );
      const i = +(page === 'Задний'),
        ax = i ? b : a,
        r = ride[i],
        m = (P.bodyMass * (0.5 + ((i ? 1 : -1) * P.com[2]) / P.wheelbase)) / 2;
      for (const k in ax) values[k + i] = ax[k];
      values['beam' + i] = ax.mass - 2 * t.mass;
      el(
        root,
        'small',
        Math.round((r.wheelLoad * 2) / 9.81) +
          ' кг · осадка / отбой ' +
          Math.round(r.c * 1000) +
          ' мм · сжатие ' +
          Math.round((ax.travel - r.c) * 1000) +
          ' мм · ' +
          (Math.sqrt(ax.k / m) / 6.283).toFixed(2) +
          ' Гц',
      );
      el(root, 'button', 'Подобрать под массу оси', () => {
        const k = Math.max(9000, Math.min(140000, (m * 9.81) / (ax.travel * 0.42 + ax.preload)));
        patch({
          ['k' + i]: k,
          ['bump' + i]: Math.min(14000, 0.8 * Math.sqrt(k * m)),
          ['rebound' + i]: Math.min(18000, 1.1 * Math.sqrt(k * m)),
        });
      });
    }
    for (const [k, r] of Object.entries(groups[page])) {
      if (k === 'split' && (P.drive.layout === 'parttime' || P.drive.centre === 'locked')) continue;
      field(root, r, values[k] ?? r[0], (x) => patch({ [k]: x }));
    }
  }
  const front = Math.round(50 - (100 * P.com[2]) / P.wheelbase);
  el(
    root,
    'small',
    d.nm +
      ' Н·м · ' +
      Math.round((1000 * d.hp) / mass) +
      ' л.с./т · ' +
      front +
      '/' +
      (100 - front) +
      '% · колея ' +
      Math.round(P.track * 1000) +
      ' мм · L₁ ' +
      (P.finalDrive * P.auto.ratios[0] * (p.low ?? (c.id === 'lc' ? 4.9 : P.transfer.low))).toFixed(1) +
      '×',
  );
  if (front > 65 || front < 35 || d.hp / mass > 0.32 || ride.some((r, i) => r.c >= P.axles[i].travel * 0.92))
    el(root, 'strong', '⚠ Экстремальная сборка. Проверь ход и управляемость.');
  scroll.scrollTop = top;
}
