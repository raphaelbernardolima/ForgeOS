import { describe, expect, it } from 'vitest';
import { decodeSceneFromHash, encodeSceneToHash } from '../shareCodec';
import { DEFAULT_MODEL_CONFIG, type CadElement3D } from '../parametricBuilder';

const SAMPLE_EL: CadElement3D = {
  id: 'el-1',
  name: 'Coluna Clássica Açúcar & Café',
  layer: 'custom',
  positionMm: [100, 1400, 200],
  sizeMm: [500, 2800, 500],
  rotationRad: [0, 0, 0],
  material: 'travertine-marble',
  customTextureUrl: 'data:image/png;base64,HUGE_PAYLOAD',
  shapeType: 'lathe',
  lathePreset: 'column',
  hollowProfile: false,
  wallThicknessMm: 80,
  visible: true,
  locked: false,
  isParametric: false,
};

describe('Shareable 3D Link Codec (#scene=...)', () => {
  it('encodes and decodes UTF-8 PT-BR scenes cleanly while stripping heavy embedded textures', () => {
    const hash = encodeSceneToHash(DEFAULT_MODEL_CONFIG, [SAMPLE_EL]);
    expect(hash.startsWith('#scene=')).toBe(true);

    const decoded = decodeSceneFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.config.modelCode).toBe(DEFAULT_MODEL_CONFIG.modelCode);
    expect(decoded!.customElements.length).toBe(1);
    expect(decoded!.customElements[0].name).toBe('Coluna Clássica Açúcar & Café');
    expect(decoded!.customElements[0].customTextureUrl).toBeUndefined();
  });

  it('returns null safely for invalid or non-scene hashes', () => {
    expect(decodeSceneFromHash('')).toBeNull();
    expect(decodeSceneFromHash('#other=123')).toBeNull();
    expect(decodeSceneFromHash('#scene=%%%invalid%%%')).toBeNull();
  });
});
