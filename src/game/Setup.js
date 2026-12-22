import { makeCarParams } from '../vehicle/carParams.js';
import { applySetup, sanitize, useCar } from '../vehicle/tuning.js';
useCar('defender');
export const stock = { paint: 0x116044, size: 33, lift: 0, rate: 1 };
export function configure(opts = {}) {
  const cfg = { ...stock, ...opts },
    P = makeCarParams('defender');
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
  P.paint = cfg.paint;
  P.lift = cfg.lift;
  return P;
}
export function selectDrive(v, low, locks) {
  const d = v.drivetrain,
    p = v.P;
  if (Math.abs(v.speed) > 1.35 || d.shift || Math.max(...Array.from(d.w).slice(2, 6).map(Math.abs)) > 9)
    return false;
  if ((d.range === 'low') !== low) {
    if (!d.roadRatios) d.roadRatios = p.auto.ratios;
    p.auto.ratios = low ? [d.roadRatios[0]] : d.roadRatios;
    p.transfer.low = 4.9;
    d.autoGear = 1;
    d.toggleRange(v.speed);
    d.updateInertia();
  }
  if (d.canLockCentre) d.centerLock = locks.center;
  if (d.canLock) {
    d.frontLock = locks.front;
    d.rearLock = locks.rear;
  }
  return true;
}
export const together = (on) => ({ center: on, front: on, rear: on });
