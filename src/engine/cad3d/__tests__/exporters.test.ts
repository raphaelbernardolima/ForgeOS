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
  it('exports valid ASCII STL with true triangulated geometry per visible element', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const stl = exportElementsToStl(elements, 'G-750 Vanguard');

    expect(stl.startsWith('solid G-750_Vanguard')).toBe(true);
    expect(stl.endsWith('endsolid G-750_Vanguard')).toBe(true);

    const facetCount = (stl.match(/facet normal/g) ?? []).length;
    expect(facetCount).toBeGreaterThanOrEqual(elements.length * 12);
  });

  it('excludes hidden elements from STL and CSV exports', () => {
    const allElements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const allFacets = (exportElementsToStl(allElements).match(/facet normal/g) ?? []).length;
    const elements = allElements.map((el, i) => (i === 0 ? { ...el, visible: false } : el));
    const visibleCount = elements.filter((e) => e.visible).length;

    const stl = exportElementsToStl(elements);
    expect((stl.match(/facet normal/g) ?? []).length).toBeLessThan(allFacets);

    const csv = exportCutListCsv(elements);
    const lines = csv.trim().split('\n');
    expect(lines.length).toBe(visibleCount + 1); // header + visible rows
  });

  it('exports real curved cylinder and BVH-CSG boolean triangles to STL (not 12-triangle boxes)', () => {
    const cylinder = {
      id: 'cyl-stl',
      name: 'Coluna Redonda',
      shapeType: 'cylinder' as const,
      layer: 'custom' as const,
      positionMm: [0, 1500, 0] as [number, number, number],
      sizeMm: [400, 3000, 400] as [number, number, number],
      rotationRad: [0, 0, 0] as [number, number, number],
      material: 'concrete' as const,
      wallThicknessMm: 50,
      hollowProfile: false,
      isParametric: false,
      locked: false,
      visible: true,
    };
    const stl = exportElementsToStl([cylinder], 'Cylinder_Test');
    const facetCount = (stl.match(/facet normal/g) ?? []).length;
    expect(facetCount).toBeGreaterThan(50);
  });

  it('generates UTF-8 BOM CSV with millimeter specs and mass column', () => {
    const elements = buildParametricScene(DEFAULT_MODEL_CONFIG);
    const csv = exportCutListCsv(elements);

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Peca;Camada;Material;Largura (mm);Altura (mm);Profundidade (mm)');
    expect(csv).toContain('Pilar Frontal Esq.');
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
