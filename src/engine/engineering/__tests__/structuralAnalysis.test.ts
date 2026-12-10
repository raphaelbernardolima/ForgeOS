import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MODEL_CONFIG,
  analyzeStructure,
  buildParametricScene,
  computeMomentOfInertiaMm4,
} from '@/engine';
import type { CadElement3D } from '@/engine';

describe('Real-Time Structural Analysis Kernel (Euler-Bernoulli)', () => {
  it('computes higher moment of inertia for deeper I-beam than shallow metalon', () => {
    const iBeam = computeMomentOfInertiaMm4('i-beam', 100, 180, 5.0);
    const smallTube = computeMomentOfInertiaMm4('metalon-square', 50, 50, 2.0);
    expect(iBeam).toBeGreaterThan(smallTube * 20);
  });

  it('analyzes a full pergola structure and produces finite deflection and safety factors', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const report = analyzeStructure(elements);

    expect(report.analyzedCount).toBe(elements.length);
    expect(report.minSafetyFactor).toBeGreaterThan(0);
    expect(Number.isFinite(report.maxDeflectionMm)).toBe(true);
    expect(Object.keys(report.byElementId)).toHaveLength(elements.length);
  });

  it('flags an unrealistically thin 7-meter MDF span as critical', () => {
    const weakBeam: CadElement3D = {
      id: 'weak-1',
      name: 'Viga Subdimensionada',
      layer: 'custom',
      positionMm: [0, 1000, 0],
      sizeMm: [7000, 30, 30],
      rotationRad: [0, 0, 0],
      material: 'mdf-graphite',
      profileType: 'solid-box',
      hollowProfile: false,
      wallThicknessMm: 30,
      visible: true,
      locked: false,
      isParametric: false,
    };

    const report = analyzeStructure([weakBeam]);
    expect(report.overallStatus).toBe('critical');
    expect(report.criticalCount).toBe(1);
    expect(report.byElementId['weak-1'].heatmapColor).toBe('#EF4444');
  });
});
