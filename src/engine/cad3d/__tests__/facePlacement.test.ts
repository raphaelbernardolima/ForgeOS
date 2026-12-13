import { describe, expect, it } from 'vitest';
import {
  BUILDER_HOTBAR_BLOCKS,
  computeFaceSnapPlacement,
  getRotatedFootprintMm,
} from '../facePlacement';

describe('facePlacement (Minecraft × SketchUp Face-Snap Placement Kernel)', () => {
  it('provides 9 distinct Hotbar builder presets covering slots 1 through 9', () => {
    expect(BUILDER_HOTBAR_BLOCKS).toHaveLength(9);
    const slots = BUILDER_HOTBAR_BLOCKS.map((b) => b.slot);
    expect(slots).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('places a 1000mm block flush on the ground plane (Y=0) with zero sinking', () => {
    const pos = computeFaceSnapPlacement([430, 0, -260], [0, 1, 0], [1000, 1000, 1000], 0, 100);
    expect(pos).toEqual([400, 500, -300]);
  });

  it('stacks a second block flush on top (+Y face at Y=1000mm) with zero overlap', () => {
    const pos = computeFaceSnapPlacement([500, 1000, 0], [0, 1, 0], [1000, 1000, 1000], 0, 100);
    expect(pos).toEqual([500, 1500, 0]);
  });

  it('snaps flush against the +X side face of a wall without intersecting it', () => {
    // Wall right face is at X = 1000mm; placing a 2000×2800×200 wall rotated 90° (footprint X=200, Z=2000)
    const fp = getRotatedFootprintMm([2000, 2800, 200], Math.PI / 2);
    expect(fp).toEqual([200, 2800, 2000]);

    const pos = computeFaceSnapPlacement(
      [1000, 1400, 0],
      [1, 0, 0],
      [2000, 2800, 200],
      Math.PI / 2,
      100,
    );
    // Center X must be 1000 + 200/2 = 1100mm -> flush face-to-face!
    expect(pos[0]).toBe(1100);
    expect(pos[1]).toBe(1400);
  });

  it('clamps non-finite / NaN coordinates safely above floor Y >= height/2', () => {
    const pos = computeFaceSnapPlacement(
      [Number.NaN, -5000, Number.POSITIVE_INFINITY],
      [0, -1, 0],
      [1000, 1000, 1000],
      0,
      100,
    );
    expect(pos).toEqual([0, 500, 0]);
  });
});
