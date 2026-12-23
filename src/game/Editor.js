import { motors, standard, check, dyno, ranges, sounds } from './Motors.js';
export function el(parent, tag, text = '', click) {
  const e = document.createElement(tag);
  parent.append(e);
  e.textContent = text;
  if (click) e.onclick = click;
  return e;
}
export function select(parent, label, options, value, change) {
  const s = el(el(parent, 'label', label), 'select');
  for (const [k, v] of Object.entries(options)) s.add(new Option(v, k));
  s.value = value;
  s.onchange = () => change(s.value);
  return s;
}
export function field(parent, [min, max, step, label], value, change) {
  const l = el(parent, 'label', label),
    n = el(l, 'input');
  Object.assign(n, { type: 'number', min, max, step, value: +value.toFixed(5) });
  n.onchange = () => {
    if (!n.value || !Number.isFinite(+n.value) || +n.value < min || +n.value > max) {
      n.value = value;
      return;
    }
    change(+n.value);
  };
  if (label && label !== 'Число передач' && !label.includes('км/ч')) {
    const slider = el(l, 'input');
    Object.assign(slider, { type: 'range', min, max, step, value });
    slider.setAttribute('aria-label', label);
    slider.oninput = () => (n.value = slider.value);
    slider.onchange = () => change(+slider.value);
    l.className = 'measure';
  }
  return n;
}
export function library(root, type, get, set, validate) {
  const key = 'et-' + type + '-1';
  let entries = [];
  try {
    const a = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(a)) entries = a.filter((x) => typeof x?.title === 'string');
  } catch {}
  const group = el(root, 'div');
  group.className = 'bank';
  function run(fn) {
    try {
      fn();
    } catch (e) {
      alert(e.message);
    }
  }
  function save() {
    localStorage.setItem(key, JSON.stringify(entries));
    paint();
  }
  function paint() {
    group.replaceChildren();
    const name = type === 'engine' ? get().name : 'Моя сборка';
    el(group, 'button', '＋ Сохранить', () =>
      run(() => {
        const title = prompt('Название', name)?.trim().slice(0, 64);
        if (!title) return;
        const data = structuredClone(validate(get()));
        if (type === 'engine') data.name = title;
        entries.push({ title, data });
        save();
      }),
    );
    el(group, 'button', '↓ JSON', () =>
      run(() => {
        const a = document.createElement('a');
        a.download = type + '.json';
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify({ version: 1, type, data: validate(get()) }, null, 2)], {
            type: 'application/json',
          }),
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }),
    );
    el(group, 'button', '↑ JSON', () => {
      const f = document.createElement('input');
      f.type = 'file';
      f.accept = '.json';
      f.onchange = async () => {
        try {
          if (f.files[0].size > 65536) throw Error('Файл больше 64 КБ');
          const x = JSON.parse(await f.files[0].text());
          if (x.version !== 1 || x.type !== type) throw Error('Неверный тип или версия');
          set(validate(x.data));
        } catch (e) {
          alert(e.message);
        }
      };
      f.click();
    });
    entries.forEach(({ title, data }, i) => {
      const l = el(group, 'div');
      l.className = 'bank';
      el(l, 'button', title, () => run(() => set(validate(structuredClone(data)))));
      el(l, 'button', '✎', () =>
        run(() => {
          const t = prompt('Имя', title)?.trim().slice(0, 64);
          if (t) {
            entries[i].title = t;
            if (type === 'engine') data.name = t;
            save();
          }
        }),
      );
      el(l, 'button', 'Копия', () =>
        run(() => {
          entries.push({ title: title + ' +', data: structuredClone(data) });
          save();
        }),
      );
      el(l, 'button', '×', () =>
        run(() => {
          if (confirm('Удалить ' + title + '?')) {
            entries.splice(i, 1);
            save();
          }
        }),
      );
    });
  }
  paint();
}
export function motorMenu(root, c, refresh, lab) {
  const current = c.parts?.engine || motors[standard[c.id]];
  const set = (e) => {
    c.parts = { ...c.parts, v: 1, engine: structuredClone(e) };
    refresh();
  };
  select(
    root,
    'Двигатель',
    { '': current.name, ...Object.fromEntries(Object.entries(motors).map(([k, v]) => [k, v.name])) },
    '',
    (k) => k && set(motors[k]),
  );
  if (!lab) return;
  const e = structuredClone(current),
    pts = e.torque;
  function edit() {
    try {
      set(check(e));
    } catch (err) {
      alert(err.message);
      refresh();
    }
  }
  const buttons = el(root, 'div');
  buttons.className = 'bank';
  el(buttons, 'button', 'С нуля', () =>
    set({
      ...motors.m13,
      name: 'Прототип',
      torque: [
        [0, 0],
        [900, 90],
        [3600, 200],
        [6800, 110],
      ],
    }),
  );
  el(buttons, 'button', 'Копировать', () => set({ ...e, name: e.name.slice(0, 56) + ' +' }));
  el(buttons, 'button', 'Исходный', () => set(motors[e.source] || motors[standard[c.id]]));
  const name = el(root, 'input');
  name.value = e.name;
  name.maxLength = 64;
  name.onchange = () => {
    e.name = name.value;
    edit();
  };
  const graph = el(root, 'canvas');
  graph.width = 640;
  graph.height = 278;
  const legend = el(root, 'small'),
    ctx = graph.getContext('2d');
  const maxX = Math.max(pts.at(-1)[0], e.limiterRpm),
    maxY = Math.max(100, ...pts.map((p) => p[1]), dyno(e).hp) * 1.24;
  const X = (x) => 50 + (x * 565) / maxX,
    Y = (y) => 240 - (y * 220) / maxY;
  function draw() {
    const { rows, hp, pr, nm, tr } = dyno(e);
    ctx.fillStyle = '#0a211f';
    ctx.fillRect(0, 0, 640, 278);
    ctx.font = '19px system-ui';
    for (let i = 0; i <= 4; i++) {
      ctx.fillStyle = '#32514a';
      ctx.fillRect(50, 240 - 55 * i, 565, 2);
      ctx.fillStyle = '#acc9bf';
      ctx.fillText(Math.round((maxY * i) / 4), 1, 239 - 55 * i);
      ctx.fillText(Math.round((maxX * i) / 4), X((maxX * i) / 4) - 24, 268);
    }
    ctx.fillStyle = '#fe82654a';
    ctx.fillRect(X(e.redlineRpm), 0, X(e.limiterRpm) - X(e.redlineRpm), 240);
    function line(data, j, color) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (const p of data) ctx.lineTo(X(p[0]), Y(p[j]));
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    line(pts, 1, '#9bafa8');
    line(rows, 1, '#61edbe');
    line(rows, 2, '#ffcb66');
    for (const [r, t] of pts) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(X(r), Y(t), 9, 0, 7);
      ctx.fill();
    }
    legend.textContent =
      'Белые точки — до потерь · вал ' + nm + ' Н·м при ' + tr + ' · ' + hp + ' л.с. при ' + pr + ' об/мин';
    ctx.font = 'bold 19px system-ui';
    ctx.fillStyle = '#61edbe';
    ctx.fillText(nm + ' Н·м / ' + tr, 65, 21);
    ctx.fillStyle = '#ffcb66';
    ctx.fillText(hp + ' л.с. / ' + pr, 326, 21);
  }
  draw();
  let drag = -1;
  const xy = (ev) => [(ev.offsetX * 640) / graph.clientWidth, (ev.offsetY * 278) / graph.clientHeight];
  graph.onpointerdown = (ev) => {
    const [x, y] = xy(ev);
    let best = 35;
    pts.forEach(([r, t], i) => {
      const d = Math.hypot(X(r) - x, Y(t) - y);
      if (d < best) {
        best = d;
        drag = i;
      }
    });
    graph.setPointerCapture(ev.pointerId);
  };
  graph.onpointermove = (ev) => {
    if (drag < 0) return;
    const [x, y] = xy(ev);
    pts[drag] = [
      Math.max(
        (pts[drag - 1]?.[0] ?? -1) + 1,
        Math.min((pts[drag + 1]?.[0] ?? 14001) - 1, Math.round(((x - 50) * maxX) / 565)),
      ),
      Math.max(0, Math.min(3500, Math.round(((240 - y) * maxY) / 220))),
    ];
    draw();
  };
  graph.onpointerup = () => {
    if (drag >= 0) edit();
    drag = -1;
  };
  graph.onpointercancel = () => refresh();
  el(
    root,
    'small',
    'Обороты в об/мин. Серая линия — момент до трения. Красный сектор — от красной зоны до отсечки. Больше инерция — медленнее меняются обороты.',
  );
  library(root, 'engine', () => e, set, check);
  select(
    root,
    'Звук',
    Object.fromEntries(
      Object.keys(sounds).map((x) => [
        x,
        x.startsWith('R')
          ? 'Ротор · ' + x[1]
          : x.startsWith('D')
            ? 'Дизель · ' + x[1]
            : x === 'Truck'
              ? 'Грузовой дизель'
              : 'Бензин · ' + x,
      ]),
    ),
    e.voice,
    (x) => {
      e.voice = x;
      edit();
    },
  );
  for (const [k, r] of Object.entries(ranges))
    field(root, r, e[k], (x) => {
      e[k] = x;
      edit();
    });
  el(root, 'small', 'Узлы до потерь · об/мин / Н·м. Перетащи точку или введи число.');
  pts.forEach(([r, t], i) => {
    const row = el(root, 'div');
    row.className = 'bank';
    field(row, [0, 14000, 1, ''], r, (x) => {
      pts[i][0] = x;
      edit();
    });
    field(row, [0, 3500, 1, ''], t, (x) => {
      pts[i][1] = x;
      edit();
    });
    el(row, 'button', '＋', () => {
      const q = pts[i + 1] || [r + 500, t];
      pts.splice(i + 1, 0, [Math.round((r + q[0]) / 2), (t + q[1]) / 2]);
      edit();
    });
    el(row, 'button', '−', () => {
      pts.splice(i, 1);
      edit();
    });
  });
}
