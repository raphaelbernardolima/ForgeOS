/**
 * ForgeOS — 1-Click Architectural & Furniture Building Catalog
 * Enables users to construct complete Houses, Mansions, and Custom Furniture from scratch
 * by spawning millimeter-accurate architectural and interior components.
 */

import type { BaseMaterial } from '@/core/types';
import type { CadElement3D } from './parametricBuilder';

export type CatalogItemCategory = 'house' | 'furniture';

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
  | 'furn-shelf';

export interface CatalogItemSpec {
  id: CatalogPresetId;
  category: CatalogItemCategory;
  name: string;
  sizeMm: [number, number, number];
  defaultMaterial: BaseMaterial;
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
];

export function createCatalogElement(
  presetId: CatalogPresetId,
  index: number,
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
            : h / 2;

  return {
    id: `cat-${presetId}-${Date.now()}-${index}`,
    name: `${spec.name} #${index}`,
    layer: 'custom',
    positionMm: [Math.round(offsetX), Math.round(yPos), Math.round(offsetZ)],
    sizeMm: [w, h, d],
    rotationRad: [0, 0, 0],
    material: spec.defaultMaterial,
    profileType: 'solid-box',
    hollowProfile: false,
    wallThicknessMm: Math.min(w, h, d),
    visible: true,
    locked: false,
    isParametric: false,
  };
}
