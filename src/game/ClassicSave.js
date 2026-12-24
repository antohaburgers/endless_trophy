export const CLASSIC_GENERATOR = 12;

// Soil cells, exact poses and checkpoint coordinates belong to the old geometry.
export function moveToClassic(saved, storage, backupKey = 'endless-trophy.before-classic-plus', target = CLASSIC_GENERATOR) {
  if (!saved || saved.generator === target) return saved;
  try {
    if (!storage.getItem(backupKey)) storage.setItem(backupKey, JSON.stringify(saved));
  } catch {}
  const supplied = Number.isFinite(saved.distance) ? saved.distance : 0;
  const distance = Math.floor((supplied + 30) / 60) * 60 - 24;
  const previous = saved.stats || {};
  return {
    ...saved, distance, progress: Math.max(supplied, Number(saved.progress) || 0),
    yaw: 0, lastSafe: null, rotation: null, soil: [],
    stats: { ...previous, previousSections: (previous.previousSections || 0) +
      (Array.isArray(previous.done) ? previous.done.length : 0), done: [], waded: null, started: null,
      lastNaturalRiver: null, inverted: false, alt: null },
  };
}
