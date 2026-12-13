/**
 * ForgeOS — Pure 3D Parametric Scene Builder (Zero React / Zero DOM)
 * Generates millimeter-accurate 3D structural primitives and computes real physical
 * mass (kg) and cost estimates from hollow-section metal profiles.
 */

import type { BaseMaterial } from '@/core/types';
import { CAD_MATERIALS } from './materials';
import { computeProfileSectionAreaMm2, type MetalProfileType } from './profiles';
import type { SurfaceFinish } from './colorResolver';
import {
  buildFurnitureShelfAssembly,
  buildMezzanineAssembly,
  buildModernMansionAssembly,
  buildPergolaAssembly,
  buildRoomStudioAssembly,
  buildStairSpineAssembly,
} from './assemblies';

export type CadShapeType =
  | 'box'
  | 'cylinder'
  | 'wedge'
  | 'sphere'
  | 'polygon'
  | 'arch'
  | 'torus'
  | 'cone'
  | 'stairs'
  | 'capsule'
  | 'terrain'
  | 'text3d'
  | 'lathe'
  | 'arc-wall'
  | 'tube-sweep'
  | 'csg-mesh';

export type CsgBooleanOp = 'subtract' | 'intersect' | 'union';

export interface CsgRecipe3D {
  op: CsgBooleanOp;
  base: CadElement3D;
  tool: CadElement3D;
}

export interface ConstructionGuide3D {
  id: string;
  startMm: [number, number, number];
  endMm: [number, number, number];
  kind: 'line' | 'angle';
  label?: string;
}

export type LathePreset = 'vase' | 'column' | 'dome' | 'pedestal';

export type IfcClassType =
  | 'IfcWall'
  | 'IfcSlab'
  | 'IfcColumn'
  | 'IfcBeam'
  | 'IfcDoor'
  | 'IfcWindow'
  | 'IfcStair'
  | 'IfcRoof'
  | 'IfcFurniture'
  | 'IfcSite'
  | 'IfcBuildingElementProxy';

export const IFC_CLASS_LIST: { id: IfcClassType; label: string }[] = [
  { id: 'IfcWall', label: 'IfcWall (Parede / Muro)' },
  { id: 'IfcSlab', label: 'IfcSlab (Laje / Piso)' },
  { id: 'IfcColumn', label: 'IfcColumn (Pilar / Coluna)' },
  { id: 'IfcBeam', label: 'IfcBeam (Viga / Perfil)' },
  { id: 'IfcDoor', label: 'IfcDoor (Porta / Portão)' },
  { id: 'IfcWindow', label: 'IfcWindow (Janela / Vidro)' },
  { id: 'IfcStair', label: 'IfcStair (Escada)' },
  { id: 'IfcRoof', label: 'IfcRoof (Cobertura / Telhado)' },
  { id: 'IfcFurniture', label: 'IfcFurniture (Mobiliário)' },
  { id: 'IfcSite', label: 'IfcSite (Terreno / Paisagismo)' },
  { id: 'IfcBuildingElementProxy', label: 'IfcProxy (Genérico)' },
];

export function inferIfcClass(el: CadElement3D): IfcClassType {
  if (el.ifcClass) return el.ifcClass;
  const n = el.name.toLowerCase();
  if (el.shapeType === 'terrain' || n.includes('terreno') || n.includes('grama') || n.includes('árvore'))
    return 'IfcSite';
  if (el.shapeType === 'stairs' || n.includes('escada') || n.includes('degrau')) return 'IfcStair';
  if (n.includes('parede') || n.includes('muro')) return 'IfcWall';
  if (n.includes('laje') || n.includes('piso') || n.includes('deck') || n.includes('piscina')) return 'IfcSlab';
  if (n.includes('janela') || el.material === 'clear-glass' || el.material === 'smoked-glass') return 'IfcWindow';
  if (n.includes('porta') || n.includes('portão')) return 'IfcDoor';
  if (el.shapeType === 'wedge' || n.includes('telhado') || n.includes('marquise') || n.includes('cobertura'))
    return 'IfcRoof';
  if (
    n.includes('mesa') ||
    n.includes('sofá') ||
    n.includes('cama') ||
    n.includes('cadeira') ||
    n.includes('poltrona') ||
    n.includes('armário') ||
    n.includes('ilha') ||
    n.includes('prateleira') ||
    n.includes('tapete')
  )
    return 'IfcFurniture';
  if (n.includes('coluna') || n.includes('pilar') || el.sizeMm[1] > Math.max(el.sizeMm[0], el.sizeMm[2]) * 1.8)
    return 'IfcColumn';
  if (el.hollowProfile || n.includes('viga') || n.includes('perfil') || n.includes('metalon')) return 'IfcBeam';
  return 'IfcBuildingElementProxy';
}

export type CadTemplateId =
  | 'modern-mansion'
  | 'pergola-arch'
  | 'stair-spine'
  | 'room-studio'
  | 'mezzanine-steel'
  | 'furniture-shelf'
  | 'g750-vanguard'
  | 'industrial-frame'
  | 'guardrail-nbr'
  | 'blank-canvas';

export type SceneLayerId = 'frame' | 'slats' | 'bracing' | 'hardware' | 'custom';

export interface CadElement3D {
  id: string;
  name: string;
  layer: SceneLayerId;
  /** Center position in millimeters [x, y, z] where y=0 is ground plane */
  positionMm: [number, number, number];
  /** Box dimensions in millimeters [width, height, depth] */
  sizeMm: [number, number, number];
  /** Euler rotation in radians [rx, ry, rz] */
  rotationRad: [number, number, number];
  material: BaseMaterial;
  /** Optional custom hex color override (e.g., #89CFF0 from "azul bebê") */
  customColorHex?: string;
  /** Optional PBR surface finish when painted with a custom color */
  surfaceFinish?: SurfaceFinish;
  /** Optional user-uploaded photo/texture Data URL (e.g. tile, artwork, wallpaper, facade) */
  customTextureUrl?: string;
  /** Repeat multiplier for customTextureUrl (defaults to 1) */
  textureRepeat?: number;
  /** Geometric primitive shape (defaults to 'box' or extruded metal profile) */
  shapeType?: CadShapeType;
  /** 2D XZ polygon vertices in mm (centered around positionMm) when shapeType === 'polygon' */
  polygonPointsMm?: [number, number][];
  /** Optional group ID linking multiple elements (Ctrl+G) */
  groupId?: string;
  /** Optional SketchUp Component ID: editing size/color/material syncs ALL instances live */
  componentId?: string;
  /** Optional BIM IFC 4 classification for quantitative schedules */
  ifcClass?: IfcClassType;
  /** Optional 3D extruded plaque/signage text when shapeType === 'text3d' */
  textContent?: string;
  /** Optional 3D leader callout annotation pinned to the element */
  calloutNote?: string;
  /** Optional 9x9 heightfield grid in mm for sculptable Sandbox terrain */
  terrainHeightsMm?: number[];
  /** Optional 360° revolution profile preset when shapeType === 'lathe' (Follow Me) */
  lathePreset?: LathePreset;
  /** Optional edge bevel / fillet radius in mm (0 = sharp 90°, up to 120mm) */
  bevelMm?: number;
  /** Relative XZ control & end points (mm) for curved arc-wall (start is [0, 0]) */
  arcControlPointMm?: [number, number];
  arcEndPointMm?: [number, number];
  /** Relative 3D points (mm) for Follow Me tubular sweep path */
  sweepPathMm?: [number, number, number][];
  /** Cross-section radius in mm for tube-sweep (defaults to 45mm) */
  tubeRadiusMm?: number;
  /** Non-destructive recursive BVH-CSG boolean recipe when shapeType === 'csg-mesh' */
  csgRecipe?: CsgRecipe3D;
  /** Marks architectural doors/windows that punch live non-destructive holes in overlapping walls */
  isOpeningCutter?: boolean;
  /** Marks element as an architectural light fixture emitting real Three.js light */
  isLightSource?: boolean;
  lightColorHex?: string;
  lightIntensity?: number;
  /** Real structural profile cross-section */
  profileType?: MetalProfileType;
  /** True for hollow structural metal tubes; false for solid slabs/motors */
  hollowProfile: boolean;
  /** Wall thickness in mm (used for hollow profile mass calculation) */
  wallThicknessMm: number;
  visible: boolean;
  locked: boolean;
  isParametric: boolean;
}

export interface ParametricModelConfig {
  template: CadTemplateId;
  modelCode: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  profileThicknessMm: number;
  material: BaseMaterial;
  slatSpacingMm: number;
  includeAutomationMotor: boolean;
}

export interface EngineeringSummary3D {
  elementCount: number;
  totalLinearMeters: number;
  estimatedMassKg: number;
  materialCostBRL: number;
  fabricationCostBRL: number;
  totalEstimateBRL: number;
}

export const DEFAULT_MODEL_CONFIG: ParametricModelConfig = {
  template: 'pergola-arch',
  modelCode: 'ARCH-PERGOLA',
  widthMm: 4200,
  heightMm: 2700,
  depthMm: 3200,
  profileThicknessMm: 2.5,
  material: 'carbon-steel',
  slatSpacingMm: 95,
  includeAutomationMotor: true,
};

/**
 * Computes physical mass (kg) of a single 3D element from its outer dimensions,
 * wall thickness (if hollow tube), and material density.
 */
export function computeElementMassKg(el: CadElement3D): number {
  const spec = CAD_MATERIALS[el.material];
  const [w, h, d] = el.sizeMm.map((v) => Math.max(1, v));

  if (!el.hollowProfile || el.profileType === 'solid-box') {
    const volM3 = (w / 1000) * (h / 1000) * (d / 1000) * 0.35;
    return volM3 * spec.densityKgPerM3;
  }

  // Determine longitudinal axis (longest dimension) and cross-section (other two)
  const dims = [w, h, d].sort((a, b) => a - b);
  const [secA, secB, length] = dims;
  const profile: MetalProfileType = el.profileType ?? 'metalon-square';
  const steelAreaMm2 = computeProfileSectionAreaMm2(profile, secA, secB, el.wallThicknessMm);

  const volumeM3 = (steelAreaMm2 * length) / 1e9;
  return volumeM3 * spec.densityKgPerM3;
}

/**
 * Generates the parametric 3D structural elements for a given configuration.
 */
export function buildParametricScene(config: ParametricModelConfig): CadElement3D[] {
  if (config.template === 'blank-canvas') {
    return [];
  }
  if (config.template === 'modern-mansion') {
    return buildModernMansionAssembly(config);
  }
  if (config.template === 'pergola-arch') {
    return buildPergolaAssembly(config);
  }
  if (config.template === 'stair-spine') {
    return buildStairSpineAssembly(config);
  }
  if (config.template === 'room-studio') {
    return buildRoomStudioAssembly(config);
  }
  if (config.template === 'mezzanine-steel') {
    return buildMezzanineAssembly(config);
  }
  if (config.template === 'furniture-shelf') {
    return buildFurnitureShelfAssembly(config);
  }

  const elements: CadElement3D[] = [];
  const W = Math.max(800, Math.min(8000, config.widthMm));
  const H =
    config.template === 'guardrail-nbr'
      ? Math.max(1100, Math.min(2000, config.heightMm))
      : Math.max(900, Math.min(4000, config.heightMm));
  const D = Math.max(40, Math.min(160, config.depthMm));
  const t = Math.max(1.2, Math.min(6.0, config.profileThicknessMm));
  const mat = config.material;
  const frameProfile = config.template === 'guardrail-nbr' ? 50 : 80;
  const groundClearance = config.template === 'g750-vanguard' ? 55 : 0;

  // 1. Outer Structural Frame (Bottom, Top, Left, Right)
  elements.push(
    {
      id: 'param-frame-bottom',
      name: 'Longarina Inferior',
      layer: 'frame',
      positionMm: [0, groundClearance + frameProfile / 2, 0],
      sizeMm: [W, frameProfile, D],
      rotationRad: [0, 0, 0],
      material: mat,
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'param-frame-top',
      name: 'Longarina Superior',
      layer: 'frame',
      positionMm: [0, groundClearance + H - frameProfile / 2, 0],
      sizeMm: [W, frameProfile, D],
      rotationRad: [0, 0, 0],
      material: mat,
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'param-frame-left',
      name: 'Montante Esquerdo',
      layer: 'frame',
      positionMm: [-W / 2 + frameProfile / 2, groundClearance + H / 2, 0],
      sizeMm: [frameProfile, H - frameProfile * 2, D],
      rotationRad: [0, 0, 0],
      material: mat,
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
    {
      id: 'param-frame-right',
      name: 'Montante Direito',
      layer: 'frame',
      positionMm: [W / 2 - frameProfile / 2, groundClearance + H / 2, 0],
      sizeMm: [frameProfile, H - frameProfile * 2, D],
      rotationRad: [0, 0, 0],
      material: mat,
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    },
  );

  const innerW = W - frameProfile * 2;
  const innerH = H - frameProfile * 2;

  // 2. Template-specific internal structure
  if (config.template === 'g750-vanguard') {
    // Center vertical mullion
    elements.push({
      id: 'param-center-mullion',
      name: 'Coluna Central de Reforço',
      layer: 'bracing',
      positionMm: [0, groundClearance + H / 2, 0],
      sizeMm: [60, innerH, D * 0.9],
      rotationRad: [0, 0, 0],
      material: mat,
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    });

    // Horizontal architectural louver slats (matching Figma G-750 Vanguard)
    const spacing = Math.max(55, config.slatSpacingMm);
    const slatH = Math.min(48, spacing * 0.58);
    const count = Math.max(2, Math.floor(innerH / spacing));
    const startY = groundClearance + frameProfile + spacing / 2;

    for (let i = 0; i < count; i++) {
      const y = startY + i * spacing;
      if (y + slatH / 2 >= groundClearance + H - frameProfile) break;
      elements.push({
        id: `param-slat-${i + 1}`,
        name: `Brise Horizontal #${i + 1}`,
        layer: 'slats',
        positionMm: [0, y, 0],
        sizeMm: [innerW, slatH, D * 0.55],
        rotationRad: [0, 0, 0],
        material: mat,
        hollowProfile: true,
        wallThicknessMm: Math.max(1.2, t * 0.75),
        visible: true,
        locked: false,
        isParametric: true,
      });
    }

    // Diagonal structural brace (left cantilever style as in Figma render)
    const braceLen = Math.hypot(W * 0.28, innerH * 0.92);
    const braceAngle = Math.atan2(innerH * 0.92, W * 0.28);
    elements.push({
      id: 'param-diagonal-brace',
      name: 'Mão Francesa Estrutural',
      layer: 'bracing',
      positionMm: [-W * 0.34, groundClearance + H / 2, D * 0.55],
      sizeMm: [braceLen, 55, 35],
      rotationRad: [0, 0, braceAngle],
      material: mat,
      hollowProfile: true,
      wallThicknessMm: t,
      visible: true,
      locked: false,
      isParametric: true,
    });

    // Bottom rail + rollers + optional automation motor
    elements.push({
      id: 'param-ground-rail',
      name: 'Trilho Deslizante de Piso',
      layer: 'hardware',
      positionMm: [0, 14, 0],
      sizeMm: [W + 400, 28, 50],
      rotationRad: [0, 0, 0],
      material: 'carbon-steel',
      hollowProfile: false,
      wallThicknessMm: 4,
      visible: true,
      locked: true,
      isParametric: true,
    });

    if (config.includeAutomationMotor) {
      elements.push({
        id: 'param-motor-g750',
        name: 'Automatizador G-750 Industrial',
        layer: 'hardware',
        positionMm: [-W * 0.38, 170, D * 1.45],
        sizeMm: [290, 310, 210],
        rotationRad: [0, 0, 0],
        material: 'carbon-steel',
        hollowProfile: false,
        wallThicknessMm: 3,
        visible: true,
        locked: false,
        isParametric: true,
      });
    }
  } else if (config.template === 'industrial-frame' || config.template === 'guardrail-nbr') {
    const spacing = config.template === 'guardrail-nbr' ? 110 : Math.max(70, config.slatSpacingMm);
    const barW = config.template === 'guardrail-nbr' ? 25 : 40;
    const count = Math.max(2, Math.floor(innerW / spacing));
    const actualSpacing = innerW / (count + 1);

    for (let i = 1; i <= count; i++) {
      const x = -innerW / 2 + i * actualSpacing;
      elements.push({
        id: `param-vbar-${i}`,
        name: `Barra Vertical #${i}`,
        layer: 'slats',
        positionMm: [x, groundClearance + H / 2, 0],
        sizeMm: [barW, innerH, D * 0.6],
        rotationRad: [0, 0, 0],
        material: mat,
        hollowProfile: true,
        wallThicknessMm: Math.max(1.2, t * 0.8),
        visible: true,
        locked: false,
        isParametric: true,
      });
    }
  }

  return elements;
}

/**
 * Aggregates real physical mass (kg), linear meters, and live estimate for all visible scene elements.
 */
export function computeEngineeringSummary3D(elements: CadElement3D[]): EngineeringSummary3D {
  const visible = elements.filter((el) => el.visible);
  let totalMassKg = 0;
  let totalLinearMeters = 0;
  let materialCostBRL = 0;

  for (const el of visible) {
    const mass = computeElementMassKg(el);
    totalMassKg += mass;
    const longestMm = Math.max(el.sizeMm[0], el.sizeMm[1], el.sizeMm[2]);
    totalLinearMeters += longestMm / 1000;
    materialCostBRL += mass * CAD_MATERIALS[el.material].pricePerKgBRL;
  }

  const fabricationCostBRL = totalLinearMeters * 18.5 + visible.length * 14.0;
  const totalEstimateBRL = (materialCostBRL + fabricationCostBRL) * 1.55;

  return {
    elementCount: visible.length,
    totalLinearMeters: Number(totalLinearMeters.toFixed(2)),
    estimatedMassKg: Number(totalMassKg.toFixed(1)),
    materialCostBRL: Number(materialCostBRL.toFixed(2)),
    fabricationCostBRL: Number(fabricationCostBRL.toFixed(2)),
    totalEstimateBRL: Number(totalEstimateBRL.toFixed(2)),
  };
}
