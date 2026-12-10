/**
 * ForgeOS — Physical Material Library (CAD 3D Engine)
 * Aligned with Figma ForgeFlow Material Specs: Carbon Steel, Aluminum, Cortén.
 */

import type { BaseMaterial } from '@/core/types';

export interface MaterialSpec {
  id: BaseMaterial;
  label: string;
  shortLabel: string;
  densityKgPerM3: number;
  pricePerKgBRL: number;
  colorHex: string;
  metalness: number;
  roughness: number;
  description: string;
}

export const CAD_MATERIALS: Record<BaseMaterial, MaterialSpec> = {
  'carbon-steel': {
    id: 'carbon-steel',
    label: 'Aço Carbono',
    shortLabel: 'Carbon Steel',
    densityKgPerM3: 7850,
    pricePerKgBRL: 16.5,
    colorHex: '#272C33',
    metalness: 0.72,
    roughness: 0.38,
    description: 'Alta rigidez estrutural com pintura eletrostática microtexturizada.',
  },
  aluminum: {
    id: 'aluminum',
    label: 'Alumínio',
    shortLabel: 'Aluminum',
    densityKgPerM3: 2700,
    pricePerKgBRL: 34.0,
    colorHex: '#CBD5E1',
    metalness: 0.85,
    roughness: 0.24,
    description: 'Leve, imune à corrosão marítima, ideal para grandes vãos automatizados.',
  },
  'corten-steel': {
    id: 'corten-steel',
    label: 'Aço Corten',
    shortLabel: 'Cortén',
    densityKgPerM3: 7850,
    pricePerKgBRL: 24.8,
    colorHex: '#8C4323',
    metalness: 0.45,
    roughness: 0.68,
    description: 'Pátina oxidada arquitetônica de alta durabilidade externa.',
  },
};

export const CAD_MATERIAL_LIST: MaterialSpec[] = Object.values(CAD_MATERIALS);
