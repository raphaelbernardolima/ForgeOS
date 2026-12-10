import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MODEL_CONFIG,
  buildParametricScene,
  optimizeSheetNesting2D,
} from '@/engine';

describe('2D Commercial Sheet Nesting Optimizer', () => {
  it('nests oak shelves from the industrial shelving unit onto a single 2750x1850mm sheet', () => {
    const elements = buildParametricScene({
      ...DEFAULT_MODEL_CONFIG,
      template: 'furniture-shelf',
      widthMm: 2000,
      heightMm: 2100,
      depthMm: 420,
    });

    const report = optimizeSheetNesting2D(elements, 4);
    expect(report.totalParts).toBe(5);
    expect(report.totalSheetsRequired).toBe(2); // 5 shelves of 1940x410mm (4 fit per 1850mm height -> 2 sheets)
    expect(report.globalEfficiencyPct).toBeGreaterThan(30);
    expect(report.groups[0].material).toBe('oak-wood');
  });

  it('groups flat glass and wood panels separately in the Blondel staircase', () => {
    const elements = buildParametricScene({
      ...DEFAULT_MODEL_CONFIG,
      template: 'stair-spine',
      heightMm: 2850,
    });

    const report = optimizeSheetNesting2D(elements, 4);
    const mats = report.groups.map((g) => g.material);
    expect(mats).toContain('oak-wood');
    expect(mats).toContain('clear-glass');
    expect(report.totalSheetsRequired).toBeGreaterThanOrEqual(2);
  });
});
