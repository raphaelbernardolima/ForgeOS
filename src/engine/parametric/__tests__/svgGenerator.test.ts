import { describe, it, expect } from 'vitest';
import {
  seedParaGenes,
  calcularMetricas,
  gerarPecaSVG,
  CORES_PINTURA,
} from '@/engine';
import type { DimensoesPeca, FamiliaPadrao, TipoPeca } from '@/core/types';

describe('ForgeOS Parametric CAD Engine', () => {
  it('derives deterministic genes for the same seed and part type', () => {
    const a = seedParaGenes(4242, 'portao');
    const b = seedParaGenes(4242, 'portao');
    expect(a).toEqual(b);
    expect(a.angulo).toBeGreaterThanOrEqual(0);
    expect(a.angulo).toBeLessThanOrEqual(90);
    expect(a.espessura).toBeGreaterThanOrEqual(1);
    expect(a.espessura).toBeLessThanOrEqual(8);
  });

  it('enforces NBR 14718 minimum safety height (110 cm) for guarda-corpo', () => {
    const genes = seedParaGenes(1001, 'guarda-corpo');
    expect(genes.alturaMinimaSeguranca).toBe(110);
  });

  it('includes stair inclination angle for corrimao', () => {
    const genes = seedParaGenes(777, 'corrimao');
    expect(genes.inclinacaoEscada).toBeDefined();
    expect(genes.inclinacaoEscada!).toBeGreaterThanOrEqual(0);
    expect(genes.inclinacaoEscada!).toBeLessThanOrEqual(45);
  });

  it('computes positive structural metrics that scale with dimensions', () => {
    const genes = seedParaGenes(2026, 'portao');
    const small: DimensoesPeca = { largura: 150, altura: 120 };
    const large: DimensoesPeca = { largura: 350, altura: 210 };

    const smallMetrics = calcularMetricas('portao', genes, small);
    const largeMetrics = calcularMetricas('portao', genes, large);

    expect(smallMetrics.metrosLinearTotal).toBeGreaterThan(0);
    expect(smallMetrics.pesoEstimadoKg).toBeGreaterThan(0);
    expect(smallMetrics.precoVendaSugerido).toBeGreaterThan(smallMetrics.custoTotalProducao);

    expect(largeMetrics.metrosLinearTotal).toBeGreaterThan(smallMetrics.metrosLinearTotal);
    expect(largeMetrics.pesoEstimadoKg).toBeGreaterThan(smallMetrics.pesoEstimadoKg);
    expect(largeMetrics.precoVendaSugerido).toBeGreaterThan(smallMetrics.precoVendaSugerido);
  });

  it.each<FamiliaPadrao>(['reto', 'ondulado', 'cruzado', 'geometrico'])(
    'generates valid SVG markup for pattern family "%s"',
    (familia) => {
      const genes = { ...seedParaGenes(1337, 'portao'), familia };
      const svg = gerarPecaSVG('portao', genes, { largura: 300, altura: 200 }, '#0F3D3E');

      expect(svg).toContain('<svg');
      expect(svg).toContain('</svg>');
      expect(svg).toContain('#0F3D3E');
    },
  );

  it.each<TipoPeca>(['portao', 'grade', 'corrimao', 'guarda-corpo'])(
    'calculates metrics cleanly for part type "%s"',
    (tipo) => {
      const genes = seedParaGenes(9001, tipo);
      const metrics = calcularMetricas(tipo, genes, { largura: 240, altura: 110 });
      expect(Number.isFinite(metrics.pesoEstimadoKg)).toBe(true);
      expect(Number.isFinite(metrics.precoVendaSugerido)).toBe(true);
      expect(metrics.margemEstimada).toBeGreaterThan(0);
    },
  );

  it('exposes industrial finish palette', () => {
    expect(CORES_PINTURA.length).toBeGreaterThan(0);
    for (const cor of CORES_PINTURA) {
      expect(cor.hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});
