import { describe, it, expect } from 'vitest';
import { cutOpeningInWall, type CadElement3D } from '@/engine';

function makeWall(): CadElement3D {
  return {
    id: 'wall-1',
    name: 'Parede Sala',
    layer: 'custom',
    positionMm: [0, 1400, 0],
    sizeMm: [4000, 2800, 150],
    rotationRad: [0, 0, 0],
    material: 'plaster-white',
    profileType: 'solid-box',
    hollowProfile: false,
    wallThicknessMm: 150,
    visible: true,
    locked: false,
    isParametric: false,
  };
}

describe('CSG Architectural Wall Cutout Engine', () => {
  it('splits a wall into 4 exact pieces (Left, Right, Sill, Header) around a centered window', () => {
    const wall = makeWall();
    const windowBox: CadElement3D = {
      ...wall,
      id: 'win-1',
      name: 'Janela',
      positionMm: [0, 1600, 0],
      sizeMm: [1600, 1200, 100],
      material: 'clear-glass',
    };

    const result = cutOpeningInWall(wall, windowBox);
    expect(result).not.toBeNull();
    expect(result).toHaveLength(4);

    const names = result!.map((r) => r.name);
    expect(names.some((n) => n.includes('Esq.'))).toBe(true);
    expect(names.some((n) => n.includes('Dir.'))).toBe(true);
    expect(names.some((n) => n.includes('Peitoril'))).toBe(true);
    expect(names.some((n) => n.includes('Verga'))).toBe(true);
  });

  it('splits a wall into 3 pieces (Left, Right, Header — no sill) around a ground-level door', () => {
    const wall = makeWall();
    const doorBox: CadElement3D = {
      ...wall,
      id: 'door-1',
      name: 'Porta',
      positionMm: [0, 1100, 0],
      sizeMm: [1000, 2200, 100],
      material: 'oak-wood',
    };

    const result = cutOpeningInWall(wall, doorBox);
    expect(result).not.toBeNull();
    expect(result).toHaveLength(3);
    expect(result!.some((r) => r.name.includes('Peitoril'))).toBe(false);
    expect(result!.some((r) => r.name.includes('Verga'))).toBe(true);
  });

  it('returns null when opening does not intersect the wall', () => {
    const wall = makeWall();
    const farBox: CadElement3D = {
      ...wall,
      id: 'far-1',
      positionMm: [0, 1000, 3000],
      sizeMm: [1000, 1000, 100],
    };

    expect(cutOpeningInWall(wall, farBox)).toBeNull();
  });
});
