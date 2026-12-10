import { describe, expect, it } from 'vitest';
import { detectClashes3D } from '../clashDetection';
import type { CadElement3D } from '../../cad3d/parametricBuilder';

const EL_A: CadElement3D = {
  id: 'a',
  name: 'Viga A',
  layer: 'frame',
  positionMm: [0, 1000, 0],
  sizeMm: [2000, 200, 200],
  rotationRad: [0, 0, 0],
  material: 'carbon-steel',
  hollowProfile: true,
  wallThicknessMm: 3,
  visible: true,
  locked: false,
  isParametric: false,
};

describe('detectClashes3D (Navisworks-style BIM Clash Detection)', () => {
  it('detects hard volumetric clashes between intersecting elements', () => {
    const elB: CadElement3D = {
      ...EL_A,
      id: 'b',
      name: 'Pilar B',
      positionMm: [0, 1000, 0],
      sizeMm: [200, 2000, 200],
    };
    const report = detectClashes3D([EL_A, elB]);
    expect(report.totalClashes).toBe(1);
    expect(report.hardCount).toBe(1);
    expect(report.clashes[0].overlapVolumeCm3).toBe(8000);
  });

  it('ignores normal face-to-face touches within tolerance (12 mm)', () => {
    const touching: CadElement3D = {
      ...EL_A,
      id: 'c',
      name: 'Viga C Encostada',
      positionMm: [2000, 1000, 0],
    };
    const report = detectClashes3D([EL_A, touching]);
    expect(report.totalClashes).toBe(0);
  });
});
