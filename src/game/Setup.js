import { parts, validate } from './Parts.js';
import { install } from './Motors.js';
import { fleet, kit, configureBeamRig } from './Fleet.js';
import { makeCarParams } from '../vehicle/carParams.js';
import { wheelMass, applySetup, sanitize, useCar } from '../vehicle/tuning.js';
useCar('defender');
export const stock = kit();
export function configure(opts = {}) {
  let cfg = kit(opts.id, opts);
  try {
    cfg = validate(cfg);
  } catch {
    cfg = kit(cfg.id);
  }
  const P = makeCarParams('defender');
  P.id = cfg.id;
  P.profile = fleet[cfg.id];
  P.paint = cfg.paint;
  P.lift = cfg.lift;
  if (cfg.id !== 'lc') {
    configureBeamRig(P, cfg);
    if (cfg.parts?.engine) install(P, cfg.parts.engine);
    return parts(P, cfg.parts);
  }
  if (cfg.size !== 33 || cfg.lift || cfg.rate !== 1) {
    const preset = sanitize({ tyres: { size: cfg.size }, suspension: { lift: cfg.lift } });
    const tuned = makeCarParams('defender');
    applySetup(tuned, preset);
    P.tire = tuned.tire;
    P.com = tuned.com;
    P.bodyInertia = tuned.bodyInertia;
    for (const [i, a] of P.axles.entries()) {
      a.mass = tuned.axles[i].mass;
      a.droopY = tuned.axles[i].droopY;
      a.bump *= Math.sqrt(cfg.rate);
      a.rebound *= Math.sqrt(cfg.rate);
    }
  }
  for (const a of P.axles) a.k = 50000 * cfg.rate;
  P.tire.mass = wheelMass(P.tire.size, P.tire.widthIn);
  if (cfg.parts?.engine) install(P, cfg.parts.engine);
  return parts(P, cfg.parts);
}
export function selectDrive(v, low, locks) {
  const d = v.drivetrain,
    p = v.P;
  if (Math.abs(v.speed) > 1.35 || d.shift || Math.max(...Array.from(d.w).slice(2, 6).map(Math.abs)) > 9)
    return false;
  if (p.drive.layout === 'parttime') d.rwd = false;
  if ((d.range === 'low') !== low) {
    if (!d.roadRatios) d.roadRatios = p.auto.ratios;
    p.auto.ratios = low ? [d.roadRatios[0]] : d.roadRatios;
    if (!p.tuned && p.id === 'lc') p.transfer.low = 4.9;
    d.autoGear = 1;
    d.toggleRange(v.speed);
    d.updateInertia();
  }
  if (d.canLockCentre) d.centerLock = (!p.centerMode || p.centerMode === 'switch') && locks.center;
  if (d.canLock) {
    d.requested = locks.front;
    d.frontLock = lock(p.axles[0], locks.front);
    d.rearLock = lock(p.axles[1], locks.rear);
  }
  return true;
}
export const together = (on) => ({ center: on, front: on, rear: on });
const lock = (a, on) => a.mode === 'locked' || ((!a.mode || a.mode === 'switch') && on);
