import { describe, it, expect, beforeEach } from 'vitest';
import { projectsRepository, type SavedForgeProject } from '@/data/repositories/projectsRepository';
import { DEFAULT_MODEL_CONFIG } from '@/engine';

describe('projectsRepository (Multi-Project Persistence)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, lists, and removes multiple 3D CAD projects cleanly', async () => {
    const p1: SavedForgeProject = {
      id: 'proj-1',
      name: 'Pergolado Jardins',
      modelCode: 'ARCH-PERGOLA',
      updatedAt: '2026-12-09T20:00:00.000Z',
      config: DEFAULT_MODEL_CONFIG,
      customElements: [],
    };
    const p2: SavedForgeProject = {
      id: 'proj-2',
      name: 'Escada Loft',
      modelCode: 'BLONDEL-STAIR',
      updatedAt: '2026-12-09T21:00:00.000Z',
      config: { ...DEFAULT_MODEL_CONFIG, template: 'stair-spine' },
      customElements: [],
    };

    await projectsRepository.save(p1);
    await projectsRepository.save(p2);

    const list = await projectsRepository.list();
    expect(list.length).toBe(2);

    await projectsRepository.remove('proj-1');
    const afterDelete = await projectsRepository.list();
    expect(afterDelete.length).toBe(1);
    expect(afterDelete[0].id).toBe('proj-2');
  });
});
