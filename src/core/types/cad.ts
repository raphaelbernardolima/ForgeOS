/**
 * ForgeOS — Core Parametric CAD & Geometry Types
 * Pure domain types independent of any UI framework or ERP module.
 */

export type TipoPeca = 'portao' | 'grade' | 'corrimao' | 'guarda-corpo';

export type FamiliaPadrao = 'reto' | 'ondulado' | 'cruzado' | 'geometrico';

export type EstiloMoldura = 'tubular' | 'industrial' | 'cantoneira' | 'minimalista';

export type BaseMaterial =
  | 'carbon-steel'
  | 'aluminum'
  | 'corten-steel'
  | 'brushed-brass'
  | 'concrete'
  | 'plaster-white'
  | 'terracotta-brick'
  | 'travertine-marble'
  | 'oak-wood'
  | 'mdf-graphite'
  | 'clear-glass'
  | 'smoked-glass'
  | 'pool-water';

export interface GenesPeca {
  // Continuous geometric parameters
  angulo: number;        // 0 to 90 degrees
  amplitude: number;     // 0 to 40 curvature intensity
  frequencia: number;    // 0 to 20 repetition along length
  espessura: number;     // 1 to 8 bar width in cm
  espacamento: number;   // 5 to 30 distance between bars in cm
  assimetria: number;    // -1 to 1 directional bias

  // Part-specific parameters
  inclinacaoEscada?: number;        // 0 to 45 degrees (corrimao)
  alturaMinimaSeguranca?: number;   // Fixed 110cm per NBR 14718 (guarda-corpo)
  temMoldura?: boolean;             // portao
  estiloMoldura?: EstiloMoldura;    // portao
  familia: FamiliaPadrao;           // mathematical family
}

export interface DimensoesPeca {
  largura: number; // cm (e.g., 300cm = 3000mm)
  altura: number;  // cm (e.g., 220cm = 2200mm)
}

export interface PresetEstilo {
  id: string;
  nome: string;
  tipo: TipoPeca;
  genes: GenesPeca;
  corHex: string;
  corNome: string;
  dataCriacao: string;
  descricao?: string;
  tags?: string[];
  isCustom?: boolean;
}

export interface MetricasCalculadas {
  metrosLinearTotal: number;
  pesoEstimadoKg: number;
  cordaoSoldaCm: number;
  qtdBarras: number;
  qtdModulos: number;
  custoMaterial: number;
  custoSoldaConsumiveis: number;
  custoMaoDeObra: number;
  custoTotalProducao: number;
  precoVendaSugerido: number;
  margemEstimada: number;
  tempoProducaoHoras: number;
}
