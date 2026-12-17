import { describe, expect, it } from 'vitest';
import { snapPoint3D, snapPointFull3D } from '../snapping';
import type { CadElement3D } from '../parametricBuilder';

const SAMPLE_WALL: CadElement3D = {
  id: 'wall-1',
  name: 'Parede Teste',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [1000, 1400, 500],
  sizeMm: [2000, 2800, 200],
  rotationRad: [0, 0, 0],
  material: 'plaster-white',
  wallThicknessMm: 200,
  hollowProfile: false,
  isParametric: false,
  locked: false,
  visible: true,
};

describe('snapPoint3D (Magnetic Vertex Snap & Axis Lock)', () => {
  it('snaps magnetically to the nearest corner of a visible element within 140mm', () => {
    // Corner at [2000, y, 600] (cx=1000+1000, cz=500+100)
    const res = snapPoint3D([1950, 0, 560], [SAMPLE_WALL], 50);
    expect(res.snapKind).toBe('vertex');
    expect(res.snappedElementId).toBe('wall-1');
    expect(res.pointMm).toEqual([2000, 0, 600]);
  });

  it('ignores hidden elements and falls back to millimeter grid snap', () => {
    const hiddenWall: CadElement3D = { ...SAMPLE_WALL, visible: false };
    const res = snapPoint3D([1940, 0, 565], [hiddenWall], 50);
    expect(res.snapKind).toBe('grid');
    expect(res.pointMm).toEqual([1950, 0, 550]);
  });

  it('locks Z to start point when axisLock is "x" (Red Axis)', () => {
    const res = snapPoint3D([1420, 0, 999], [SAMPLE_WALL], 50, 'x', [200, 0, 300]);
    expect(res.snapKind).toBe('axis');
    expect(res.pointMm).toEqual([1400, 0, 300]);
  });

  it('locks X to start point when axisLock is "z" (Blue Axis)', () => {
    const res = snapPoint3D([999, 0, 1280], [SAMPLE_WALL], 50, 'z', [200, 0, 300]);
    expect(res.snapKind).toBe('axis');
    expect(res.pointMm).toEqual([200, 0, 1300]);
  });

  it('locks X and Z to start point when axisLock is "y" (Green Vertical Axis ↑)', () => {
    const res = snapPoint3D([999, 2120, 888], [SAMPLE_WALL], 50, 'y', [200, 0, 300]);
    expect(res.snapKind).toBe('axis');
    expect(res.pointMm).toEqual([200, 2100, 300]);
  });

  it('snaps magnetically to edge midpoints with snapKind "midpoint"', () => {
    // Midpoint of front edge is [1000, y, 600]
    const res = snapPoint3D([1020, 0, 620], [SAMPLE_WALL], 50);
    expect(res.snapKind).toBe('midpoint');
    expect(res.pointMm).toEqual([1000, 0, 600]);
  });

  it('snaps magnetically to Construction Guide endpoints and midpoints', () => {
    const guides = [
      {
        id: 'guide-1',
        startMm: [-2000, 0, -2000] as [number, number, number],
        endMm: [-1000, 0, -2000] as [number, number, number],
        kind: 'line' as const,
        label: '1.00 m',
      },
    ];
    const endSnap = snapPoint3D([-1960, 0, -1970], [], 50, 'none', null, 180, guides);
    expect(endSnap.snapKind).toBe('vertex');
    expect(endSnap.pointMm).toEqual([-2000, 0, -2000]);

    const midSnap = snapPoint3D([-1480, 0, -2030], [], 50, 'none', null, 180, guides);
    expect(midSnap.snapKind).toBe('midpoint');
    expect(midSnap.pointMm).toEqual([-1500, 0, -2000]);
  });

  it('snapPointFull3D snaps in full 3D [X, Y, Z] to elevated corners and surface faces', () => {
    // Top-front-right corner of SAMPLE_WALL is [2000, 2800, 600]
    const cornerSnap = snapPointFull3D([1955, 2765, 570], [SAMPLE_WALL], 50, 'none', null, 180, [], true);
    expect(cornerSnap.snapKind).toBe('vertex');
    expect(cornerSnap.pointMm).toEqual([2000, 2800, 600]);

    // Mid-wall surface hit away from edges returns snapKind 'face' preserving 3D Y
    const faceSnap = snapPointFull3D([1103, 1452, 600], [SAMPLE_WALL], 50, 'none', null, 140, [], true);
    expect(faceSnap.snapKind).toBe('face');
    expect(faceSnap.pointMm).toEqual([1103, 1452, 600]);
  });
});
