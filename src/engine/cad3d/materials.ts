/**
 * ForgeOS — Universal Physical PBR Material Library
 * Covers Metals, Architecture, Woodwork & Architectural Glass with real densities (kg/m³),
 * pricing, and physically-based Three.js shading parameters.
 */

import type { BaseMaterial } from '@/core/types';

export type MaterialCategory = 'metals' | 'architecture' | 'wood-glass';

export interface MaterialSpec {
  id: BaseMaterial;
  category: MaterialCategory;
  label: string;
  shortLabel: string;
  densityKgPerM3: number;
  pricePerKgBRL: number;
  colorHex: string;
  metalness: number;
  roughness: number;
  transparent?: boolean;
  opacity?: number;
  description: string;
}

export const CAD_MATERIALS: Record<BaseMaterial, MaterialSpec> = {
  // --- METALS ---
  'carbon-steel': {
    id: 'carbon-steel',
    category: 'metals',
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
    category: 'metals',
    label: 'Alumínio',
    shortLabel: 'Aluminum',
    densityKgPerM3: 2700,
    pricePerKgBRL: 34.0,
    colorHex: '#CBD5E1',
    metalness: 0.85,
    roughness: 0.24,
    description: 'Leve, imune à corrosão marítima, ideal para grandes vãos e esquadrias.',
  },
  'corten-steel': {
    id: 'corten-steel',
    category: 'metals',
    label: 'Aço Corten',
    shortLabel: 'Cortén',
    densityKgPerM3: 7850,
    pricePerKgBRL: 24.8,
    colorHex: '#8C4323',
    metalness: 0.45,
    roughness: 0.68,
    description: 'Pátina oxidada arquitetônica de altíssima durabilidade externa.',
  },
  'brushed-brass': {
    id: 'brushed-brass',
    category: 'metals',
    label: 'Latão Escovado',
    shortLabel: 'Latão',
    densityKgPerM3: 8500,
    pricePerKgBRL: 52.0,
    colorHex: '#C29B52',
    metalness: 0.88,
    roughness: 0.28,
    description: 'Acabamento metálico nobre para interiores, corrimãos e mobiliário.',
  },

  // --- ARCHITECTURE ---
  concrete: {
    id: 'concrete',
    category: 'architecture',
    label: 'Concreto Aparente',
    shortLabel: 'Concreto',
    densityKgPerM3: 2400,
    pricePerKgBRL: 0.85,
    colorHex: '#94A3B8',
    metalness: 0.05,
    roughness: 0.9,
    description: 'Concreto arquitetônico estrutural para lajes, paredes e pisos.',
  },
  'plaster-white': {
    id: 'plaster-white',
    category: 'architecture',
    label: 'Alvenaria Branca',
    shortLabel: 'Alvenaria',
    densityKgPerM3: 1800,
    pricePerKgBRL: 0.65,
    colorHex: '#F1F5F9',
    metalness: 0.02,
    roughness: 0.92,
    description: 'Parede rebocada e pintada em branco arquitetônico fosco.',
  },
  'terracotta-brick': {
    id: 'terracotta-brick',
    category: 'architecture',
    label: 'Tijolo Aparente',
    shortLabel: 'Tijolo',
    densityKgPerM3: 1900,
    pricePerKgBRL: 0.95,
    colorHex: '#A6543A',
    metalness: 0.04,
    roughness: 0.88,
    description: 'Alvenaria rústica terracota para fachadas e ambientes industriais.',
  },
  'travertine-marble': {
    id: 'travertine-marble',
    category: 'architecture',
    label: 'Mármore Travertino',
    shortLabel: 'Mármore',
    densityKgPerM3: 2700,
    pricePerKgBRL: 4.5,
    colorHex: '#E7DFD3',
    metalness: 0.1,
    roughness: 0.32,
    description: 'Pedra natural polida para bancadas, degraus e pisos nobres.',
  },

  // --- WOODWORK & GLASS ---
  'oak-wood': {
    id: 'oak-wood',
    category: 'wood-glass',
    label: 'Madeira Carvalho',
    shortLabel: 'Carvalho',
    densityKgPerM3: 720,
    pricePerKgBRL: 14.0,
    colorHex: '#B68656',
    metalness: 0.04,
    roughness: 0.72,
    description: 'Madeira maciça nobre para degraus, pergolados, tampos e prateleiras.',
  },
  'mdf-graphite': {
    id: 'mdf-graphite',
    category: 'wood-glass',
    label: 'MDF Grafite',
    shortLabel: 'MDF',
    densityKgPerM3: 750,
    pricePerKgBRL: 8.5,
    colorHex: '#334155',
    metalness: 0.06,
    roughness: 0.65,
    description: 'Chapa MDF melamínica fosca para marcenaria planejada moderna.',
  },
  'clear-glass': {
    id: 'clear-glass',
    category: 'wood-glass',
    label: 'Vidro Temperado',
    shortLabel: 'Vidro',
    densityKgPerM3: 2500,
    pricePerKgBRL: 18.0,
    colorHex: '#BAE6FD',
    metalness: 0.12,
    roughness: 0.08,
    transparent: true,
    opacity: 0.38,
    description: 'Vidro temperado 10mm translúcido para janelas, fachadas e guarda-corpos.',
  },
  'smoked-glass': {
    id: 'smoked-glass',
    category: 'wood-glass',
    label: 'Vidro Fumê',
    shortLabel: 'Vidro Fumê',
    densityKgPerM3: 2500,
    pricePerKgBRL: 21.0,
    colorHex: '#334155',
    metalness: 0.18,
    roughness: 0.1,
    transparent: true,
    opacity: 0.5,
    description: 'Vidro temperado fumê com controle solar para arquitetura contemporânea.',
  },
  'pool-water': {
    id: 'pool-water',
    category: 'architecture',
    label: 'Água de Piscina',
    shortLabel: 'Água',
    densityKgPerM3: 1000,
    pricePerKgBRL: 0.05,
    colorHex: '#0284C7',
    metalness: 0.12,
    roughness: 0.06,
    transparent: true,
    opacity: 0.82,
    description: 'Espelho d’água refletivo com cáusticas para piscinas e projetos paisagísticos.',
  },
};

export const CAD_MATERIAL_LIST: MaterialSpec[] = Object.values(CAD_MATERIALS);

export const MATERIAL_CATEGORIES: { id: MaterialCategory; label: string }[] = [
  { id: 'metals', label: 'Metais' },
  { id: 'architecture', label: 'Arquitetura' },
  { id: 'wood-glass', label: 'Madeira & Vidro' },
];
