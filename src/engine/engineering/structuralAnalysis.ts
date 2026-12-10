/**
 * ForgeOS — Real-Time Structural Engineering Analysis Kernel (FEA-Lite / Euler-Bernoulli)
 * Computes Moment of Inertia (I), distributed load (self-weight + live load),
 * maximum beam deflection δ = 5·w·L⁴ / (384·E·I), NBR 8800 L/300 serviceability ratio,
 * and Safety Factor (FS) for every visible structural element in the 3D scene.
 *
 * NOTE: Provides indicative pre-dimensioning; final structural certification requires
 * a licensed structural engineer (ART/RRT).
 */

import type { BaseMaterial } from '@/core/types';
import { computeElementMassKg, type CadElement3D } from '../cad3d/parametricBuilder';
import type { MetalProfileType } from '../cad3d/profiles';

export type StructuralStatus = 'safe' | 'warning' | 'critical';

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
  spanMm: number;
  momentOfInertiaMm4: number;
  deflectionMm: number;
  deflectionLimitMm: number; // L / 300 (NBR 8800)
  bendingStressMPa: number;
  safetyFactor: number;
  utilizationRatio: number; // 0..1+ (higher = more stressed)
  status: StructuralStatus;
  heatmapColor: string;
}

export interface StructuralReport {
  analyzedCount: number;
  safeCount: number;
  warningCount: number;
  criticalCount: number;
  maxDeflectionMm: number;
  minSafetyFactor: number;
  worstElementName: string;
  overallStatus: StructuralStatus;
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
      // Strong axis I-beam: outer rectangle minus two side web voids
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
      return (b * Math.pow(h, 3)) / 12 * 0.35;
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
 * Runs real-time Euler-Bernoulli pre-dimensioning analysis across all visible 3D elements.
 */
export function analyzeStructure(
  elements: CadElement3D[],
  liveLoadKgPerMeter = 45,
): StructuralReport {
  const visible = elements.filter((el) => el.visible);
  const byElementId: Record<string, ElementStressResult> = {};

  let safeCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let maxDeflectionMm = 0;
  let minSafetyFactor = 99;
  let worstElementName = 'Nenhuma peça';

  for (const el of visible) {
    const [w, h, d] = el.sizeMm;
    const isVerticalColumn = h >= w && h >= d;
    const spanMm = Math.max(w, h, d);
    const sectionB = isVerticalColumn ? w : Math.min(w, d);
    const sectionH = isVerticalColumn ? d : h;

    const profile: MetalProfileType = el.profileType ?? (el.hollowProfile ? 'metalon-square' : 'solid-box');
    const I = Math.max(1000, computeMomentOfInertiaMm4(profile, sectionB, sectionH, el.wallThicknessMm));
    const mech = MECHANICAL_PROPERTIES[el.material];
    const massKg = computeElementMassKg(el);

    // Distributed load w in N/mm (self-weight + architectural live load on horizontal spans)
    const selfWeightN = massKg * 9.81;
    const serviceLoadN = isVerticalColumn
      ? selfWeightN * 2.5
      : selfWeightN + (spanMm / 1000) * liveLoadKgPerMeter * 9.81;
    const wNPerMm = serviceLoadN / Math.max(100, spanMm);

    // Euler-Bernoulli simply-supported beam deflection: δ = 5·w·L⁴ / (384·E·I)
    // Columns experience axial compression / minimal lateral sway (~15% of bending formula)
    const rawDeflection =
      (5 * wNPerMm * Math.pow(spanMm, 4)) / (384 * mech.youngsModulusMPa * I);
    const deflectionMm = Number(
      (isVerticalColumn ? rawDeflection * 0.12 : rawDeflection).toFixed(2),
    );
    const deflectionLimitMm = Number((spanMm / 300).toFixed(2));

    // Maximum bending moment M = w·L² / 8 -> σ = M·c / I
    const maxMomentNmm = (wNPerMm * Math.pow(spanMm, 2)) / 8;
    const cMm = sectionH / 2;
    const bendingStressMPa = Number(
      Math.max(0.1, ((isVerticalColumn ? maxMomentNmm * 0.2 : maxMomentNmm) * cMm) / I).toFixed(2),
    );

    const safetyFactor = Number(
      Math.min(50, mech.yieldStrengthMPa / Math.max(0.1, bendingStressMPa)).toFixed(2),
    );

    const deflectionRatio = deflectionMm / Math.max(0.5, deflectionLimitMm);
    const stressRatio = 1 / Math.max(0.1, safetyFactor);
    const utilizationRatio = Number(Math.max(deflectionRatio, stressRatio * 1.5).toFixed(2));

    let status: StructuralStatus = 'safe';
    if (safetyFactor < 1.35 || deflectionRatio > 1.15) {
      status = 'critical';
      criticalCount++;
    } else if (safetyFactor < 2.2 || deflectionRatio > 0.75) {
      status = 'warning';
      warningCount++;
    } else {
      safeCount++;
    }

    if (deflectionMm > maxDeflectionMm) {
      maxDeflectionMm = deflectionMm;
    }
    if (safetyFactor < minSafetyFactor) {
      minSafetyFactor = safetyFactor;
      worstElementName = el.name;
    }

    byElementId[el.id] = {
      elementId: el.id,
      name: el.name,
      spanMm: Math.round(spanMm),
      momentOfInertiaMm4: Math.round(I),
      deflectionMm,
      deflectionLimitMm,
      bendingStressMPa,
      safetyFactor,
      utilizationRatio,
      status,
      heatmapColor: STATUS_COLORS[status],
    };
  }

  const overallStatus: StructuralStatus =
    criticalCount > 0 ? 'critical' : warningCount > 0 ? 'warning' : 'safe';

  return {
    analyzedCount: visible.length,
    safeCount,
    warningCount,
    criticalCount,
    maxDeflectionMm: Number(maxDeflectionMm.toFixed(2)),
    minSafetyFactor: visible.length > 0 ? Number(minSafetyFactor.toFixed(2)) : 0,
    worstElementName,
    overallStatus,
    byElementId,
  };
}
