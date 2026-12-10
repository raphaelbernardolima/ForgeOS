import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MODEL_CONFIG,
  buildParametricScene,
  computeMeasure3D,
  exportCutListCsv,
  exportElementsToDxf,
  exportElementsToStl,
} from '@/engine';

describe('ForgeOS CAD Exporters & Tape Measure', () => {
  it('exports valid ASCII STL with 12 triangles per visible element', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const stl = exportElementsToStl(elements, 'G-750 Vanguard');

    expect(stl.startsWith('solid G-750_Vanguard')).toBe(true);
    expect(stl.endsWith('endsolid G-750_Vanguard')).toBe(true);

    const facetCount = (stl.match(/facet normal/g) ?? []).length;
    expect(facetCount).toBe(elements.length * 12);
  });

  it('excludes hidden elements from STL and CSV exports', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG).map((el, i) =>
      i === 0 ? { ...el, visible: false } : el,
    );
    const visibleCount = elements.filter((e) => e.visible).length;

    const stl = exportElementsToStl(elements);
    expect((stl.match(/facet normal/g) ?? []).length).toBe(visibleCount * 12);

    const csv = exportCutListCsv(elements);
    const lines = csv.trim().split('\n');
    expect(lines.length).toBe(visibleCount + 1); // header + visible rows
  });

  it('generates UTF-8 BOM CSV with millimeter specs and mass column', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const csv = exportCutListCsv(elements);

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Peca;Camada;Material;Largura (mm);Altura (mm);Profundidade (mm)');
    expect(csv).toContain('Longarina Inferior');
  });

  it('computes exact 3D Euclidean distance and axis deltas in millimeters', () => {
    const result = computeMeasure3D([0, 0, 0], [300, 400, 0]);
    expect(result.distanceMm).toBe(500);
    expect(result.dxMm).toBe(300);
    expect(result.dyMm).toBe(400);
    expect(result.dzMm).toBe(0);
  });

  it('exports valid AutoCAD R12 ASCII DXF with millimeter units and LINE entities', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const dxf = exportElementsToDxf(elements);

    expect(dxf).toContain('$INSUNITS');
    expect(dxf).toContain('ENTITIES');
    expect(dxf).toContain('\nLINE\n');
    expect(dxf.trim().endsWith('EOF')).toBe(true);
  });
});
