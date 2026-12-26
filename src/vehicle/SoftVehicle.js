// Adapted from Arz-Gev/offroad Vehicle.js, MIT. Keep the archived solver intact.
import { Vehicle as Base } from './Vehicle.js';
import { Vector3 } from 'three';
import { SURFACES, tireRadialStiffness, TIRE_ROW_OFFSET, TIRE_FAN } from './tire.js';
const _v = new Vector3();
export class Vehicle extends Base {
  setFan(mode = '39', settings = {}) {
    const n = mode === 'Legacy' ? 13 : Number(mode) / 3;
    if (![3, 7, 13, 21].includes(n)) throw Error('Invalid tyre fan');
    this.transition = this.fan ? 1 : 0;
    this.mode = mode;
    // Minimum concentrates on the contact patch. Long chords between missed
    // rays would otherwise generate phantom load even in free flight.
    const arc = { 3: 36, 7: 80, 13: 80, 21: 80 }[n];
    this.fan =
      n === 13
        ? TIRE_FAN
        : Array.from({ length: n }, (_, i) => (((2 * i) / (n - 1) - 1) * arc * Math.PI) / 180);
    this._dRaw = this._dEnv = this._tS = null;
    this.queries ??= 0;
    this.contactMs ??= 0;
    for (const w of this.wheels) {
      if (mode === 'Legacy') {
        w.wetness = 0;
        w.sink = 0;
      }
      if (w.rayT.length === 3 * n) continue;
      w.rayPen = new Float32Array(3 * n);
      w.rayT = new Float64Array(3 * n);
      w.rayN = new Float64Array(3 * n);
      w.rayCol = Array(3 * n).fill(null);
      w.raySurfs = Array(3 * n).fill(SURFACES.dirt);
      w.raySurfAt = new Int32Array(3 * n).fill(-1);
    }
    const t = this.P.tire;
    this.stock ??= { stiff: t.kScale ?? 1, damp: t.damping ?? 650, psi: t.pressure, belt: 1, rim: 0.62 };
    this.goal = mode === 'Legacy' ? this.stock : { ...this.stock, ...settings };
    this.current ??= { ...this.goal };
    this.belt = this.current.belt;
  }
  applyInput(c, h) {
    // Keep the donor's reverse hold time, including for small pedal input
    // when returning to D. Opposing fingers request braking only.
    if (c.both) {
      this.forwardHold = 0;
      const arcade = this.arcadeAuto;
      this.arcadeAuto = false;
      this.revTimer = 0;
      super.applyInput(c, h);
      this.arcadeAuto = arcade;
      return;
    }
    if (
      this.arcadeAuto &&
      this.drivetrain.selector === 'R' &&
      c.throttle > 0.005 &&
      c.throttle <= 0.5 &&
      Math.abs(this.speed) < 0.8
    ) {
      this.forwardHold = (this.forwardHold || 0) + h;
      if (this.forwardHold > 0.45) this.drivetrain.setSelector('D');
    } else this.forwardHold = 0;
    super.applyInput(c, h);
  }
  step(h, c) {
    if (!this.fan) this.setFan();
    const u = this.current,
      t = this.P.tire;
    for (const key in this.stock) u[key] += (this.goal[key] - u[key]) * Math.min(1, h * 10);
    this.belt = u.belt;
    t.kScale = u.stiff;
    t.damping = u.damp;
    this.pressures.fill(u.psi);
    // Donor rim stop starts at 62% of available sidewall.
    this.rim ??= t.rimRadius;
    t.rimRadius = t.radius - ((t.radius - this.rim) * u.rim) / 0.62;
    // Progressive governor closes the throttle only. Downhill coasting stays free.
    if (this.P.limit && this.drivetrain.selector === 'D') {
      const cut = Math.min(1, Math.max(0, (this.P.limit - this.speed * 3.6 - 1) / 3));
      const pedal = this.drivetrain.range === 'low' ? c.throttle * (0.32 + 0.68 * c.throttle) : c.throttle;
      c = { ...c, throttle: pedal * cut };
    }
    for(const w of this.wheels){
      const bed=w.surf?.profile;
      const shear=bed&&w.contact?1-Math.exp(-Math.abs(w.slipVel)*.32):0;
      const old=w.remoulded||0;
      w.remoulded=old+(shear-old)*Math.min(1,h/(shear>old?.28:bed?.recovery??.18));
    }
    super.step(h, c);
    this.transition = Math.max(0, this.transition - h * 16);
  }
  castContact(w) {
    const t = performance.now();
    const prev = w.F0;
    if (this.mode === 'Legacy') {
      this.queries += 3 * TIRE_FAN.length;
      super.castContact(w);
    } else this.probe(w);
    if (this.transition && w.F0 > 0 && prev > 0) w.F0 += (prev - w.F0) * this.transition;
    if (this.mode !== 'Legacy' && w.surf?.mud && w.contact) {
      const d = (w.sink || 0) / this.R,
        shear = 1 - Math.exp(-Math.abs(w.slipVel) * 0.25),
        packed = w.compaction || 0;
      if(w.surf.profile){
        const churn=w.remoulded||0;
        w.crrRatio+=w.surf.profile.viscosity*(1.9*d*d+.54*d+.26*churn);
        w.muRatio*=Math.max(.43,1-.34*churn-.17*shear-.21*d+.12*packed*(1-shear));
      }else{
      // The base mud coefficient already contributes rolling resistance;
      // this term covers sinkage and remoulding only, at reduced strength.
      w.crrRatio += Math.min(6, 8 * d * d * (1 - 0.25 * packed)) + 0.69 * (d * (2.1 + 1.7 * d) + 0.18 * (w.wetness || 0));
      w.muRatio *= Math.max(0.48, Math.min(1.05, 1 - 0.4 * shear - 0.27 * d + 0.16 * packed * (1 - 0.55 * shear)));
    }
    }
    if(w.contact && w.surf?.snow){
      const pack=w.packedSnow||0;
      w.crrRatio*=1-.42*pack;
      w.muRatio*=1+.17*pack-.17*Math.min(1,Math.abs(w.slipVel)*.24);
    }
    const tyre=this.P.tire, pattern=tyre.tread;
    if(pattern) {
      const dry=pattern[0];
      if(w.surf?.ice)w.muRatio*=pattern[5]??dry;
      else if(w.surf?.snow){
        const loose=Math.min(1,w.surf.snow/.28)*(1-.66*(w.packedSnow||0));
        w.muRatio+=w.muRatio*(dry-1+loose*((pattern[6]??pattern[1])-dry));
      }else w.muRatio*=pattern[w.surf?.mud?1:0];
    }
    w.crrRatio*=(pattern?.[2]??1)*(tyre.roll??1);
    this.contactMs += performance.now() - t;
  }
  probe(w) {
    const FAN = this.fan,
      NF = FAN.length;
    const T = this.P.tire;
    const R = this.R,
      margin = 0.06,
      reach = NF === 3 ? R * 1.36 : NF === 7 ? R * 1.25 : R + margin;
    const ray = this.ray,
      rp = w.rayPen,
      rt = w.rayT,
      rn = w.rayN,
      rc = w.rayCol;
    const crown = ((T.crown || 0) * R) / T.radius;
    let any = false;
    for (let r = 0; r < 3; r++) {
      const row = r - 1,
        o = row * TIRE_ROW_OFFSET * T.width,
        Rr = R - (row ? crown : 0);
      const ox = w.hub.x + w.spinAxis.x * o,
        oy = w.hub.y + w.spinAxis.y * o,
        oz = w.hub.z + w.spinAxis.z * o;
      for (let k = 0; k < NF; k++) {
        const th = FAN[k],
          i = r * NF + k;
        const cs = Math.cos(th),
          sn = Math.sin(th);
        ray.origin.x = ox;
        ray.origin.y = oy;
        ray.origin.z = oz;
        ray.dir.x = -w.up.x * cs + w.fwd.x * sn;
        ray.dir.y = -w.up.y * cs + w.fwd.y * sn;
        ray.dir.z = -w.up.z * cs + w.fwd.z * sn;
        this.queries++;
        const hit = this.world.castRayAndGetNormal(
          ray,
          reach,
          true,
          undefined,
          undefined,
          undefined,
          this.body,
        );
        if (!hit) {
          rn[i] = 0;
          rt[i] = reach;
          rc[i] = null;
          rp[i] = Rr - rt[i];
          continue;
        }
        rt[i] = hit.timeOfImpact;
        rc[i] = hit.collider;
        rn[i] = hit.normal.x * w.spinAxis.x + hit.normal.y * w.spinAxis.y + hit.normal.z * w.spinAxis.z;
        rp[i] = Rr - hit.timeOfImpact;
        any = true;
      }
    }
    if (!any) {
      w.contact = false;
      w.pen = -1;
      w.collider = null;
      w.F0 = 0;
      return;
    }
    const kt = tireRadialStiffness(this.pressures[w.axle.front ? 0 : 1], T.kScale ?? 1);
    const K = (kt * Math.sqrt(R / (2 * (1 + this.belt))) * (2 / Math.PI)) / 3;
    const r0 = this.integrateTyre(w, K, crown, 0, true);
    if (r0 > 0) {
      const r1 = this.integrateTyre(w, K, crown, 0.002, false);
      w.kEff = Math.max(0.2 * kt, Math.min(4 * kt, (r1 - r0) / 0.002));
      w.F0 = r0;
    } else {
      let nx = 0,
        ny = 0,
        nz = 0,
        sw = 0,
        maxPen = -1e9,
        kMax = 0;
      for (let i = 0; i < 3 * NF; i++) {
        if (!rc[i] || rp[i] < -margin) continue;
        const pen = rp[i],
          wg = (pen + margin) * (pen + margin),
          th = FAN[i % NF];
        const cs = Math.cos(th),
          sn = Math.sin(th);
        nx += (w.up.x * cs - w.fwd.x * sn) * wg;
        ny += (w.up.y * cs - w.fwd.y * sn) * wg;
        nz += (w.up.z * cs - w.fwd.z * sn) * wg;
        sw += wg;
        if (pen > maxPen) {
          maxPen = pen;
          kMax = i;
        }
      }
      w.n.set(nx, ny, nz).normalize();
      w.pen = maxPen;
      w.latOff = 0;
      w.F0 = 0;
      w.kEff = kt;
      w.muRatio = 1;
      w.crrRatio = 1;
      w.P.copy(w.hub).addScaledVector(w.n, -R);
      w.collider = rc[kMax];
      w.surf = this.surfaceAt(rc[kMax], w.P) || SURFACES.dirt;
    }
    w.pen0 = w.pen;
    w.contact = w.pen > -margin;
  }

  integrateTyre(w, K, crown, shift, full) {
    if (this.mode === 'Legacy') return super.integrateTyre(w, K, crown, shift, full);
    const FAN = this.fan,
      NF = FAN.length;
    const T = this.P.tire,
      R = this.R,
      rt = w.rayT,
      rc = w.rayCol,
      rn = w.rayN,
      M = Math.max(4, Math.ceil(72 / (NF - 1))),
      NS = (NF - 1) * M;
    const up = w.up,
      fw = w.fwd,
      sa = w.spinAxis;
    const nu = full ? 0 : w.n.dot(up),
      nf = full ? 0 : w.n.dot(fw);
    const dr = this._dRaw || (this._dRaw = new Float64Array(NS)),
      de = this._dEnv || (this._dEnv = new Float64Array(NS));
    const tt = this._tS || (this._tS = new Float64Array(NS));
    const dth = (FAN[1] - FAN[0]) / M,
      a = R / (2 * this.belt);
    let fx = 0,
      fy = 0,
      fz = 0,
      sq = 0,
      cx = 0,
      cy = 0,
      cz = 0,
      lat = 0,
      snl = 0,
      dMax = -1e9,
      iMax = -1,
      fN = 0;
    let mu = 0,
      crr = 0;
    for (let r = 0; r < 3; r++) {
      const row = r - 1,
        o = row * TIRE_ROW_OFFSET * T.width,
        Rr = R - (row ? crown : 0);
      const edge = row ? (0.5 - TIRE_ROW_OFFSET) * T.width : 0;
      let rowMax = -1e9;
      for (let k = 0; k < NF - 1; k++) {
        const i = r * NF + k,
          t0 = rt[i],
          t1 = rt[i + 1];
        const sh = edge && rc[i] && rc[i + 1] ? edge * Math.max(0, -row * 0.5 * (rn[i] + rn[i + 1])) : 0;
        const clear = Math.min(t0, t1) - shift >= Rr + 0.15;
        const th0 = FAN[k],
          th1 = FAN[k + 1];
        const h0x = t0 * Math.sin(th0),
          h0y = -t0 * Math.cos(th0),
          ex = t1 * Math.sin(th1) - h0x,
          ey = -t1 * Math.cos(th1) - h0y;
        for (let m = 0; m < M; m++) {
          const j = k * M + m;
          if (clear) {
            dr[j] = -1;
            tt[j] = R;
            continue;
          }
          const th = th0 + (m + 0.5) * dth,
            ux = Math.sin(th),
            uy = -Math.cos(th);
          const den = ux * ey - uy * ex;
          const t = Math.abs(den) > 1e-9 ? (h0x * ey - h0y * ex) / den : t0 + ((t1 - t0) * (m + 0.5)) / M;
          let d = Rr - t + sh;
          if (shift) d += shift * (nu * Math.cos(th) - nf * ux);
          dr[j] = d;
          tt[j] = t;
          if (d > rowMax) rowMax = d;
        }
      }
      let jLo = NS,
        jHi = -1;
      if (rowMax > 0)
        for (let j = 0; j < NS; j++)
          if (dr[j] > 0) {
            if (j < jLo) jLo = j;
            jHi = j;
          }
      const W = rowMax > 0 ? Math.ceil(Math.sqrt(rowMax / a) / dth) : 0;
      const j0 = Math.max(0, jLo - W),
        j1 = Math.min(NS - 1, jHi + W);
      if (full) for (let j = 0; j < NS; j++) de[j] = dr[j];
      for (let j = j0; j <= j1; j++) {
        let best = dr[j];
        for (let q = 1; ; q++) {
          const pen = a * (q * dth) * (q * dth);
          if (pen >= rowMax - best) break;
          if (j - q >= 0 && dr[j - q] - pen > best) best = dr[j - q] - pen;
          if (j + q < NS && dr[j + q] - pen > best) best = dr[j + q] - pen;
          if (j - q < 0 && j + q >= NS) break;
        }
        de[j] = best;
      }
      if (full) {
        for (let k = 0; k < NF; k++) {
          const jl = k * M - 1,
            jr = k * M;
          const v = jl < 0 ? de[jr] : jr >= NS ? de[jl] : 0.5 * (de[jl] + de[jr]);
          w.rayPen[r * NF + k] =
            rc[r * NF + k] || v > 0 ? Math.max(v, w.rayPen[r * NF + k] > 0 ? 0 : -0.06) : -0.06;
        }
      }
      for (let j = j0; j <= j1; j++) {
        const d = de[j];
        if (d <= 0) continue;
        const k = (j / M) | 0,
          m = j - k * M,
          i = r * NF + k;
        const th = FAN[k] + (m + 0.5) * dth,
          cs = Math.cos(th),
          sn = Math.sin(th);
        const qf = K * Math.sqrt(d) * dth;
        if (!full) {
          fN += qf * (nu * cs - nf * sn);
          continue;
        }
        const dx = up.x * cs - fw.x * sn,
          dy = up.y * cs - fw.y * sn,
          dz = up.z * cs - fw.z * sn;
        fx += qf * dx;
        fy += qf * dy;
        fz += qf * dz;
        sq += qf;
        const t = Rr - d;
        cx += qf * (sa.x * o - dx * t);
        cy += qf * (sa.y * o - dy * t);
        cz += qf * (sa.z * o - dz * t);
        lat += qf * o;
        snl += qf * (rn[i] + ((rn[Math.min(i + 1, r * NF + NF - 1)] - rn[i]) * (m + 0.5)) / M);
        if (d > dMax) {
          dMax = d;
          iMax = (m + 0.5) / M < 0.5 ? i : i + 1;
        }
        const si = rc[i] && (!rc[i + 1] || rt[i] <= rt[i + 1]) ? i : rc[i + 1] ? i + 1 : -1;
        if (si >= 0) {
          const sf = this.raySurf(w, si);
          mu += qf * sf.mu;
          crr += qf * sf.crr;
        }
      }
    }
    if (!full) return fN;
    if (sq <= 0) return 0;
    const F = Math.hypot(fx, fy, fz);
    const n = w.n.set(fx / F, fy / F, fz / F);
    const sl = Math.max(-0.99, Math.min(0.99, snl / sq));
    n.multiplyScalar(Math.sqrt(1 - sl * sl))
      .addScaledVector(sa, sl)
      .normalize();
    w.pen = dMax;
    w.latOff = lat / sq;
    w.P.set(w.hub.x + cx / sq, w.hub.y + cy / sq, w.hub.z + cz / sq);
    if (iMax < 0 || !rc[iMax]) iMax = rc.findIndex(Boolean);
    w.collider = rc[iMax];
    w.surf = this.raySurf(w, iMax);
    w.muRatio = mu > 0 ? mu / sq / w.surf.mu : 1;
    w.crrRatio = crr > 0 ? crr / sq / w.surf.crr : 1;
    return F;
  }

  raySurf(w, i) {
    if (this.mode === 'Legacy') return super.raySurf(w, i);
    const FAN = this.fan,
      NF = FAN.length;
    if (w.raySurfAt[i] !== this.stepNo) {
      w.raySurfAt[i] = this.stepNo;
      const t = w.rayT[i],
        th = FAN[i % NF],
        o = (((i / NF) | 0) - 1) * TIRE_ROW_OFFSET * this.P.tire.width;
      const cs = Math.cos(th),
        sn = Math.sin(th);
      _v.copy(w.hub)
        .addScaledVector(w.spinAxis, o)
        .addScaledVector(w.up, -cs * t)
        .addScaledVector(w.fwd, sn * t);
      w.raySurfs[i] = (w.rayCol[i] && this.surfaceAt(w.rayCol[i], _v)) || SURFACES.dirt;
    }
    return w.raySurfs[i];
  }
}
