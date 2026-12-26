export const zones = "forest field bog mountain".split(" ");
export const terrain =
  "dirt gravel rock grass sand wet mud swamp puddle deep wood snow".split(" ");
export const clips = [
  ...zones,
  ...terrain.filter((id) => id !== "wet"),
  ..."lake brook river rapids suction clods splash drip twig brush trunk pecker duck fall spring bump scrape cable winch".split(
    " ",
  ),
];
const clamp = (x) => Math.min(1, Math.max(0, x));
const random = Math.random;
// Crossfade the tail into the head, then loop from the end of the overlap.
function seam(b) {
  const n = Math.floor(b.length * 0.09);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const a = b.getChannelData(c);
    for (let i = 0; i < n; i++) {
      let t = i / n,
        j = a.length - n + i;
      a[j] =
        a[j] * Math.cos((t * Math.PI) / 2) + a[i] * Math.sin((t * Math.PI) / 2);
    }
  }
  return n / b.sampleRate;
}
export class Environment {
  constructor(ctx, prefs) {
    this.ctx = ctx;
    this.p = prefs;
    this.bank = {};
    this.active = new Map();
    this.cool = {};
    this.prev = new WeakMap();
    this.slots = Array.from({ length: 16 }, () => {
      const gain = ctx.createGain(),
        pan = ctx.createStereoPanner();
      gain.connect(pan).connect(ctx.destination);
      return { gain, pan };
    });
    this.ready = this.load();
  }
  async load() {
    const queue = clips.slice();
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (queue.length) {
          const id = queue.shift();
          try {
            const res = await fetch(
              import.meta.env.BASE_URL + "environment/" + id + ".mp3",
            );
            if (!res.ok) throw Error(res.status);
            const b = await this.ctx.decodeAudioData(await res.arrayBuffer());
            const loop =
              zones.includes(id) ||
              (terrain.includes(id) && id !== "wood") ||
              ["lake", "brook", "river", "rapids", "winch"].includes(id);
            this.bank[id] = { b, start: loop ? seam(b) : 0 };
          } catch (e) {
            console.warn("Environment", id, e);
          }
        }
      }),
    );
  }
  play(key, id, bus, level, pos, rate = 1, once = 0) {
    const t = this.ctx.currentTime,
      entry = this.bank[id];
    if (!entry || !level) return;
    let volume = level * this.p.master * this.p[bus],
      pan = 0;
    if (pos) {
      const dx = pos.x - this.cam.x,
        dz = pos.z - this.cam.z,
        dy = (pos.y ?? this.cam.y) - this.cam.y;
      const d = Math.hypot(dx, dz, dy);
      pan = (dx * this.cam.rx + dz * this.cam.rz) / Math.max(1, d);
      volume /= 1 + (d / (bus === "water" ? 23 : 14)) ** 2;
    }
    if (!(volume > 0.001)) return;
    let s = this.active.get(key);
    if (s && s.id !== id) return;
    if (!s) {
      s = this.slots.find((v) => !v.src);
      if (!s) return;
      const asset = entry;
      const src = this.ctx.createBufferSource();
      Object.assign(s, { id, src, once, rate: 0.955 + random() * 0.09 });
      this.active.set(key, s);
      src.buffer = asset.b;
      src.loop = !once;
      src.loopStart = asset.start;
      src.connect(s.gain);
      s.gain.gain.cancelScheduledValues(t);
      s.pan.pan.cancelScheduledValues(t);
      s.gain.gain.setValueAtTime(0, t);
      s.pan.pan.setValueAtTime(pan, t);
      src.onended = () => {
        if (s.src === src) {
          src.disconnect();
          this.active.delete(key);
          s.src = null;
        }
      };
      src.start(
        t,
        once ? 0 : asset.start + random() * (asset.b.duration - asset.start),
      );
      if (once) {
        s.end =
          t +
          Math.min(asset.b.duration / (rate * s.rate), Math.max(once, 1.05));
        src.stop(s.end + 0.1);
      }
    }
    s.last = t;
    s.src.playbackRate.setTargetAtTime(rate * s.rate, t, 0.08);
    s.pan.pan.setTargetAtTime(pan, t, 0.09);
    s.gain.gain.setTargetAtTime(
      volume,
      t,
      once ? 0.008 : bus === "nature" ? 0.6 : 0.12,
    );
  }
  hit(id, bus, level, pos, delay = 0.5, len = 0.55) {
    const t = this.ctx.currentTime;
    if (this.cool[id] > t) return;
    this.cool[id] = t + delay * (1 + random() * 0.45);
    this.play(
      Symbol(),
      id,
      bus,
      level * (0.8 + random() * 0.2),
      pos,
      0.94 + random() * 0.12,
      len,
    );
  }
  update(cam, scene, v, rope = {}) {
    const t = this.ctx.currentTime;
    if (t < this.next) return;
    this.next = t + 0.04;
    this.cam = cam;
    const {
      forest = 0,
      bog = 0,
      mountain = 0,
      wind = 0.55,
      water,
      flow = 0,
    } = scene;
    const weights = {
      forest,
      field: clamp(1 - forest - bog - mountain),
      bog,
      mountain,
    };
    for (const id of zones)
      if (weights[id] > 0.04)
        this.play(
          id,
          id,
          "nature",
          0.42 * weights[id] * (0.55 + wind * 0.65),
          null,
          0.9 + 0.15 * wind,
        );
    if (water) {
      const id =
        flow > 1.45
          ? "rapids"
          : flow > 0.85
            ? "river"
            : flow > 0.1
              ? "brook"
              : "lake";
      this.play("bank" + id, id, "water", 0.34 + 0.1 * flow, water);
      if (flow) this.play("shore", "lake", "water", 0.12, water, 0.85);
    }
    this.bird ??= t + 8 + random() * 9;
    if (!scene.winter && !(this.bird > t)) {
      this.bird = t + 6 + random() * 17;
      const list = water
        ? ["duck", "brush"]
        : bog > 0.4
          ? ["swamp", "brush"]
          : forest > 0.4
            ? ["pecker", "twig", "trunk"]
            : mountain > 0.4
              ? ["fall"]
              : ["brush"];
      this.hit(
        list[Math.floor(random() * list.length)],
        "nature",
        0.085,
        water || {
          x: cam.x + random() * 28 - 14,
          z: cam.z + random() * 24 - 12,
        },
        3,
        1.5,
      );
    }
    const speed = Math.abs(v.speed);
    let submerged = false;
    // Aggregate contact energy before starting voices. Four tyres on one
    // material should not produce four copies of the same recording.
    const beds = new Map();
    let wetSpeed = 0;

    for (const w of v.wheels) {
      const last = this.prev.get(w) || {};
      const delta = w.c - last.c;
      const spin = Math.abs(v.drivetrain.w[w.i + 2] * v.R);
      const slip = clamp(Math.abs(w.slipVel || 0) / 6);
      const motion =
        Math.max(speed, spin) < 0.13
          ? 0
          : clamp((Math.max(speed, spin) - 0.12) / 6 + slip * 0.45);
      const depth =
        w.depth ??
        (v.waterY == null ? 0 : Math.max(0, v.waterY - w.hub.y + v.R));
      const sink = clamp((w.sink || 0) / 0.65);
      const id =
        w.material ||
        (depth > 0.02 || (w.surf?.name === "Water" && w.contact)
          ? depth > 0.32
            ? "deep"
            : "puddle"
          : w.surf?.mud
            ? scene.bog > 0.45
              ? "swamp"
              : sink < 0.09 && w.wetness < 0.3
                ? "wet"
                : "mud"
            : w.surf?.crr === 0.052
              ? "wet"
              : {
                  Snow: "snow", Ice: "rock", Grass: "grass",
                  Rock: "rock",
                  Wood: "wood",
                  Sand: "sand",
                  Dirt: scene.gravel ? "gravel" : "dirt",
                }[w.surf?.name] || "dirt");
      const wet = id === "deep" || id === "puddle";
      const soil = id === "mud" || id === "swamp";
      const load = clamp((w.FnAvg || 0) / 5200);
      const level = Math.sqrt(motion) * (0.52 + 0.48 * load) *
        (id === "snow" ? .79 + .65 * clamp((w.snowDepth || 0) / .42) : 1);
      const p = w.hub;
      this.prev.set(w, { c: w.c, id, contact: w.contact });
      if (wet) submerged = true;
      const limit = w.axle?.p.travel;
      if (
        w.contact &&
        delta > 0.03 &&
        last.c < limit - 0.02 &&
        w.c >= limit - 0.01
      )
        this.hit("bump", "mechanics", 0.16, p, 1.1);
      else if (Math.abs(delta) > 0.075 && w.contact && last.contact)
        this.hit("spring", "mechanics", 0.065, p, 2.4);
      if (!motion || (!w.contact && !wet)) continue;
      if (id === "wood") {
        if (last.id !== id || !last.contact)
          this.hit(id, "land", 0.21 * level, p, 0.35);
        continue;
      }
      const m = beds.get(id) || {
        energy: 0,
        x: 0,
        y: 0,
        z: 0,
        depth: 0,
        sink: 0,
        slip: 0,
        motion: 0,
        wet,
        soil,
      };
      const e = level * level;
      m.energy += e;
      m.x += p.x * e;
      m.y += (p.y ?? 0) * e;
      m.z += p.z * e;
      m.depth = Math.max(m.depth, depth);
      m.sink = Math.max(m.sink, sink);
      m.slip = Math.max(m.slip, slip);
      m.motion = Math.max(m.motion, motion);
      beds.set(id, m);
    }
    const count = Math.max(1, v.wheels.length);
    let strongestMud = null;
    for (const [id, m] of beds) {
      const { energy, wet, soil, depth, sink, slip, motion } = m;
      const point = { x: m.x / energy, y: m.y / energy, z: m.z / energy };
      const level =
        Math.sqrt(energy / count) *
        (soil
          ? this.p.mud * (0.37 + 0.19 * sink)
          : wet
            ? 0.32 + 0.14 * clamp(depth)
            : id === "grass"
              ? 0.24
              : 0.34);
      const rate = soil
        ? 0.78 + 0.14 * motion + 0.15 * slip - 0.13 * sink
        : 0.88 + 0.18 * motion + 0.06 * slip;
      if (id === "wet") {
        this.play("damp-base", "dirt", "land", level * 0.57, point, 0.91);
        this.play(
          "damp-soil",
          "mud",
          "land",
          level * 0.52 * this.p.mud,
          point,
          0.94,
        );
        continue;
      }
      if (id === "swamp") {
        this.play("roll-swamp", id, "land", level * 0.36, point, 0.97);
        this.play(
          "marsh-water",
          "deep",
          "land",
          level * 0.64,
          point,
          0.9 + motion * 0.08,
        );
      } else
        this.play("roll-" + id, id, wet ? "water" : "land", level, point, rate);
      if (soil && (!strongestMud || energy > strongestMud.energy))
        strongestMud = { ...m, level, point, id };
      if (wet) wetSpeed = Math.max(wetSpeed, motion);
    }
    if (strongestMud) {
      const { level, point, sink, slip, id } = strongestMud;
      if (slip > 0.12 && id === "swamp")
        this.play(
          "peel",
          "mud",
          "land",
          level * slip * 0.42,
          point,
          0.86 + 0.18 * slip,
        );
      if (sink > 0.42 && id !== "swamp")
        this.play("ooze", "swamp", "land", level * sink * 0.21, point, 0.84);
      // One accent at a change of state, never recurring on a timer.
      if (sink > 0.25 && !this.sunk)
        this.hit("suction", "land", level * 0.48, point, 1.6);
      if (slip > 0.46 && !this.spinning)
        this.hit("clods", "land", level * 0.48, point, 1.2);
      if (slip > 0.66 && sink > 0.25)
        this.play("spray", "puddle", "land", level * slip * 0.24, point, 0.89);
      this.sunk = sink > (this.sunk ? 0.14 : 0.25);
      this.spinning = slip > (this.spinning ? 0.19 : 0.46);
    } else this.sunk = this.spinning = false;
    if (wetSpeed > 0.6 && this.wetSpeed < 0.32)
      this.hit("splash", "water", 0.16, v.pos, 1.4);
    this.wetSpeed = wetSpeed;
    if (submerged !== this.wet && this.wet != null && speed > 0.12) {
      this.hit("splash", "water", submerged ? 0.4 : 0.22, v.pos, 0.6, 0.9);
      if (!submerged) this.hit("drip", "water", 0.23, v.pos, 2, 2.7);
    }
    this.wet = submerged;
    if (rope.reel && rope.tension != null)
      this.play("motor", "winch", "mechanics", 0.24, v.pos);
    if (rope.tension > 900 && Math.abs(rope.tension - this.force) > 500)
      this.hit("cable", "mechanics", 0.19, v.pos, 1.6);
    this.force = rope.tension || 0;
    for (const s of this.active.values()) {
      if (s.once ? t > s.end : s.last < t) {
        const fade = s.once ? 0.022 : zones.includes(s.id) ? 0.28 : 0.08;
        s.gain.gain.setTargetAtTime(0, t, fade);
        if (!s.once && t - s.last > fade * 5) s.src.stop();
      }
    }
  }
}
