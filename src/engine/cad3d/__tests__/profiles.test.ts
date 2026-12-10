import { describe, it, expect } from 'vitest';
import {
  METAL_PROFILE_LIST,
  computeProfileSectionAreaMm2,
  getProfile2DPolygonMm,
} from '@/engine';

describe('Real Metal Structural Profiles Kernel', () => {
  it('computes exact hollow metalon cross-sectional area in mm²', () => {
    // 80x80mm tube with 2.5mm wall: 80*80 - 75*75 = 6400 - 5625 = 775 mm²
    const area = computeProfileSectionAreaMm2('metalon-square', 80, 80, 2.5);
    expect(area).toBeCloseTo(775, 2);
  });

  it('computes positive cross-sectional areas for all profile types', () => {
    for (const p of METAL_PROFILE_LIST) {
      const area = computeProfileSectionAreaMm2(
        p.id,
        p.defaultSectionMm[0],
        p.defaultSectionMm[1],
        p.defaultWallMm,
      );
      expect(area).toBeGreaterThan(0);
    }
  });

  it('generates valid closed polygon vertices for L-angle, U-channel, and I-beam', () => {
    expect(getProfile2DPolygonMm('angle-l', 50, 50, 4.5)).toHaveLength(6);
    expect(getProfile2DPolygonMm('channel-u', 100, 50, 3.0)).toHaveLength(8);
    expect(getProfile2DPolygonMm('i-beam', 150, 80, 5.0)).toHaveLength(12);
  });
});
