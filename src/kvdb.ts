import { parkDate } from './datetime';
import { STORAGE_NAMESPACE, type StorageKey } from './storageNamespace';

interface DailyValue<T> {
  value: T;
  date: string;
}

export default {
  /** Exact values for scoped transactional restore and byte-for-byte recovery. */
  raw(key: StorageKey): string | null {
    return localStorage.getItem(key);
  },
  setRaw(key: StorageKey, raw: string | null): void {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
  },
  get<T = unknown>(key: StorageKey) {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '') as T;
    } catch {
      return undefined;
    }
  },

  set<T = unknown>(key: StorageKey, value: T) {
    localStorage.setItem(key, JSON.stringify(value));
  },

  delete(key: StorageKey) {
    localStorage.removeItem(key);
  },

  clear() {
    localStorage.clear();
  },

  /**
   * Every key under this build's namespace, with its raw stored string.
   *
   * For the backup, which is the one caller that needs to enumerate. The store
   * belongs to Disney's website, which keeps data of its own there, and another
   * AutoLL build on the same phone keeps its keys there too -- so this never
   * returns a key outside this build's namespace, and the filter lives here, at
   * the boundary, rather than in each caller.
   */
  entries(): [StorageKey, string][] {
    const out: [StorageKey, string][] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === null || !key.startsWith(STORAGE_NAMESPACE)) continue;
      const raw = localStorage.getItem(key);
      if (raw !== null) out.push([key as StorageKey, raw]);
    }
    return out;
  },

  getDaily<T = unknown>(key: StorageKey) {
    // A string, number, or array is a different generation of this key.
    // Destructuring it used to throw during the first render and leave a
    // blank page. Wrong shapes read as "nothing saved today".
    const stored = this.get<unknown>(key);
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
      return undefined;
    }
    const { date, value } = stored as Partial<DailyValue<T>>;
    try {
      return date === parkDate() ? value : undefined;
    } catch {
      return undefined;
    }
  },

  /**
   * Drop this build's keys only.
   *
   * `clear()` would also erase Disney's own entries in the same store. A
   * startup failure offers this so a bad saved value can be discarded without
   * that.
   */
  clearOwned(): string[] {
    const dropped: string[] = [];
    try {
      for (const [key] of this.entries()) {
        this.delete(key);
        dropped.push(key);
      }
    } catch (error) {
      console.error(error);
    }
    try {
      const session: string[] = [];
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith(STORAGE_NAMESPACE)) session.push(key);
      }
      for (const key of session) {
        sessionStorage.removeItem(key);
        dropped.push(key);
      }
    } catch (error) {
      console.error(error);
    }
    return dropped;
  },

  setDaily<T = unknown>(key: StorageKey, value: T) {
    this.set<DailyValue<T>>(key, { date: parkDate(), value });
  },
};
