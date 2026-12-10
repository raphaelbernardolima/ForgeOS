import { describe, expect, it } from 'vitest';
import { computeFacePushPullPatch } from '../facePushPull';
import type { CadElement3D } from '../parametricBuilder';

const BASE_BOX: CadElement3D = {
  id: 'box-1',
  name: 'Bloco Base',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [1000, 500, 0],
  sizeMm: [1000, 1000, 600],
  rotationRad: [0, 0, 0],
  material: 'concrete',
  wallThicknessMm: 100,
  hollowProfile: false,
  isParametric: false,
  locked: false,
  visible: true,
};

describe('computeFacePushPullPatch (Real SketchUp Single-Face Push/Pull)', () => {
  it('pulls the +X face outward while keeping the -X face anchored at X=500mm', () => {
    const patch = computeFacePushPullPatch(BASE_BOX, 0, 1, 400);
    // Original -X face was 1000 - 500 = 500mm; +X was 1500mm -> new +X should be 1900mm
    expect(patch.sizeMm).toEqual([1400, 1000, 600]);
    expect(patch.positionMm).toEqual([1200, 500, 0]);
    expect(patch.positionMm[0] - patch.sizeMm[0] / 2).toBe(500);
    expect(patch.positionMm[0] + patch.sizeMm[0] / 2).toBe(1900);
  });

  it('pulls the +Y top face upward while keeping the bottom face anchored at Y=0mm', () => {
    const patch = computeFacePushPullPatch(BASE_BOX, 1, 1, 600);
    expect(patch.sizeMm).toEqual([1000, 1600, 600]);
    expect(patch.positionMm).toEqual([1000, 800, 0]);
    expect(patch.positionMm[1] - patch.sizeMm[1] / 2).toBe(0);
  });

  it('pushes the -Z face inward and clamps cleanly to minSizeMm = 20mm', () => {
    const patch = computeFacePushPullPatch(BASE_BOX, 2, -1, -2000, 20);
    expect(patch.sizeMm[2]).toBe(20);
    // Original +Z face was +300mm; should stay anchored at +300mm -> center Z = +290mm
    expect(patch.positionMm[2] + patch.sizeMm[2] / 2).toBe(300);
    expect(patch.appliedDeltaMm).toBe(-580);
  });

  it('shifts center along the world-rotated face normal when rotated 90 degrees around Y', () => {
    const rotated: CadElement3D = {
      ...BASE_BOX,
      rotationRad: [0, Math.PI / 2, 0],
    };
    // Rotating local +X by +90 deg around Y maps +X to world -Z
    const patch = computeFacePushPullPatch(rotated, 0, 1, 400);
    expect(patch.sizeMm[0]).toBe(1400);
    expect(patch.positionMm[0]).toBe(1000);
    expect(patch.positionMm[2]).toBe(-200);
  });
});
