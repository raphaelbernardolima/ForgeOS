/**
 * ForgeOS — Pure Minecraft × SketchUp Face-Snap Placement Kernel (Zero React / Zero DOM)
 * Computes flush 3D placement coordinates when hovering over the ground plane OR any
 * face of an existing 3D solid — zero overlap, zero Z-fighting, exact grid alignment.
 */

import type { BaseMaterial } from '@/core/types';
import type { CadShapeType } from './parametricBuilder';

export interface BuilderBlockPreset {
  slot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  id: string;
  label: string;
  shortLabel: string;
  shapeType: CadShapeType;
  sizeMm: [number, number, number];
  material: BaseMaterial;
  bevelMm?: number;
  isLightSource?: boolean;
  lightColorHex?: string;
  lightIntensity?: number;
  swatchHex: string;
}

export const BUILDER_HOTBAR_BLOCKS: BuilderBlockPreset[] = [
  {
    slot: 1,
    id: 'concrete-cube',
    label: 'Bloco Concreto 1×1m',
    shortLabel: 'Bloco',
    shapeType: 'box',
    sizeMm: [1000, 1000, 1000],
    material: 'concrete',
    swatchHex: '#94A3B8',
  },
  {
    slot: 2,
    id: 'plaster-wall',
    label: 'Parede Reboco 2×2.8m',
    shortLabel: 'Parede',
    shapeType: 'box',
    sizeMm: [2000, 2800, 200],
    material: 'plaster-white',
    swatchHex: '#F1F5F9',
  },
  {
    slot: 3,
    id: 'brick-block',
    label: 'Tijolo Aparente 1×0.5m',
    shortLabel: 'Tijolo',
    shapeType: 'box',
    sizeMm: [1000, 500, 250],
    material: 'terracotta-brick',
    swatchHex: '#B45339',
  },
  {
    slot: 4,
    id: 'oak-deck',
    label: 'Deck / Madeira 1×1m',
    shortLabel: 'Madeira',
    shapeType: 'box',
    sizeMm: [1000, 200, 1000],
    material: 'oak-wood',
    swatchHex: '#B58352',
  },
  {
    slot: 5,
    id: 'glass-panel',
    label: 'Vidro Panorâmico 1.5×2.4m',
    shortLabel: 'Vidro',
    shapeType: 'box',
    sizeMm: [1500, 2400, 50],
    material: 'clear-glass',
    swatchHex: '#38BDF8',
  },
  {
    slot: 6,
    id: 'steel-pillar',
    label: 'Pilar Metálico 20×280cm',
    shortLabel: 'Pilar',
    shapeType: 'box',
    sizeMm: [200, 2800, 200],
    material: 'carbon-steel',
    swatchHex: '#1E293B',
  },
  {
    slot: 7,
    id: 'floor-slab',
    label: 'Laje / Piso 2×2m',
    shortLabel: 'Laje',
    shapeType: 'box',
    sizeMm: [2000, 200, 2000],
    material: 'travertine-marble',
    swatchHex: '#E5DDD0',
  },
  {
    slot: 8,
    id: 'roof-ramp',
    label: 'Telhado / Rampa 2×0.8m',
    shortLabel: 'Rampa',
    shapeType: 'wedge',
    sizeMm: [2000, 800, 2000],
    material: 'corten-steel',
    swatchHex: '#9A3412',
  },
  {
    slot: 9,
    id: 'led-spot',
    label: 'Luminária LED Quente',
    shortLabel: 'Luz LED',
    shapeType: 'cylinder',
    sizeMm: [220, 120, 220],
    material: 'brushed-brass',
    isLightSource: true,
    lightColorHex: '#FDE68A',
    lightIntensity: 24,
    swatchHex: '#F59E0B',
  },
];

function snapToStep(val: number, step: number): number {
  if (!Number.isFinite(val)) return 0;
  if (step <= 0) return Math.round(val);
  return Math.round(val / step) * step;
}

/**
 * Returns the effective world-axis footprint [effW, effH, effD] of a block rotated
 * by `rotationYRad` around the Y axis (supports 0°, 90°, 180°, 270° cleanly).
 */
export function getRotatedFootprintMm(
  sizeMm: [number, number, number],
  rotationYRad: number,
): [number, number, number] {
  const cos = Math.abs(Math.cos(rotationYRad));
  const sin = Math.abs(Math.sin(rotationYRad));
  const effW = sizeMm[0] * cos + sizeMm[2] * sin;
  const effD = sizeMm[0] * sin + sizeMm[2] * cos;
  return [Math.round(effW), Math.round(sizeMm[1]), Math.round(effD)];
}

/**
 * Computes the exact center `positionMm` so a new block sits 100% flush against the
 * hovered surface (`hitPointMm`, `worldNormal`) with zero overlap and zero Z-fighting.
 * - On the dominant face normal axis: places flush (`hit + sign * halfExtent`) without drifting into the hit block.
 * - On the two tangent axes: snaps cleanly to `snapMm` grid for effortless Minecraft-style alignment.
 * - Never sinks below the floor (`Y >= effH / 2`).
 */
export function computeFaceSnapPlacement(
  hitPointMm: [number, number, number],
  worldNormal: [number, number, number],
  blockSizeMm: [number, number, number],
  rotationYRad = 0,
  snapMm = 100,
): [number, number, number] {
  const [effW, effH, effD] = getRotatedFootprintMm(blockSizeMm, rotationYRad);
  const half: [number, number, number] = [effW / 2, effH / 2, effD / 2];

  const nx = Number.isFinite(worldNormal[0]) ? worldNormal[0] : 0;
  const ny = Number.isFinite(worldNormal[1]) ? worldNormal[1] : 1;
  const nz = Number.isFinite(worldNormal[2]) ? worldNormal[2] : 0;
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);

  let cx: number;
  let cy: number;
  let cz: number;

  if (ay >= ax && ay >= az) {
    // Top (+Y) or Bottom (-Y) face (includes ground plane Y=0!)
    const sign = ny >= 0 ? 1 : -1;
    cx = snapToStep(hitPointMm[0], snapMm);
    cy = Math.round(hitPointMm[1] + sign * half[1]);
    cz = snapToStep(hitPointMm[2], snapMm);
  } else if (ax >= ay && ax >= az) {
    // Side ±X face
    const sign = nx >= 0 ? 1 : -1;
    cx = Math.round(hitPointMm[0] + sign * half[0]);
    cy = snapToStep(hitPointMm[1], snapMm);
    cz = snapToStep(hitPointMm[2], snapMm);
  } else {
    // Front/Back ±Z face
    const sign = nz >= 0 ? 1 : -1;
    cx = snapToStep(hitPointMm[0], snapMm);
    cy = snapToStep(hitPointMm[1], snapMm);
    cz = Math.round(hitPointMm[2] + sign * half[2]);
  }

  // Clamp bottom cleanly onto floor Y=0 so blocks never sink underground
  if (cy < half[1]) {
    cy = half[1];
  }

  return [cx, cy, cz];
}
