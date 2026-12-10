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
    expect(report.byElementId['weak-1'].recommendation).toBeTruthy();
  });

  it('computes Euler buckling, slenderness λ, NBR 6123 wind pressure, support conditions & 3D CoG', () => {
    const beam: CadElement3D = {
      id: 'b-1',
      name: 'Viga Metálica',
      layer: 'frame',
      positionMm: [1000, 2500, 0],
      sizeMm: [4000, 120, 60],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      profileType: 'metalon-rect',
      hollowProfile: true,
      wallThicknessMm: 3,
      visible: true,
      locked: false,
      isParametric: false,
    };
    const col: CadElement3D = {
      ...beam,
      id: 'c-1',
      name: 'Pilar Metálico',
      positionMm: [0, 1500, 0],
      sizeMm: [80, 3000, 80],
      profileType: 'metalon-square',
    };

    const fixed = analyzeStructure([beam, col], {
      liveLoadKgPerMeter: 150,
      windSpeedMs: 30,
      supportCondition: 'fixed-fixed',
    });
    const cantilever = analyzeStructure([beam, col], {
      liveLoadKgPerMeter: 150,
      windSpeedMs: 50,
      supportCondition: 'cantilever',
    });

    expect(cantilever.windPressurePa).toBeGreaterThan(fixed.windPressurePa * 2);
    expect(cantilever.byElementId['b-1'].deflectionMm).toBeGreaterThan(
      fixed.byElementId['b-1'].deflectionMm * 10,
    );
    expect(fixed.byElementId['c-1'].isColumn).toBe(true);
    expect(fixed.byElementId['c-1'].eulerBucklingKn).toBeGreaterThan(0);
    expect(fixed.byElementId['c-1'].slendernessRatio).toBeGreaterThan(0);
    expect(fixed.totalVerticalLoadKn).toBeGreaterThan(0);
    expect(fixed.centerOfGravityMm[1]).toBeGreaterThan(1500);
  });
});
