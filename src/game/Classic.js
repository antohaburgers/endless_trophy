import { Vector3, Quaternion, MathUtils } from 'three';
const { clamp } = MathUtils;
const key = 'et-camera-v1';
const initial = { mode: 'classic', yaw: 0, pitch: 0.375, zoom: 1 };
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
export function loadView(storage) {
  let raw;
  try {
    raw = JSON.parse(storage.getItem(key));
  } catch {}
  const value = (k) => (Number.isFinite(raw?.[k]) ? raw[k] : initial[k]);
  return {
    mode: raw?.mode === 'iso' ? 'iso' : 'classic',
    yaw: wrap(value('yaw')),
    pitch: clamp(value('pitch'), -0.22, 1.39),
    zoom: clamp(value('zoom'), 0.38, 1.9),
  };
}
export class Classic {
  constructor(R, storage) {
    this.storage = storage;
    this.view = loadView(storage);
    this.probe = new R.Ball(0.205);
    this.warning = new R.Ball(0.48);
    this.rotation = new Quaternion();
    this.pivot = new Vector3();
    this.focus = new Vector3();
    this.center = new Vector3();
    this.dir = new Vector3();
    this.first = true;
    this.fingers = new Map();
  }
  save() {
    try {
      this.storage.setItem(key, JSON.stringify(this.view));
    } catch {}
  }
  home() {
    Object.assign(this.view, initial);
    this.save();
  }
  shift(dz) {
    this.pivot.z += dz;
    this.focus.z += dz;
  }
  cancel() {
    if (this.fingers.size) {
      this.fingers.clear();
      this.save();
    }
  }
  zoom(factor) {
    this.view.zoom = clamp(this.view.zoom * factor, 0.38, 1.9);
  }
  bind(canvas, enabled) {
    const touches = this.fingers;
    canvas.addEventListener('pointermove', (e) => {
      const current = touches.get(e.pointerId);
      if (!current) return;
      const x = e.clientX,
        y = e.clientY;
      if (touches.size === 2) {
        const other =
          touches.values().next().value === current
            ? [...touches.values()][1]
            : touches.values().next().value;
        const before = Math.hypot(current.x - other.x, current.y - other.y),
          after = Math.hypot(x - other.x, y - other.y);
        if (before > 12 && after > 12) this.zoom(before / after);
      } else {
        const scale = 3.35 / Math.max(300, canvas.clientHeight);
        this.view.yaw = wrap(this.view.yaw - (x - current.x) * scale);
        this.view.pitch = clamp(this.view.pitch + (y - current.y) * scale * 0.73, -0.22, 1.39);
      }
      current.x = x;
      current.y = y;
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(name, (e) => {
        if (touches.delete(e.pointerId)) this.save();
      });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!enabled()) return;
        e.preventDefault();
        this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1) * 0.001, -0.35, 0.35)));
        this.save();
      },
      { passive: false },
    );
  }
  begin(canvas, e, onlyCamera) {
    if (this.view.mode !== 'classic') return false;
    // A captured pointer never changes hands during a swipe or pinch.
    if (
      !onlyCamera &&
      e.pointerType !== 'mouse' &&
      e.clientX < canvas.clientWidth * 0.42 &&
      e.clientY > canvas.clientHeight * 0.42
    )
      return false;
    if (this.fingers.size < 2) {
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    return true;
  }
  // A swept near plane tests the physical world. Upper trunks and scenic
  // boulders have separate visual bounds, never added to Rapier.
  limit(world, body, chunks, length) {
    const p = this.pivot,
      d = this.dir;
    const hit = world.castShape(
      p,
      this.rotation,
      d,
      this.probe,
      0,
      length,
      true,
      undefined,
      undefined,
      undefined,
      body,
    );
    if (hit) length = Math.min(length, hit.time_of_impact - 0.08);
    if (chunks) {
      if (Math.abs(d.x) > 0.0001) length = Math.min(length, (Math.sign(d.x) * ((chunks.halfWidth ?? 25) - .25) - p.x) / d.x);
      for (const { group, centerZ } of chunks.chunks.values()) {
        const local = p.z - centerZ;
        if (Math.abs(local) > 31 + length) continue;
        for (const o of group.userData.sight) {
          const x = p.x - o.x,
            z = local - o.z;
          if (Math.abs(x) > length + o.r || Math.abs(z) > length + o.r) continue;
          const y = o.height ? 0 : p.y - o.y,
            dy = o.height ? 0 : d.y;
          const a = d.x * d.x + dy * dy + d.z * d.z,
            b = x * d.x + y * dy + z * d.z,
            c = x * x + y * y + z * z - o.r * o.r;
          const disc = b * b - a * c;
          if (disc < 0 || a < 1e-7) continue;
          const t = (-b - Math.sqrt(disc)) / a;
          if (t < 0 || t >= length) continue;
          const h = p.y + t * d.y;
          if (!o.height || (h > o.y - 0.2 && h < o.y + o.height + 0.2)) length = t;
        }
      }
    }
    return Math.max(0.05, length);
  }
  update(cam, world, vehicle, root, chunks, dt) {
    const P = vehicle.P,
      v = this.view;
    // Track a point inside the body even when inverted. World up stays fixed.
    const center = this.center.set(0, P.com[1], 0).applyQuaternion(root.quaternion).add(root.position);
    const snap = this.first || this.pivot.distanceToSquared(center) > 25;
    const ease = (k) => (snap ? 1 : 1 - Math.exp(-dt * k));
    if (snap) this.heading = vehicle.yaw();
    else if (vehicle.fwd.x ** 2 + vehicle.fwd.z ** 2 > 0.12)
      this.heading += wrap(vehicle.yaw() - this.heading) * ease(5);
    const distance = 7.65 + (P.profile.length - 4.55) * 0.42 + (P.tire.radius - 0.42) * 2;
    if (snap) {
      this.azimuth = this.heading + v.yaw;
      this.pitch = v.pitch;
      this.distance = Math.max(3.12, distance * v.zoom);
      this.lift = 0;
    }
    this.azimuth += wrap(this.heading + v.yaw - this.azimuth) * ease(18);
    this.pitch += (v.pitch - this.pitch) * ease(17);
    this.distance += (Math.max(3.12, distance * v.zoom) - this.distance) * ease(14);
    const y = this.pivot.y;
    this.pivot.lerp(center, ease(22));
    this.pivot.y = y + (center.y - y) * ease(8);
    const lead = (chunks?.winter?1.32:.48) * Math.max(0, Math.cos(this.azimuth - this.heading));
    center.x -= Math.sin(this.heading) * lead;
    center.z -= Math.cos(this.heading) * lead;
    center.y += 0.21 + Math.min(0.3, this.distance * 0.025) - 0.22 * clamp((0.12 - this.pitch) * 5, 0, 1);
    this.focus.lerp(center, ease(11));
    const len = this.distance;
    const test = (pitch) => {
      const c = Math.cos(pitch);
      this.dir.set(Math.sin(this.azimuth) * c, Math.sin(pitch), Math.cos(this.azimuth) * c);
      return this.limit(world, vehicle.body, chunks, len);
    };
    // Lift over very close obstacles before the arm can enter the car.
    this.lift *= Math.exp(-dt * 3);
    const min = Math.min(len, P.profile.length * 0.5 + 0.8);
    let pitch = Math.min(1.47, this.pitch + this.lift),
      free = test(pitch);
    for (let i = 0; free < min && pitch < 1.47 && i < 5; i++) {
      let lo = pitch;
      pitch = Math.min(1.47, pitch + 0.34);
      free = test(pitch);
      if (free >= min) {
        for (let j = 0; j < 3; j++) {
          const mid = (lo + pitch) * 0.5;
          if (test(mid) >= min) pitch = mid;
          else lo = mid;
        }
        free = test(pitch);
      }
      this.lift = pitch - this.pitch;
    }
    // Begin closing before the hard stop. Safety always takes priority over interpolation.
    let goal = free;
    if (pitch > 0.04 && free > min + 0.1) {
      const near = world.castShape(
        this.pivot,
        this.rotation,
        this.dir,
        this.warning,
        0,
        free + 0.3,
        true,
        undefined,
        undefined,
        undefined,
        vehicle.body,
      );
      if (near && near.time_of_impact > 1) goal = Math.min(free, Math.max(min, near.time_of_impact - 0.12));
    }
    if (snap) this.arm = goal;
    this.arm = Math.min(free, this.arm + (goal - this.arm) * ease(goal < this.arm ? 13 : 4.5));
    cam.position.copy(this.pivot).addScaledVector(this.dir, this.arm);
    cam.lookAt(this.focus);
    this.first = false;
  }
}
