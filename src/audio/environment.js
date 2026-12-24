export const zones = "forest field bog mountain".split(" ");
export const terrain =
  "dirt gravel rock grass sand wet mud swamp puddle deep wood".split(" ");
export const clips = [
  ...zones,
  ...terrain,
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
            // Cut two different takes from the texture before processing its seam.
            const takes = [];
            if (terrain.includes(id)) {
              const size = Math.floor(b.length * 0.55);
              for (const offset of [0, b.length - size]) {
                const part = this.ctx.createBuffer(1, size, b.sampleRate);
                part.copyToChannel(
                  b.getChannelData(0).subarray(offset, offset + size),
                  0,
                );
                takes.push({ b: part, start: seam(part) });
              }
            }
            const start = seam(b);
            if (id !== "wood" || !takes.length) takes.push({ b, start });
            this.bank[id] = { b, takes };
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
      const asset = entry.takes[Math.floor(random() * entry.takes.length)];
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
        once
          ? random() * 0.12
          : asset.start + random() * (asset.b.duration - asset.start),
      );
      if (once) {
        s.end = t + once;
        src.stop(s.end + 0.1);
      }
    }
    s.last = t;
    s.src.playbackRate.setTargetAtTime(rate * s.rate, t, 0.08);
    s.pan.pan.setTargetAtTime(pan, t, 0.09);
    s.gain.gain.setTargetAtTime(
      volume,
      t,
      once ? 0.012 : bus === "nature" ? 0.52 : 0.065,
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
      0.88 + random() * 0.24,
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
    if (!(this.bird > t)) {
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
        0.13,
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
                  Grass: "grass",
                  Rock: "rock",
                  Wood: "wood",
                  Sand: "sand",
                  Dirt: scene.gravel ? "gravel" : "dirt",
                }[w.surf?.name] || "dirt");
      const wet = id === "deep" || id === "puddle";
      const soil = id === "mud" || id === "swamp";
      const load = clamp((w.FnAvg || 0) / 5200);
      const level = 0.24 * Math.sqrt(motion) * (0.4 + 0.6 * load);
      const p = w.hub;
      this.prev.set(w, { c: w.c, id, contact: w.contact });
      if (wet) submerged = true;
      if (w.contact && delta > 0.018 && w.c >= w.axle.p.travel - 0.01)
        this.hit("bump", "mechanics", 0.29, p);
      else if (Math.abs(delta) > 0.045 && w.contact)
        this.hit("spring", "mechanics", 0.11, p, 1.3);
      if (!motion || (!w.contact && !wet)) continue;
      if (id === "wood") {
        if (last.id !== id || !last.contact || w.material === "wood")
          this.hit(id, "land", level * 2, p, 0.22);
        continue;
      }
      this.play(
        w.i + id,
        id,
        wet ? "water" : "land",
        level * (soil ? this.p.mud * (1 + sink) : wet ? 1 + clamp(depth) : 1),
        p,
        0.72 + motion * 0.48 + slip * 0.16 - (soil ? sink * 0.18 : 0),
      );
      if (soil) {
        this.play(
          "peel",
          "wet",
          "land",
          this.p.mud * level * (0.45 + slip),
          v.pos,
          0.76 + slip * 0.5,
        );
        if (sink > 0.25)
          this.hit(
            "suction",
            "land",
            this.p.mud * level * sink,
            p,
            1.3 - slip,
            0.42,
          );
        if (slip > 0.28)
          this.hit(
            "clods",
            "land",
            this.p.mud * level,
            p,
            0.55 - 0.38 * slip,
            0.27,
          );
        if (sink > 0.45)
          this.play(
            "ooze",
            "swamp",
            "land",
            this.p.mud * level * sink,
            v.pos,
            0.8,
          );
        if (slip > 0.55)
          this.hit("puddle", "land", this.p.mud * level, p, 0.6, 0.35);
      }
      if (wet && motion > 0.33)
        this.hit("splash", "water", level, p, 0.85 - 0.5 * slip, 0.4);
    }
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
        const fade = s.once ? 0.022 : zones.includes(s.id) ? 0.28 : 0.045;
        s.gain.gain.setTargetAtTime(0, t, fade);
        if (!s.once && t - s.last > fade * 5) s.src.stop();
      }
    }
  }
}
