import { describe, it, expect } from 'vitest';
import {
  CAD_MATERIAL_LIST,
  DEFAULT_MODEL_CONFIG,
  SHOWROOM_TEMPLATES,
  buildParametricScene,
  computeEngineeringSummary3D,
  type CadTemplateId,
} from '@/engine';

describe('ForgeOS Universal 3D CAD Kernel (Multi-Domain Assemblies)', () => {
  it('exposes 13 universal physical PBR materials including pool water, glass, oak wood, and concrete', () => {
    expect(CAD_MATERIAL_LIST.length).toBe(13);
    expect(CAD_MATERIAL_LIST.some((m) => m.id === 'clear-glass' && m.transparent)).toBe(true);
    expect(CAD_MATERIAL_LIST.some((m) => m.id === 'pool-water' && m.transparent)).toBe(true);
    expect(CAD_MATERIAL_LIST.some((m) => m.id === 'oak-wood')).toBe(true);
    expect(CAD_MATERIAL_LIST.some((m) => m.id === 'concrete')).toBe(true);
  });

  it.each<CadTemplateId>([
    'modern-mansion',
    'pergola-arch',
    'stair-spine',
    'room-studio',
    'mezzanine-steel',
    'furniture-shelf',
    'g750-vanguard',
    'guardrail-nbr',
  ])('builds valid 3D geometry and positive engineering metrics for template "%s"', (template) => {
    const spec = SHOWROOM_TEMPLATES.find((t) => t.id === template);
    const elements = buildParametricScene({
      ...DEFAULT_MODEL_CONFIG,
      template,
      widthMm: spec?.defaultWidthMm ?? 3500,
      heightMm: spec?.defaultHeightMm ?? 2500,
      depthMm: spec?.defaultDepthMm ?? 2000,
    });

    expect(elements.length).toBeGreaterThan(4);
    const summary = computeEngineeringSummary3D(elements);
    expect(summary.estimatedMassKg).toBeGreaterThan(0);
    expect(summary.totalEstimateBRL).toBeGreaterThan(0);
  });

  it('returns empty scene for blank-canvas (SketchUp freeform mode)', () => {
    const elements = buildParametricScene({
      ...DEFAULT_MODEL_CONFIG,
      template: 'blank-canvas',
    });
    expect(elements).toEqual([]);
  });

  it('computes significantly lower mass for aluminum than carbon steel on the same structure', () => {
    const steelSummary = computeEngineeringSummary3D(
      buildParametricScene({ ...DEFAULT_MODEL_CONFIG, template: 'g750-vanguard', material: 'carbon-steel' }),
    );
    const aluSummary = computeEngineeringSummary3D(
      buildParametricScene({ ...DEFAULT_MODEL_CONFIG, template: 'g750-vanguard', material: 'aluminum' }),
    );

    expect(steelSummary.estimatedMassKg).toBeGreaterThan(aluSummary.estimatedMassKg * 1.8);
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
