/**
 * ForgeOS — Multi-Project Local Repository (IndexedDB with automatic localStorage fallback)
 * Stores multiple 3D CAD projects with automatic PNG thumbnails and version metadata.
 */

import type { CadElement3D, ParametricModelConfig } from '@/engine';
import { localStorageRepository } from './localStorageRepository';

export interface SavedForgeProject {
  id: string;
  name: string;
  modelCode: string;
  updatedAt: string;
  thumbnailDataUrl?: string;
  config: ParametricModelConfig;
  customElements: CadElement3D[];
}

const DB_NAME = 'forgeos-projects-db';
const STORE_NAME = 'projects';
const FALLBACK_KEY = 'saved-projects-list';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export const projectsRepository = {
  async list(): Promise<SavedForgeProject[]> {
    const db = await openDb();
    if (!db) {
      return localStorageRepository.load<SavedForgeProject[]>(FALLBACK_KEY, []);
    }
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as SavedForgeProject[]) ?? [];
        items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(items);
      };
      req.onerror = () => resolve([]);
    });
  },

  async save(project: SavedForgeProject): Promise<void> {
    const db = await openDb();
    if (!db) {
      const current = localStorageRepository.load<SavedForgeProject[]>(FALLBACK_KEY, []);
      const filtered = current.filter((p) => p.id !== project.id);
      localStorageRepository.save(FALLBACK_KEY, [project, ...filtered]);
      return;
    }
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  },

  async remove(id: string): Promise<void> {
    const db = await openDb();
    if (!db) {
      const current = localStorageRepository.load<SavedForgeProject[]>(FALLBACK_KEY, []);
      localStorageRepository.save(
        FALLBACK_KEY,
        current.filter((p) => p.id !== id),
      );
      return;
    }
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  },
};
