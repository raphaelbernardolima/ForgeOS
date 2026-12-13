import { describe, expect, it } from 'vitest';
import { resolveLiveCutouts } from '../liveCutouts';
import { buildElementBufferGeometry } from '../meshCsgKernel';
import type { CadElement3D } from '../parametricBuilder';

const WALL: CadElement3D = {
  id: 'wall-main',
  name: 'Parede Alvenaria',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [0, 1400, 0],
  sizeMm: [4000, 2800, 180],
  rotationRad: [0, 0, 0],
  material: 'plaster-white',
  hollowProfile: false,
  wallThicknessMm: 180,
  visible: true,
  locked: false,
  isParametric: false,
};

const WINDOW_CUTTER: CadElement3D = {
  id: 'win-1',
  name: 'Janela Panorâmica',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [0, 1600, 0],
  sizeMm: [1600, 1200, 60],
  rotationRad: [0, 0, 0],
  material: 'clear-glass',
  isOpeningCutter: true,
  hollowProfile: false,
  wallThicknessMm: 60,
  visible: true,
  locked: false,
  isParametric: false,
};

describe('resolveLiveCutouts (Non-Destructive Live Window/Door Wall Cutouts)', () => {
  it('automatically punches a live BVH-CSG hole when a window overlaps a wall', () => {
    const resolved = resolveLiveCutouts([WALL, WINDOW_CUTTER]);
    const cutWall = resolved.find((e) => e.id === 'wall-main')!;
    expect(cutWall.shapeType).toBe('csg-mesh');
    expect(cutWall.csgRecipe?.op).toBe('subtract');

    const geo = buildElementBufferGeometry(cutWall);
    // A punctured wall has far more triangles than a plain 12-triangle solid box (36 verts)
    expect(geo.attributes.position.count).toBeGreaterThan(48);
    geo.dispose();
  });

  it('heals the wall back to a solid box automatically when the window moves away', () => {
    const movedWindow: CadElement3D = {
      ...WINDOW_CUTTER,
      positionMm: [0, 1600, 4000],
    };
    const resolved = resolveLiveCutouts([WALL, movedWindow]);
    const healedWall = resolved.find((e) => e.id === 'wall-main')!;
    expect(healedWall.shapeType).toBe('box');
    expect(healedWall.csgRecipe).toBeUndefined();
  });

  it('chains multiple live openings (door + window) cleanly on the same wall', () => {
    const doorCutter: CadElement3D = {
      ...WINDOW_CUTTER,
      id: 'door-1',
      positionMm: [-1200, 1100, 0],
      sizeMm: [900, 2200, 60],
    };
    const resolved = resolveLiveCutouts([WALL, WINDOW_CUTTER, doorCutter]);
    const cutWall = resolved.find((e) => e.id === 'wall-main')!;
    expect(cutWall.shapeType).toBe('csg-mesh');
    expect(cutWall.csgRecipe?.base.shapeType).toBe('csg-mesh');
  });
});
