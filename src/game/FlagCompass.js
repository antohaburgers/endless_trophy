import * as T from 'three';
const look = new T.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const compass = document.getElementById('flagCompass');
const ticks = ['С', 'В', 'Ю', 'З'].map((label) => {
  const tick = document.createElement('span');
  tick.textContent = label;
  compass.firstElementChild.append(tick);
  return tick;
});
const marker = compass.querySelector('i'),
  readout = compass.querySelector('b');
export function showCompass(region, cam, x, y) {
  compass.hidden = !region;
  if (!region) return;
  cam.getWorldDirection(look);
  const yaw = Math.atan2(look.x, -look.z),
    half = Math.PI * 0.4;
  ticks.forEach((el, i) => {
    const delta = wrap((i * Math.PI) / 2 - yaw);
    el.hidden = Math.abs(delta) > half;
    el.style.left = 50 + (delta / half) * 47 + '%';
  });
  const f = region.target;
  marker.hidden = !f;
  let distance = '';
  if (f) {
    const delta = wrap(Math.atan2(f.x - x, f.y - y) - yaw);
    marker.style.left = 50 + Math.max(-1, Math.min(1, delta / half)) * 47 + '%';
    marker.textContent = delta < -half ? '◂⚑' : delta > half ? '⚑▸' : '⚑';
    distance = ' · ' + Math.round(Math.hypot(f.x - x, f.y - y)) + ' м';
  }
  readout.textContent = '⚑ ' + region.collected.size + distance;
}
