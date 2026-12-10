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

describe('exportElementsToObj (Wavefront .OBJ Exporter)', () => {
  it('generates valid Wavefront .OBJ groups, vertices, and quad faces', () => {
    const obj = exportElementsToObj([BOX_EL], 'Casa_Moderna');
    expect(obj).toContain('o Casa_Moderna');
    expect(obj).toContain('g Bloco_Teste');
    expect(obj.split('\n').filter((l) => l.startsWith('v ')).length).toBe(8);
    expect(obj.split('\n').filter((l) => l.startsWith('f ')).length).toBe(6);
  });
});
