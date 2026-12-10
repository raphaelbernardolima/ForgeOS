import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MODEL_CONFIG,
  buildParametricScene,
  computeEngineeringSummary3D,
} from '@/engine';

describe('ForgeOS 3D CAD Kernel (parametricBuilder)', () => {
  it('builds the G-750 Vanguard sliding gate with frame, louvers, bracing, and motor', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    expect(elements.length).toBeGreaterThan(10);
    expect(elements.some((e) => e.id === 'param-frame-bottom')).toBe(true);
    expect(elements.some((e) => e.id === 'param-motor-g750')).toBe(true);
    expect(elements.some((e) => e.layer === 'slats')).toBe(true);
  });

  it('returns empty scene for blank-canvas (SketchUp freeform mode)', () => {
    const elements = buildParametricScene({
      ...DEFAULT_MODEL_CONFIG,
      template: 'blank-canvas',
    });
    expect(elements).toEqual([]);
  });

  it('computes significantly lower mass for aluminum than carbon steel at identical dimensions', () => {
    const steelSummary = computeEngineeringSummary3D(
      buildParametricScene({ ...DEFAULT_MODEL_CONFIG, material: 'carbon-steel' }),
    );
    const aluSummary = computeEngineeringSummary3D(
      buildParametricScene({ ...DEFAULT_MODEL_CONFIG, material: 'aluminum' }),
    );

    expect(steelSummary.estimatedMassKg).toBeGreaterThan(aluSummary.estimatedMassKg * 1.8);
    expect(aluSummary.totalEstimateBRL).toBeGreaterThan(0);
  });

  it('scales physical mass when profile wall thickness increases from 1.5mm to 5.0mm', () => {
    const light = computeEngineeringSummary3D(
      buildParametricScene({ ...DEFAULT_MODEL_CONFIG, profileThicknessMm: 1.5 }),
    );
    const heavy = computeEngineeringSummary3D(
      buildParametricScene({ ...DEFAULT_MODEL_CONFIG, profileThicknessMm: 5.0 }),
    );

    expect(heavy.estimatedMassKg).toBeGreaterThan(light.estimatedMassKg * 2);
  });

  it('enforces NBR 14718 minimum 1100mm height for guardrail-nbr template', () => {
    const elements = buildParametricScene({
      ...DEFAULT_MODEL_CONFIG,
      template: 'guardrail-nbr',
      heightMm: 700,
    });
    const topRail = elements.find((e) => e.id === 'param-frame-top');
    expect(topRail).toBeDefined();
    expect(topRail!.positionMm[1]).toBeGreaterThanOrEqual(1050);
  });
});
