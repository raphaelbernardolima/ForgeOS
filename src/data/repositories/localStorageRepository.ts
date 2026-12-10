/**
 * ForgeOS — Local Storage Persistence Repository
 * Decouples data persistence from React state/context so IndexedDB, `.forge` file
 * import/export, or Supabase cloud sync can be swapped in transparently.
 */

export interface PersistenceRepository {
  load<T>(key: string, fallback: T): T;
  save<T>(key: string, value: T): boolean;
  remove(key: string): void;
}

const NAMESPACE = 'forgeos:v1:';

export const localStorageRepository: PersistenceRepository = {
  load<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    try {
      const raw = window.localStorage.getItem(`${NAMESPACE}${key}`);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  save<T>(key: string, value: T): boolean {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    try {
      window.localStorage.setItem(`${NAMESPACE}${key}`, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  remove(key: string): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.removeItem(`${NAMESPACE}${key}`);
    } catch {
      // Ignore storage removal errors in restricted browser contexts
    }
  },
};
