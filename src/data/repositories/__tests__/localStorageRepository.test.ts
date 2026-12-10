import { describe, it, expect, beforeEach } from 'vitest';
import { localStorageRepository } from '@/data/repositories/localStorageRepository';

describe('localStorageRepository', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns fallback when key does not exist', () => {
    expect(localStorageRepository.load('missing', { count: 0 })).toEqual({ count: 0 });
  });

  it('persists and loads structured payloads', () => {
    const saved = localStorageRepository.save('project', { name: 'G-750 Vanguard', widthMm: 3500 });
    expect(saved).toBe(true);
    expect(localStorageRepository.load('project', null)).toEqual({
      name: 'G-750 Vanguard',
      widthMm: 3500,
    });
  });

  it('recovers safely from corrupted JSON', () => {
    window.localStorage.setItem('forgeos:v1:broken', '{not-valid-json');
    expect(localStorageRepository.load('broken', ['fallback'])).toEqual(['fallback']);
  });

  it('removes stored keys cleanly', () => {
    localStorageRepository.save('temp', 123);
    localStorageRepository.remove('temp');
    expect(localStorageRepository.load('temp', 0)).toBe(0);
  });
});
