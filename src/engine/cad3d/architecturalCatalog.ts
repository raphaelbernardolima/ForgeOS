/**
 * ForgeOS — 1-Click Architectural & Furniture Building Catalog
 * Enables users to construct complete Houses, Mansions, and Custom Furniture from scratch
 * by spawning millimeter-accurate architectural and interior components.
 */

import type { BaseMaterial } from '@/core/types';
import type { CadElement3D, CadShapeType } from './parametricBuilder';

export type CatalogItemCategory = 'house' | 'furniture' | 'outdoor' | 'decor';

export type CatalogPresetId =
  | 'arch-wall'
  | 'arch-slab'
  | 'arch-window'
  | 'arch-door'
  | 'arch-roof'
  | 'arch-pool'
  | 'furn-table'
  | 'furn-sofa'
  | 'furn-cabinet'
  | 'furn-island'
  | 'furn-shelf'
  | 'out-tree'
  | 'out-lawn'
  | 'out-deck'
  | 'out-wall-fence'
  | 'out-arch-portal'
  | 'dec-stairs'
  | 'dec-bed'
  | 'dec-chair'
  | 'dec-tv-panel'
  | 'dec-rug'
  | 'dec-pendant';

export interface CatalogItemSpec {
  id: CatalogPresetId;
  category: CatalogItemCategory;
  name: string;
  sizeMm: [number, number, number];
  defaultMaterial: BaseMaterial;
  customColorHex?: string;
  shapeType?: CadShapeType;
  description: string;
}

export const ARCHITECTURAL_CATALOG: CatalogItemSpec[] = [
  // --- HOUSES & MANSIONS ---
  {
    id: 'arch-wall',
    category: 'house',
    name: 'Parede Alvenaria',
    sizeMm: [3500, 2800, 150],
    defaultMaterial: 'plaster-white',
    description: 'Parede estrutural 3,5m × 2,8m com 15cm de espessura.',
  },
  {
    id: 'arch-slab',
    category: 'house',
    name: 'Laje / Piso',
    sizeMm: [4500, 150, 4000],
    defaultMaterial: 'travertine-marble',
    description: 'Laje de piso ou cobertura em mármore/concreto.',
  },
  {
    id: 'arch-window',
    category: 'house',
    name: 'Janela Panorâmica',
    sizeMm: [2200, 1500, 60],
    defaultMaterial: 'clear-glass',
    description: 'Painel envidraçado panorâmico para fachadas modernas.',
  },
  {
    id: 'arch-door',
    category: 'house',
    name: 'Porta Pivotante',
    sizeMm: [1200, 2400, 65],
    defaultMaterial: 'oak-wood',
    description: 'Porta pivotante monumental em carvalho maciço.',
  },
  {
    id: 'arch-roof',
    category: 'house',
    name: 'Marquise / Platibanda',
    sizeMm: [5000, 320, 2200],
    defaultMaterial: 'concrete',
    description: 'Laje em balanço de concreto aparente para fachadas.',
  },
  {
    id: 'arch-pool',
    category: 'house',
    name: 'Piscina (Espelho d’Água)',
    sizeMm: [5000, 140, 2800],
    defaultMaterial: 'pool-water',
    description: 'Lâmina d’água refletiva com efeito cáustico realista.',
  },

  // --- CUSTOM FURNITURE FROM SCRATCH ---
  {
    id: 'furn-table',
    category: 'furniture',
    name: 'Tampo Mesa Carvalho',
    sizeMm: [2200, 50, 1000],
    defaultMaterial: 'oak-wood',
    description: 'Tampo de mesa de jantar ou escritório em madeira nobre.',
  },
  {
    id: 'furn-island',
    category: 'furniture',
    name: 'Ilha Gourmet Mármore',
    sizeMm: [2400, 900, 950],
    defaultMaterial: 'travertine-marble',
    description: 'Bancada monolítica em travertino para cozinhas de luxo.',
  },
  {
    id: 'furn-sofa',
    category: 'furniture',
    name: 'Módulo de Sofá',
    sizeMm: [2200, 740, 950],
    defaultMaterial: 'plaster-white',
    description: 'Assento modular contemporâneo para salas de estar.',
  },
  {
    id: 'furn-cabinet',
    category: 'furniture',
    name: 'Gabinete / Armário MDF',
    sizeMm: [1800, 820, 550],
    defaultMaterial: 'mdf-graphite',
    description: 'Módulo de marcenaria planejada em MDF Grafite.',
  },
  {
    id: 'furn-shelf',
    category: 'furniture',
    name: 'Prateleira Suspensa',
    sizeMm: [1600, 38, 340],
    defaultMaterial: 'oak-wood',
    description: 'Prateleira em carvalho para compor estantes do zero.',
  },

  // --- OUTDOOR & LANDSCAPING ---
  {
    id: 'out-tree',
    category: 'outdoor',
    name: 'Árvore / Copa Verde',
    sizeMm: [1600, 3200, 1600],
    defaultMaterial: 'plaster-white',
    customColorHex: '#2F6F4E',
    shapeType: 'cone',
    description: 'Elemento paisagístico cônico para jardins e fachadas.',
  },
  {
    id: 'out-lawn',
    category: 'outdoor',
    name: 'Gramado / Jardim',
    sizeMm: [6000, 40, 4500],
    defaultMaterial: 'plaster-white',
    customColorHex: '#4E7D4B',
    description: 'Base verde para áreas externas, quintais e mansões.',
  },
  {
    id: 'out-deck',
    category: 'outdoor',
    name: 'Deck Madeira Ripado',
    sizeMm: [4000, 80, 2600],
    defaultMaterial: 'oak-wood',
    description: 'Deck de madeira natural para área de piscina ou varanda.',
  },
  {
    id: 'out-wall-fence',
    category: 'outdoor',
    name: 'Muro Perimetral',
    sizeMm: [5000, 2200, 180],
    defaultMaterial: 'concrete',
    description: 'Muro externo em concreto aparente para terrenos.',
  },
  {
    id: 'out-arch-portal',
    category: 'outdoor',
    name: 'Portal em Arco',
    sizeMm: [2400, 2800, 300],
    defaultMaterial: 'travertine-marble',
    shapeType: 'arch',
    description: 'Arco arquitetônico vazado com vão curvo real.',
  },

  // --- DECOR & INTERIORS ---
  {
    id: 'dec-stairs',
    category: 'decor',
    name: 'Escada Reta 3D',
    sizeMm: [1100, 2800, 3200],
    defaultMaterial: 'concrete',
    shapeType: 'stairs',
    description: 'Escada monolítica escalável com degraus reais.',
  },
  {
    id: 'dec-bed',
    category: 'decor',
    name: 'Cama Casal Queen',
    sizeMm: [1680, 560, 2080],
    defaultMaterial: 'plaster-white',
    customColorHex: '#E8E3DC',
    description: 'Base + colchão Queen pronta para quartos e suítes.',
  },
  {
    id: 'dec-chair',
    category: 'decor',
    name: 'Poltrona Design',
    sizeMm: [780, 820, 760],
    defaultMaterial: 'oak-wood',
    customColorHex: '#C2A88B',
    shapeType: 'capsule',
    description: 'Poltrona orgânica arredondada para salas e escritórios.',
  },
  {
    id: 'dec-tv-panel',
    category: 'decor',
    name: 'Painel TV / Quadro',
    sizeMm: [2200, 1300, 45],
    defaultMaterial: 'mdf-graphite',
    description: 'Painel perfeito para aplicar sua própria foto/textura.',
  },
  {
    id: 'dec-rug',
    category: 'decor',
    name: 'Tapete Sala',
    sizeMm: [2800, 18, 2000],
    defaultMaterial: 'plaster-white',
    customColorHex: '#D6CFC4',
    description: 'Tapete retangular personalizável com cor ou estampa.',
  },
  {
    id: 'dec-pendant',
    category: 'decor',
    name: 'Luminária Pendente',
    sizeMm: [420, 340, 420],
    defaultMaterial: 'brushed-brass',
    customColorHex: '#D4AF37',
    shapeType: 'cone',
    description: 'Pendente cônico dourado para mesas e ilhas gourmet.',
  },
];

export function createCatalogElement(
  presetId: CatalogPresetId,
  index: number,
  overridePositionMm?: [number, number, number],
  rotationYRad = 0,
): CadElement3D {
  const spec = ARCHITECTURAL_CATALOG.find((c) => c.id === presetId) ?? ARCHITECTURAL_CATALOG[0];
  const [w, h, d] = spec.sizeMm;
  const offsetX = ((index % 4) - 1.5) * 450;
  const offsetZ = 900 + Math.floor(index / 4) * 550;

  const yPos =
    presetId === 'arch-window'
      ? 1650
      : presetId === 'arch-roof'
        ? 2960
        : presetId === 'furn-table'
          ? 760
          : presetId === 'furn-shelf'
            ? 1450
            : presetId === 'dec-tv-panel'
              ? 1450
              : presetId === 'dec-pendant'
                ? 2250
                : h / 2;

  const isOpeningCutter = presetId === 'arch-window' || presetId === 'arch-door';
  const positionMm: [number, number, number] = overridePositionMm
    ? [
        Math.round(overridePositionMm[0]),
        Math.round(overridePositionMm[1]),
        Math.round(overridePositionMm[2]),
      ]
    : [Math.round(offsetX), Math.round(yPos), Math.round(offsetZ)];

  return {
    id: `cat-${presetId}-${Date.now()}-${index}`,
    name: `${spec.name} #${index}`,
    layer: 'custom',
    positionMm,
    sizeMm: [w, h, d],
    rotationRad: [0, rotationYRad, 0],
    material: spec.defaultMaterial,
    customColorHex: spec.customColorHex,
    shapeType: spec.shapeType ?? 'box',
    profileType: 'solid-box',
    isOpeningCutter,
    hollowProfile: false,
    wallThicknessMm: Math.min(w, h, d),
    visible: true,
    locked: false,
    isParametric: false,
  };
}
