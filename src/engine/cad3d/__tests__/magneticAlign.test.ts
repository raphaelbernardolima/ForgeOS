import { describe, expect, it } from 'vitest';
import { snapElementPositionToNeighbors } from '../magneticAlign';
import type { CadElement3D } from '../parametricBuilder';

const NEIGHBOR_WALL: CadElement3D = {
  id: 'wall-a',
  name: 'Parede A',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [0, 1400, 0],
  sizeMm: [2000, 2800, 200],
  rotationRad: [0, 0, 0],
  material: 'plaster-white',
  hollowProfile: false,
  wallThicknessMm: 200,
  visible: true,
  locked: false,
  isParametric: false,
};

const MOVING_BLOCK: CadElement3D = {
  id: 'block-b',
  name: 'Bloco B',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [2000, 500, 0],
  sizeMm: [1000, 1000, 200],
  rotationRad: [0, 0, 0],
  material: 'concrete',
  hollowProfile: false,
  wallThicknessMm: 200,
  visible: true,
  locked: false,
  isParametric: false,
};

describe('snapElementPositionToNeighbors (SketchUp Face-to-Face Magnetic Alignment)', () => {
  it('snaps moving element flush against +X face of neighbor with 0mm gap', () => {
    // Neighbor +X face is at 1000mm; moving block halfW = 500mm -> flush center X = 1500mm
    const res = snapElementPositionToNeighbors(
      MOVING_BLOCK,
      [1560, 500, 15],
      [NEIGHBOR_WALL, MOVING_BLOCK],
      120,
      0,
    );
    expect(res.snappedAxes.x).toBe(true);
    expect(res.positionMm[0]).toBe(1500);
    expect(res.positionMm[2]).toBe(0);
  });

  it('stacks moving element flush on top (+Y) of a slab or wall', () => {
    // Neighbor top is Y=2800mm; moving block halfH = 500mm -> flush center Y = 3300mm
    const res = snapElementPositionToNeighbors(
      MOVING_BLOCK,
      [0, 3360, 0],
      [NEIGHBOR_WALL, MOVING_BLOCK],
      120,
      0,
    );
    expect(res.snappedAxes.y).toBe(true);
    expect(res.positionMm[1]).toBe(3300);
  });

  it('snaps bottom face cleanly onto elevated workplaneYmm (2º Andar = 2800mm)', () => {
    const res = snapElementPositionToNeighbors(
      MOVING_BLOCK,
      [5000, 3260, 5000],
      [MOVING_BLOCK],
      120,
      2800,
    );
    expect(res.snappedAxes.y).toBe(true);
    expect(res.positionMm[1]).toBe(3300);
  });
});
