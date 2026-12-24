import * as T from 'three';
const $ = (s) => document.querySelector(s);
export const defaults = {
  mode: '39',
  stiff: 0.84,
  psi: 20,
  damp: 650,
  rim: 0.62,
  belt: 1,
  curve: '2',
  master: 1,
  engine: 1,
  land: 1,
  water: 1,
  mud: 1,
  nature: .8, mechanics: .8, weather: 1,
};
export const prefs = { ...defaults, ...JSON.parse(localStorage.getItem('et-soft') || '{}') };
const tyreKeys = ['psi', 'damp', 'stiff', 'rim', 'belt'];
let tyreDefaults = defaults;
let tyreKey = 'et-soft';
export function fitTyres(P) {
  tyreKey = P.id === 'lc' ? 'et-soft' : 'et-soft-' + P.id;
  const base = {
    ...defaults,
    belt:P.tire.belt??1,rim:P.tire.rim??.62,
    psi: P.tire.pressure,
    damp: P.tire.damping,
    stiff: P.tire.kScale ?? defaults.stiff,
  };
  tyreDefaults = base;
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(tyreKey) || '{}') || {};
  } catch {}
  for (const k of tyreKeys) {
    prefs[k] = P.tuned ? base[k] : stored[k] ?? base[k];
    const el = $('#soft-' + k);
    if (el) el.value = el.parentElement.querySelector('output').value = prefs[k];
  }
}
export function bindSoft(current) {
  const panel = $('#softPanel');
  const fields = {
    stiff: ['Жёсткость ×', 0.7, 1.25, 0.01],
    psi: ['Давление, psi', 8, 35, 1],
    damp: ['Демпфирование', 400, 1100, 10],
    rim: ['Ход / боковина', 0.48, 0.75, 0.01],
    belt: ['Пояс шины ×', 0.7, 1.4, 0.05],
  };
  function save() {
    if (tyreKey !== 'et-soft') {
      const old = JSON.parse(localStorage.getItem('et-soft') || '{}');
      for (const k in prefs) if (!tyreKeys.includes(k)) old[k] = prefs[k];
      localStorage.setItem('et-soft', JSON.stringify(old));
    }
    localStorage.setItem(tyreKey, JSON.stringify(prefs));
    window.dispatchEvent(new Event('mixchange'));
  }
  function fill(dest, items) {
    for (const [key, [label, min = 0, max = 1, step = 0.02]] of Object.entries(items)) {
      const el = document.createElement('label');
      el.innerHTML =
        '<span>' +
        label +
        ' <output></output></span><input type="range" id="soft-' +
        key +
        '" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '">';
      $(dest).append(el);
      const input = el.querySelector('input'),
        output = el.querySelector('output');
      input.value = output.value = prefs[key];
      input.oninput = () => {
        prefs[key] = +input.value;
        output.value = input.value;
        save();
      };
    }
  }
  fill('#tyreParams', fields);
  fill('#mixer', {
    master: ['Общая'],
    engine: ['Двигатель'],
    land: ['Поверхности'],
    water: ['Вода'],
    mud: ['Грязь'],
    nature: ['Природа'], mechanics: ['Механика'],
  });
  $('#preset').onclick = () => {
    for (const k in fields) {
      const e = $('#soft-' + k);
      e.value = tyreDefaults[k];
      e.oninput();
    }
  };
  $('#softOpen').onclick = () => {
    panel.hidden = false;
    panel.parentElement.scrollTop = 0;
  };
  $('#fanMode').value = prefs.mode;
  $('#curve').value = prefs.curve;
  $('#curve').onchange = (e) => {
    prefs.curve = e.target.value;
    save();
  };
  function lock() {
    $('#tyreParams').hidden = $('#fanMode').value === 'Legacy';
  }
  $('#fanMode').onchange = lock;
  lock();
  $('#applySoft').onclick = () => {
    prefs.mode = $('#fanMode').value;
    save();
    current().setFan(prefs.mode, prefs);
    $('#pressure').disabled = prefs.mode === 'Legacy';
    $('#pressure').value = $('#pressureVal').value =
      prefs.mode === 'Legacy' ? current().stock.psi : prefs.psi;
    panel.hidden = true;
  };
}
let lines;
export function rays(scene, v, enabled) {
  if (!enabled) {
    if (lines) lines.visible = false;
    return;
  }
  if (!lines) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * v.wheels.length * 63), 3));
    lines = new T.LineSegments(
      g,
      new T.LineBasicMaterial({ color: 0xffbd33, depthTest: false, transparent: true, opacity: 0.68 }),
    );
    lines.frustumCulled = false;
    lines.renderOrder = 99;
    scene.add(lines);
  }
  lines.visible = true;
  const pos = lines.geometry.attributes.position,
    p = new T.Vector3();
  let j = 0;
  for (const w of v.wheels)
    for (let i = 0; i < w.rayT.length; i++) {
      const n = v.fan.length,
        a = v.fan[i % n],
        t = w.rayT[i];
      p.copy(w.hub).addScaledVector(w.spinAxis, (Math.floor(i / n) - 1) * 0.34 * v.P.tire.width);
      pos.setXYZ(j++, p.x, p.y, p.z);
      p.addScaledVector(w.up, -t * Math.cos(a)).addScaledVector(w.fwd, t * Math.sin(a));
      pos.setXYZ(j++, p.x, p.y, p.z);
    }
  lines.geometry.setDrawRange(0, j);
  pos.needsUpdate = true;
}

// Project the loaded tread against the contact plane in the vertex shader.
// The rim, spare and unloaded wheels keep the rigid source mesh.
export function tyreSkin(mesh, radius) {
  const plane = new T.Vector4(0, 1, 0, radius);
  mesh.material = mesh.material.clone();
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.contactPlane = { value: plane };
    shader.vertexShader =
      'uniform vec4 contactPlane;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 vec3 axis = contactPlane.xyz * mat3(modelMatrix);
 transformed += axis * max(0.0,-dot(axis,position)-contactPlane.w);
 `,
      );
  };
  return (w) => {
    const pen = w.FnAvg > 0 ? Math.max(0, Math.min(0.22 * radius, w.pen)) : 0;
    plane.set(w.n.x, w.n.y, w.n.z, radius - pen);
  };
}
