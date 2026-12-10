import { describe, it, expect } from 'vitest';
import { DEFAULT_MODEL_CONFIG, buildParametricScene, optimizeCutPlan } from '@/engine';
import type { CadElement3D } from '@/engine';

describe('1D Commercial Stock Bar Cut Optimizer (First-Fit Decreasing)', () => {
  it('packs three 1900mm cuts into a single 6000mm bar with 3mm kerf', () => {
    const mockBars: CadElement3D[] = [1, 2, 3].map((i) => ({
      id: `bar-${i}`,
      name: `Barra ${i}`,
      layer: 'custom',
      positionMm: [0, 1000, 0],
      sizeMm: [1900, 80, 80],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-square',
      hollowProfile: true,
      wallThicknessMm: 2.5,
      visible: true,
      locked: false,
      isParametric: false,
    }));

    const report = optimizeCutPlan(mockBars, { stockLengthMm: 6000, kerfMm: 3 });
    expect(report.totalBarsRequired).toBe(1);
    expect(report.totalPieces).toBe(3);
    expect(report.groups[0].bars[0].usedMm).toBe(5700);
    expect(report.groups[0].bars[0].kerfTotalMm).toBe(6);
    expect(report.groups[0].bars[0].wasteMm).toBe(294);
    expect(report.globalEfficiencyPct).toBe(95);
  });

  it('optimizes the full G-750 Vanguard parametric model cleanly', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const report = optimizeCutPlan(elements, { stockLengthMm: 6000, kerfMm: 3 });

    expect(report.totalBarsRequired).toBeGreaterThan(0);
    expect(report.groups.length).toBeGreaterThan(0);
    expect(report.globalEfficiencyPct).toBeGreaterThan(50);
    expect(report.globalEfficiencyPct).toBeLessThanOrEqual(100);
  });
});
