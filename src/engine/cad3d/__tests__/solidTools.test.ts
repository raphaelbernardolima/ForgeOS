import { describe, expect, it } from 'vitest';
import { booleanIntersect3D, booleanSubtract3D, booleanUnion3D } from '../solidTools';
import type { CadElement3D } from '../parametricBuilder';

const BASE_BLOCK: CadElement3D = {
  id: 'block-a',
  name: 'Bloco A',
  layer: 'custom',
  positionMm: [0, 500, 0],
  sizeMm: [2000, 1000, 1000],
  rotationRad: [0, 0, 0],
  material: 'concrete',
  hollowProfile: false,
  wallThicknessMm: 100,
  visible: true,
  locked: false,
  isParametric: false,
};

const CUTTER_BLOCK: CadElement3D = {
  ...BASE_BLOCK,
  id: 'block-b',
  name: 'Cortador B',
  positionMm: [0, 500, 0],
  sizeMm: [600, 400, 1200],
};

describe('Solid Tools 3D Booleans (Subtract, Intersect, Union)', () => {
  it('subtracts a through-opening from a solid into exact non-overlapping sub-solids', () => {
    const pieces = booleanSubtract3D(BASE_BLOCK, CUTTER_BLOCK);
    expect(pieces).not.toBeNull();
    // Left, Right, Bottom, Top (Back & Front are fully pierced through Z)
    expect(pieces!.length).toBe(4);
    const totalVol = pieces!.reduce(
      (acc, p) => acc + p.sizeMm[0] * p.sizeMm[1] * p.sizeMm[2],
      0,
    );
    const expectedVol = 2000 * 1000 * 1000 - 600 * 400 * 1000;
    expect(totalVol).toBe(expectedVol);
  });

  it('computes the exact overlapping volume for booleanIntersect3D', () => {
    const inter = booleanIntersect3D(BASE_BLOCK, CUTTER_BLOCK);
    expect(inter).not.toBeNull();
    expect(inter!.sizeMm).toEqual([600, 400, 1000]);
  });

  it('computes the unified bounding solid for booleanUnion3D', () => {
    const shifted: CadElement3D = {
      ...BASE_BLOCK,
      id: 'block-c',
      positionMm: [1000, 500, 0],
    };
    const union = booleanUnion3D(BASE_BLOCK, shifted);
    expect(union.sizeMm).toEqual([3000, 1000, 1000]);
  });
});
