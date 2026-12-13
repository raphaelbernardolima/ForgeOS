import { describe, expect, it } from 'vitest';
import { exportElementsToObj } from '../objExporter';
import type { CadElement3D } from '../parametricBuilder';

const BOX_EL: CadElement3D = {
  id: 'b1',
  name: 'Bloco Teste',
  layer: 'custom',
  positionMm: [0, 500, 0],
  sizeMm: [1000, 1000, 1000],
  rotationRad: [0, 0, 0],
  material: 'concrete',
  hollowProfile: false,
  wallThicknessMm: 100,
  visible: true,
  locked: false,
  isParametric: false,
};

const CYL_EL: CadElement3D = {
  ...BOX_EL,
  id: 'c1',
  name: 'Pilar Cilindrico',
  shapeType: 'cylinder',
  sizeMm: [400, 2800, 400],
};

describe('exportElementsToObj (True-Mesh Wavefront .OBJ Exporter)', () => {
  it('generates valid Wavefront .OBJ groups, vertices, normals, and triangulated faces', () => {
    const obj = exportElementsToObj([BOX_EL], 'Casa_Moderna');
    expect(obj).toContain('o Casa_Moderna');
    expect(obj).toContain('g Bloco_Teste');
    expect(obj.split('\n').filter((l) => l.startsWith('v ')).length).toBe(36);
    expect(obj.split('\n').filter((l) => l.startsWith('vn ')).length).toBe(36);
    expect(obj.split('\n').filter((l) => l.startsWith('f ')).length).toBe(12);
  });

  it('exports true curved geometry for non-box shapes like cylinders', () => {
    const obj = exportElementsToObj([CYL_EL], 'Pilar_Curvo');
    const faceCount = obj.split('\n').filter((l) => l.startsWith('f ')).length;
    expect(faceCount).toBeGreaterThan(50);
  });
});
