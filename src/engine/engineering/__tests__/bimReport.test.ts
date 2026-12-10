import { describe, expect, it } from 'vitest';
import { computeBimSummary, exportBimReportCsv } from '../bimReport';
import { inferIfcClass, type CadElement3D } from '../../cad3d/parametricBuilder';

const WALL_EL: CadElement3D = {
  id: 'w1',
  name: 'Parede Alvenaria Sala',
  layer: 'custom',
  positionMm: [0, 1400, 0],
  sizeMm: [4000, 2800, 150],
  rotationRad: [0, 0, 0],
  material: 'plaster-white',
  hollowProfile: false,
  wallThicknessMm: 150,
  visible: true,
  locked: false,
  isParametric: false,
};

const SLAB_EL: CadElement3D = {
  ...WALL_EL,
  id: 's1',
  name: 'Laje Piso Térreo',
  sizeMm: [5000, 150, 4000],
  material: 'concrete',
};

describe('BIM IFC 4 Classifier & Quantitative Schedule Report', () => {
  it('auto-infers IFC 4 classes and computes surface area (m²) and volume (m³)', () => {
    expect(inferIfcClass(WALL_EL)).toBe('IfcWall');
    expect(inferIfcClass(SLAB_EL)).toBe('IfcSlab');

    const summary = computeBimSummary([WALL_EL, SLAB_EL]);
    expect(summary.rows.length).toBe(2);
    expect(summary.rows[0].surfaceAreaM2).toBeCloseTo(11.2, 1);
    expect(summary.rows[1].surfaceAreaM2).toBeCloseTo(20.0, 1);
    expect(summary.byIfcClass.IfcWall.count).toBe(1);
    expect(summary.byIfcClass.IfcSlab.count).toBe(1);
  });

  it('exports a semicolon-separated BIM CSV report with headers and totals', () => {
    const csv = exportBimReportCsv([WALL_EL, SLAB_EL]);
    expect(csv).toContain('Classe_IFC;Nome;Material');
    expect(csv).toContain('IfcWall');
    expect(csv).toContain('IfcSlab');
    expect(csv).toContain('TOTAL');
  });
});
