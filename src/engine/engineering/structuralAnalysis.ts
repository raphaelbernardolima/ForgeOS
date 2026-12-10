/**
 * ForgeOS — Real-Time Structural Engineering Analysis Kernel (ABNT NBR 8800 / 6120 / 6123)
 * Computes:
 * - Moment of Inertia I_x (mm⁴), Cross-Section Area A (mm²), Radius of Gyration r_g (mm)
 * - Distributed load: self-weight + NBR 6120 live load + NBR 6123 dynamic wind pressure q = 0.613·V₀²
 * - Beam deflection δ under Simply-Supported (5wL⁴/384EI), Fixed-Fixed (wL⁴/384EI), or Cantilever (wL⁴/8EI)
 * - Column Euler Buckling Critical Load P_cr = π²·E·I / (K·L)² & Slenderness λ = K·L / r_g (NBR 8800 λ ≤ 200)
 * - Global Statics: 3D Center of Gravity (CoG), Total Foundation Load (kN), Avg Support Reaction (kN)
 * - Automatic Reinforcement Recommendations for warning/critical elements.
 *
 * NOTE: Provides engineering pre-dimensioning; final structural certification requires
 * a licensed structural engineer (ART/RRT).
 */

import type { BaseMaterial } from '@/core/types';
import { computeElementMassKg, type CadElement3D } from '../cad3d/parametricBuilder';
import { computeProfileSectionAreaMm2, type MetalProfileType } from '../cad3d/profiles';

export type StructuralStatus = 'safe' | 'warning' | 'critical';
export type SupportCondition = 'simply-supported' | 'fixed-fixed' | 'cantilever';

export interface StructuralLoadConfig {
  /** NBR 6120 distributed live load in kg/m (e.g. 50 roof, 150 residential, 250 commercial, 400 industrial) */
  liveLoadKgPerMeter: number;
  /** NBR 6123 basic wind speed V0 in m/s (Brazil: 30 to 50 m/s) */
  windSpeedMs: number;
  /** Beam/column end support boundary condition */
  supportCondition: SupportCondition;
}

export const DEFAULT_LOAD_CONFIG: StructuralLoadConfig = {
  liveLoadKgPerMeter: 45,
  windSpeedMs: 35,
  supportCondition: 'simply-supported',
};

export interface MechanicalProperties {
  youngsModulusMPa: number; // E in MPa (N/mm²)
  yieldStrengthMPa: number; // σ_y in MPa (N/mm²)
}

export const MECHANICAL_PROPERTIES: Record<BaseMaterial, MechanicalProperties> = {
  'carbon-steel': { youngsModulusMPa: 200_000, yieldStrengthMPa: 250 },
  aluminum: { youngsModulusMPa: 69_000, yieldStrengthMPa: 145 },
  'corten-steel': { youngsModulusMPa: 200_000, yieldStrengthMPa: 345 },
  'brushed-brass': { youngsModulusMPa: 100_000, yieldStrengthMPa: 200 },
  concrete: { youngsModulusMPa: 30_000, yieldStrengthMPa: 25 },
  'plaster-white': { youngsModulusMPa: 12_000, yieldStrengthMPa: 8 },
  'terracotta-brick': { youngsModulusMPa: 14_000, yieldStrengthMPa: 10 },
  'travertine-marble': { youngsModulusMPa: 45_000, yieldStrengthMPa: 18 },
  'oak-wood': { youngsModulusMPa: 11_000, yieldStrengthMPa: 40 },
  'mdf-graphite': { youngsModulusMPa: 3_500, yieldStrengthMPa: 22 },
  'clear-glass': { youngsModulusMPa: 70_000, yieldStrengthMPa: 45 },
  'smoked-glass': { youngsModulusMPa: 70_000, yieldStrengthMPa: 45 },
  'pool-water': { youngsModulusMPa: 2_200, yieldStrengthMPa: 100 },
};

export interface ElementStressResult {
  elementId: string;
  name: string;
  isColumn: boolean;
  spanMm: number;
  momentOfInertiaMm4: number;
  deflectionMm: number;
  deflectionLimitMm: number; // L / 300 (or L / 150 cantilever)
  bendingStressMPa: number;
  shearForceKn: number;
  bendingMomentKnm: number;
  slendernessRatio: number; // λ = K·L / r_g
  eulerBucklingKn: number; // P_cr in kN (for columns)
  safetyFactor: number;
  utilizationRatio: number; // 0..1+ (higher = more stressed)
  status: StructuralStatus;
  heatmapColor: string;
  recommendation?: string;
}

export interface StructuralReport {
  analyzedCount: number;
  safeCount: number;
  warningCount: number;
  criticalCount: number;
  maxDeflectionMm: number;
  minSafetyFactor: number;
  maxSlenderness: number;
  worstElementName: string;
  overallStatus: StructuralStatus;
  totalMassKg: number;
  totalVerticalLoadKn: number;
  windPressurePa: number;
  centerOfGravityMm: [number, number, number];
  supportCount: number;
  avgSupportReactionKn: number;
  loadConfig: StructuralLoadConfig;
  byElementId: Record<string, ElementStressResult>;
}

const STATUS_COLORS: Record<StructuralStatus, string> = {
  safe: '#10B981',     // Emerald 500
  warning: '#F59E0B',  // Amber 500
  critical: '#EF4444', // Red 500
};

/**
 * Approximates second moment of area I_x (mm⁴) for structural cross-sections.
 */
export function computeMomentOfInertiaMm4(
  profile: MetalProfileType,
  bMm: number,
  hMm: number,
  wallMm: number,
): number {
  const b = Math.max(8, bMm);
  const h = Math.max(8, hMm);
  const t = Math.max(1, Math.min(wallMm, b / 2, h / 2));

  switch (profile) {
    case 'metalon-square':
    case 'metalon-rect': {
      const bi = Math.max(0, b - 2 * t);
      const hi = Math.max(0, h - 2 * t);
      return (b * Math.pow(h, 3) - bi * Math.pow(hi, 3)) / 12;
    }
    case 'i-beam': {
      const voidW = Math.max(0, b - t);
      const voidH = Math.max(0, h - 2 * t);
      return (b * Math.pow(h, 3) - voidW * Math.pow(voidH, 3)) / 12;
    }
    case 'channel-u': {
      const voidW = Math.max(0, b - t);
      const voidH = Math.max(0, h - 2 * t);
      return ((b * Math.pow(h, 3) - voidW * Math.pow(voidH, 3)) / 12) * 0.92;
    }
    case 'angle-l': {
      return ((b * Math.pow(h, 3)) / 12) * 0.35;
    }
    case 'round-tube': {
      const rOut = Math.min(b, h) / 2;
      const rIn = Math.max(0, rOut - t);
      return (Math.PI / 4) * (Math.pow(rOut, 4) - Math.pow(rIn, 4));
    }
    case 'solid-box':
    default:
      return (b * Math.pow(h, 3)) / 12;
  }
}

/**
 * Runs real-time ABNT NBR 8800 / 6120 / 6123 structural analysis across all visible 3D elements.
 * Backward-compatible: accepts either a number (liveLoadKgPerMeter) or Partial<StructuralLoadConfig>.
 */
export function analyzeStructure(
  elements: CadElement3D[],
  loadConfigOrLiveLoad: number | Partial<StructuralLoadConfig> = DEFAULT_LOAD_CONFIG,
): StructuralReport {
  const loadConfig: StructuralLoadConfig =
    typeof loadConfigOrLiveLoad === 'number'
      ? { ...DEFAULT_LOAD_CONFIG, liveLoadKgPerMeter: loadConfigOrLiveLoad }
      : { ...DEFAULT_LOAD_CONFIG, ...loadConfigOrLiveLoad };

  const visible = elements.filter((el) => el.visible);
  const byElementId: Record<string, ElementStressResult> = {};

  // NBR 6123 dynamic wind pressure: q = 0.613 * V0² (N/m² = Pa)
  const windPressurePa = Number((0.613 * Math.pow(loadConfig.windSpeedMs, 2)).toFixed(1));

  // First pass: total mass, Center of Gravity (CoG), and ground-touching support count
  let totalMassKg = 0;
  let cogX = 0;
  let cogY = 0;
  let cogZ = 0;
  let supportCount = 0;

  for (const el of visible) {
    const m = computeElementMassKg(el);
    totalMassKg += m;
    cogX += el.positionMm[0] * m;
    cogY += el.positionMm[1] * m;
    cogZ += el.positionMm[2] * m;

    const bottomMm = el.positionMm[1] - el.sizeMm[1] / 2;
    const isCol = el.sizeMm[1] >= el.sizeMm[0] && el.sizeMm[1] >= el.sizeMm[2];
    if (bottomMm <= 120 && (isCol || el.sizeMm[1] >= 400)) {
      supportCount += 1;
    }
  }

  const centerOfGravityMm: [number, number, number] =
    totalMassKg > 0
      ? [
          Math.round(cogX / totalMassKg),
          Math.round(cogY / totalMassKg),
          Math.round(cogZ / totalMassKg),
        ]
      : [0, 0, 0];

  const effectiveSupports = Math.max(1, supportCount);

  let safeCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let maxDeflectionMm = 0;
  let minSafetyFactor = 99;
  let maxSlenderness = 0;
  let worstElementName = 'Nenhuma peça';
  let totalLiveLoadN = 0;

  // Deflection & moment factors by support condition
  const deflectionFactor =
    loadConfig.supportCondition === 'fixed-fixed'
      ? 1 / 384
      : loadConfig.supportCondition === 'cantilever'
        ? 1 / 8
        : 5 / 384;
  const momentDivisor =
    loadConfig.supportCondition === 'fixed-fixed'
      ? 12
      : loadConfig.supportCondition === 'cantilever'
        ? 2
        : 8;
  const bucklingK =
    loadConfig.supportCondition === 'fixed-fixed'
      ? 0.65
      : loadConfig.supportCondition === 'cantilever'
        ? 2.0
        : 1.0;

  for (const el of visible) {
    const [w, h, d] = el.sizeMm;
    const isColumn = h >= w && h >= d;
    const spanMm = Math.max(w, h, d);
    const sectionB = isColumn ? w : Math.min(w, d);
    const sectionH = isColumn ? d : h;

    const profile: MetalProfileType =
      el.profileType ?? (el.hollowProfile ? 'metalon-square' : 'solid-box');
    const I = Math.max(
      1000,
      computeMomentOfInertiaMm4(profile, sectionB, sectionH, el.wallThicknessMm),
    );
    const areaMm2 = Math.max(
      50,
      computeProfileSectionAreaMm2(profile, sectionB, sectionH, el.wallThicknessMm),
    );
    const radiusOfGyrationMm = Math.sqrt(I / areaMm2);

    const mech = MECHANICAL_PROPERTIES[el.material];
    const massKg = computeElementMassKg(el);
    const selfWeightN = massKg * 9.81;

    // Wind load on exposed lateral area (m² * Pa = N, drag coeff Cd = 1.2)
    const exposedAreaM2 = (spanMm / 1000) * (Math.max(sectionB, sectionH) / 1000);
    const windForceN = windPressurePa * exposedAreaM2 * 1.2;

    const liveLoadN = isColumn ? 0 : (spanMm / 1000) * loadConfig.liveLoadKgPerMeter * 9.81;
    totalLiveLoadN += liveLoadN;

    // Axial compression on columns = tributary share of total structure weight + self-weight
    const axialLoadN = isColumn
      ? selfWeightN + (totalMassKg * 9.81 * 0.65) / effectiveSupports
      : 0;

    // Lateral distributed load on element (gravity + wind component)
    const lateralServiceLoadN = isColumn
      ? windForceN + selfWeightN * 0.15
      : selfWeightN + liveLoadN + windForceN * 0.35;
    const wNPerMm = lateralServiceLoadN / Math.max(100, spanMm);

    // Beam deflection δ = factor * w * L⁴ / (E * I)
    const rawDeflection =
      (deflectionFactor * wNPerMm * Math.pow(spanMm, 4)) / (mech.youngsModulusMPa * I);
    const deflectionMm = Number(
      (isColumn ? rawDeflection * 0.25 : rawDeflection).toFixed(2),
    );
    const deflectionLimitMm = Number(
      (spanMm / (loadConfig.supportCondition === 'cantilever' ? 150 : 300)).toFixed(2),
    );

    // Max bending moment & shear force
    const maxMomentNmm = (wNPerMm * Math.pow(spanMm, 2)) / momentDivisor;
    const shearForceKn = Number((lateralServiceLoadN / 2000).toFixed(2));
    const bendingMomentKnm = Number((maxMomentNmm / 1_000_000).toFixed(3));

    const cMm = sectionH / 2;
    const bendingStressMPa = Number(
      Math.max(0.1, (maxMomentNmm * cMm) / I + (isColumn ? axialLoadN / areaMm2 : 0)).toFixed(2),
    );

    // Euler Buckling for Columns: P_cr = π²·E·I / (K·L)²
    const effectiveLengthMm = bucklingK * spanMm;
    const slendernessRatio = isColumn
      ? Number((effectiveLengthMm / Math.max(1, radiusOfGyrationMm)).toFixed(1))
      : 0;
    const eulerBucklingN = isColumn
      ? (Math.PI * Math.PI * mech.youngsModulusMPa * I) / Math.pow(Math.max(100, effectiveLengthMm), 2)
      : 0;
    const eulerBucklingKn = Number((eulerBucklingN / 1000).toFixed(2));

    const yieldSafetyFactor = mech.yieldStrengthMPa / Math.max(0.1, bendingStressMPa);
    const bucklingSafetyFactor =
      isColumn && axialLoadN > 0 ? eulerBucklingN / axialLoadN : 99;
    const safetyFactor = Number(
      Math.min(50, Math.min(yieldSafetyFactor, bucklingSafetyFactor)).toFixed(2),
    );

    const deflectionRatio = deflectionMm / Math.max(0.5, deflectionLimitMm);
    const slendernessPenalty = isColumn && slendernessRatio > 200 ? 1.25 : 0;
    const stressRatio = 1 / Math.max(0.1, safetyFactor);
    const utilizationRatio = Number(
      Math.max(deflectionRatio, stressRatio * 1.5, slendernessPenalty).toFixed(2),
    );

    let status: StructuralStatus = 'safe';
    let recommendation: string | undefined;

    if (safetyFactor < 1.35 || deflectionRatio > 1.15 || slendernessRatio > 240) {
      status = 'critical';
      criticalCount++;
      recommendation = isColumn
        ? `Pilar esbelto (λ=${slendernessRatio}) ou flambagem crítica: aumentar seção ou reduzir vão livre.`
        : `Flecha (${deflectionMm}mm) ou tensão crítica: trocar para Viga I / Aço Corten ou adicionar apoio intermediário.`;
    } else if (safetyFactor < 2.2 || deflectionRatio > 0.75 || slendernessRatio > 180) {
      status = 'warning';
      warningCount++;
      recommendation = isColumn
        ? `Atenção à esbeltez (λ=${slendernessRatio}): considerar contraventamento ou parede mais espessa.`
        : `Utilização elevada: aumentar espessura de parede (+1.0mm) para maior folga NBR 8800.`;
    } else {
      safeCount++;
    }

    if (deflectionMm > maxDeflectionMm) maxDeflectionMm = deflectionMm;
    if (slendernessRatio > maxSlenderness) maxSlenderness = slendernessRatio;
    if (safetyFactor < minSafetyFactor) {
      minSafetyFactor = safetyFactor;
      worstElementName = el.name;
    }

    byElementId[el.id] = {
      elementId: el.id,
      name: el.name,
      isColumn,
      spanMm: Math.round(spanMm),
      momentOfInertiaMm4: Math.round(I),
      deflectionMm,
      deflectionLimitMm,
      bendingStressMPa,
      shearForceKn,
      bendingMomentKnm,
      slendernessRatio,
      eulerBucklingKn,
      safetyFactor,
      utilizationRatio,
      status,
      heatmapColor: STATUS_COLORS[status],
      recommendation,
    };
  }

  const totalVerticalLoadKn = Number(((totalMassKg * 9.81 + totalLiveLoadN) / 1000).toFixed(2));
  const avgSupportReactionKn = Number((totalVerticalLoadKn / effectiveSupports).toFixed(2));

  const overallStatus: StructuralStatus =
    criticalCount > 0 ? 'critical' : warningCount > 0 ? 'warning' : 'safe';

  return {
    analyzedCount: visible.length,
    safeCount,
    warningCount,
    criticalCount,
    maxDeflectionMm: Number(maxDeflectionMm.toFixed(2)),
    minSafetyFactor: visible.length > 0 ? Number(minSafetyFactor.toFixed(2)) : 0,
    maxSlenderness: Number(maxSlenderness.toFixed(1)),
    worstElementName,
    overallStatus,
    totalMassKg: Number(totalMassKg.toFixed(1)),
    totalVerticalLoadKn,
    windPressurePa,
    centerOfGravityMm,
    supportCount: effectiveSupports,
    avgSupportReactionKn,
    loadConfig,
    byElementId,
  };
}
