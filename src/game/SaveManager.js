const KEY = 'endless-trophy.journey.v1';
const VERSION = 1;

export class SaveManager {
  constructor(storage = globalThis.localStorage) { this.storage = storage; }
  load() {
    try {
      const value = JSON.parse(this.storage.getItem(KEY) || 'null');
      if (!value || value.version !== VERSION || !Number.isFinite(value.seed) || !value.position) return null;
      return value;
    } catch { return null; }
  }
  save(data) {
    try {
      this.storage.setItem(KEY, JSON.stringify({ ...data, version: VERSION, savedAt: Date.now() }));
      return true;
    } catch { return false; }
  }
  clear() { try { this.storage.removeItem(KEY); } catch {} }
}

export const SAVE_VERSION = VERSION;
