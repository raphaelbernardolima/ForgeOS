import { describe, it, expect } from 'vitest';
import { resolveColorInput, searchNamedColors } from '@/engine';

describe('Smart Color Resolver (PT-BR + HEX + RGB)', () => {
  it('resolves Portuguese color names with or without accents', () => {
    expect(resolveColorInput('azul bebe')?.hex).toBe('#89CFF0');
    expect(resolveColorInput('Azul Bebê')?.hex).toBe('#89CFF0');
    expect(resolveColorInput('verde musgo')?.hex).toBe('#4A5D23');
    expect(resolveColorInput('off-white')?.hex).toBe('#F5F2EB');
    expect(resolveColorInput('cinza chumbo')?.hex).toBe('#36454F');
    expect(resolveColorInput('terracota')?.hex).toBe('#C65D3B');
  });

  it('resolves 3-digit, 6-digit hex, and rgb() inputs', () => {
    expect(resolveColorInput('#f0a')?.hex).toBe('#FF00AA');
    expect(resolveColorInput('0f3d3e')?.hex).toBe('#0F3D3E');
    expect(resolveColorInput('rgb(137, 207, 240)')?.hex).toBe('#89CFF0');
  });

  it('returns live autocomplete suggestions for partial Portuguese queries', () => {
    const blues = searchNamedColors('azul');
    expect(blues.length).toBeGreaterThanOrEqual(4);
    expect(blues.some((c) => c.name === 'Azul Bebê')).toBe(true);
  });
});
