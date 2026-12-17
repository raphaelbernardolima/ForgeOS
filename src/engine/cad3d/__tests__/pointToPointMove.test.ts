import { describe, expect, it } from 'vitest';
import { computePointToPointPosition, getElement3DSnapTargets } from '../pointToPointMove';
import type { CadElement3D } from '../parametricBuilder';

const SAMPLE_BOX: CadElement3D = {
  id: 'box-1',
  name: 'Bloco Teste',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [1000, 500, 0],
  sizeMm: [400, 200, 300],
  rotationRad: [0, 0, 0],
  material: 'carbon-steel',
  wallThicknessMm: 40,
  hollowProfile: false,
  isParametric: false,
  locked: false,
  visible: true,
};

describe('pointToPointMove (SketchUp Corner-to-Corner Move)', () => {
  it('generates 8 3D corners and 12 3D edge midpoints for a box element', () => {
    const targets = getElement3DSnapTargets(SAMPLE_BOX);
    const vertices = targets.filter((t) => t.kind === 'vertex');
    const midpoints = targets.filter((t) => t.kind === 'midpoint');
    expect(vertices).toHaveLength(8);
    expect(midpoints).toHaveLength(12);

    // Top-right-front corner should be [1200, 600, 150]
    expect(
      vertices.some(
        (v) => v.pointMm[0] === 1200 && v.pointMm[1] === 600 && v.pointMm[2] === 150,
      ),
    ).toBe(true);
  });

  it('computes exact new element center so point A lands flush on point B (0.0 mm gap)', () => {
    // Pick top-right-front corner [1200, 600, 150] and snap it to [2000, 1000, 500]
    const nextPos = computePointToPointPosition(
      SAMPLE_BOX.positionMm,
      [1200, 600, 150],
      [2000, 1000, 500],
    );
    expect(nextPos).toEqual([1800, 900, 350]);
  });
});
