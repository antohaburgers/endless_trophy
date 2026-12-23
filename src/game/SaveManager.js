const KEY = 'endless-trophy.journey.v1';
const VERSION = 1;

export class SaveManager {
  constructor(storage = globalThis.localStorage, key = KEY) { this.storage = storage; this.key = key; }
  load() {
    try {
      const value = JSON.parse(this.storage.getItem(this.key) || 'null');
      if (!value || value.version !== VERSION || !Number.isFinite(value.seed) || !value.position) return null;
      return value;
    } catch { return null; }
  }
  save(data) {
    try {
      this.storage.setItem(this.key, JSON.stringify({ ...data, version: VERSION, savedAt: Date.now() }));
      return true;
    } catch { return false; }
  }
  clear() { try { this.storage.removeItem(this.key); } catch {} }
}

export const SAVE_VERSION = VERSION;
