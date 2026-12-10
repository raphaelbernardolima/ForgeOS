/**
 * ForgeOS — 1D Commercial Stock Bar Cut Optimizer (Pure Engineering Engine)
 * Uses First-Fit Decreasing (FFD) bin-packing grouped by (material, profileType, section, wall)
 * to minimize steel/aluminum scrap on standard 6000 mm (6m) commercial bars.
 */

import type { BaseMaterial } from '@/core/types';
import { CAD_MATERIALS } from '../cad3d/materials';
import { METAL_PROFILES, type MetalProfileType } from '../cad3d/profiles';
import type { CadElement3D } from '../cad3d/parametricBuilder';

export interface CutPiece {
  elementId: string;
  name: string;
  lengthMm: number;
}

export interface StockBarPlan {
  barIndex: number;
  stockLengthMm: number;
  cuts: CutPiece[];
  usedMm: number;
  kerfTotalMm: number;
  wasteMm: number;
  efficiencyPct: number;
}

export interface ProfileCutGroup {
  groupKey: string;
  label: string;
  material: BaseMaterial;
  materialLabel: string;
  profileType: MetalProfileType;
  sectionLabel: string;
  wallThicknessMm: number;
  totalPieces: number;
  barsRequired: number;
  bars: StockBarPlan[];
  totalUsedMm: number;
  totalStockMm: number;
  totalWasteMm: number;
  efficiencyPct: number;
}

export interface CutOptimizationReport {
  stockLengthMm: number;
  kerfMm: number;
  totalBarsRequired: number;
  totalPieces: number;
  totalUsedMm: number;
  totalStockMm: number;
  totalWasteMm: number;
  globalEfficiencyPct: number;
  groups: ProfileCutGroup[];
}

export interface CutOptimizerOptions {
  stockLengthMm?: number;
  kerfMm?: number;
}

/**
 * Computes an optimal 1D cutting plan for all visible linear structural elements.
 */
export function optimizeCutPlan(
  elements: CadElement3D[],
  options: CutOptimizerOptions = {},
): CutOptimizationReport {
  const stockLengthMm = Math.max(1000, options.stockLengthMm ?? 6000);
  const kerfMm = Math.max(0, options.kerfMm ?? 3);

  const linearElements = elements.filter(
    (el) => el.visible && el.hollowProfile && el.profileType !== 'solid-box',
  );

  // Group pieces by identical commercial bar specification
  const grouped = new Map<
    string,
    {
      material: BaseMaterial;
      profileType: MetalProfileType;
      secA: number;
      secB: number;
      wallThicknessMm: number;
      pieces: CutPiece[];
    }
  >();

  for (const el of linearElements) {
    const dims = [...el.sizeMm].map((v) => Math.round(v)).sort((a, b) => a - b);
    const [secA, secB, lengthMm] = dims;
    const profileType: MetalProfileType = el.profileType ?? 'metalon-square';
    const wall = Number(el.wallThicknessMm.toFixed(1));
    const key = `${el.material}|${profileType}|${secA}x${secB}|${wall}`;

    const existing = grouped.get(key);
    const piece: CutPiece = {
      elementId: el.id,
      name: el.name,
      lengthMm: Math.min(lengthMm, stockLengthMm),
    };

    if (existing) {
      existing.pieces.push(piece);
    } else {
      grouped.set(key, {
        material: el.material,
        profileType,
        secA,
        secB,
        wallThicknessMm: wall,
        pieces: [piece],
      });
    }
  }

  const groups: ProfileCutGroup[] = [];

  for (const [groupKey, entry] of grouped.entries()) {
    // First-Fit Decreasing (FFD): sort longest cuts first
    const sortedPieces = [...entry.pieces].sort((a, b) => b.lengthMm - a.lengthMm);
    const bins: { cuts: CutPiece[]; consumedMm: number }[] = [];

    for (const piece of sortedPieces) {
      let placed = false;
      for (const bin of bins) {
        const extraKerf = bin.cuts.length > 0 ? kerfMm : 0;
        if (bin.consumedMm + extraKerf + piece.lengthMm <= stockLengthMm) {
          bin.cuts.push(piece);
          bin.consumedMm += extraKerf + piece.lengthMm;
          placed = true;
          break;
        }
      }
      if (!placed) {
        bins.push({ cuts: [piece], consumedMm: piece.lengthMm });
      }
    }

    const bars: StockBarPlan[] = bins.map((bin, idx) => {
      const usedMm = bin.cuts.reduce((acc, c) => acc + c.lengthMm, 0);
      const kerfTotalMm = Math.max(0, bin.cuts.length - 1) * kerfMm;
      const wasteMm = Math.max(0, stockLengthMm - usedMm - kerfTotalMm);
      const efficiencyPct = Number(((usedMm / stockLengthMm) * 100).toFixed(1));
      return {
        barIndex: idx + 1,
        stockLengthMm,
        cuts: bin.cuts,
        usedMm,
        kerfTotalMm,
        wasteMm,
        efficiencyPct,
      };
    });

    const totalUsedMm = bars.reduce((acc, b) => acc + b.usedMm, 0);
    const totalStockMm = bars.length * stockLengthMm;
    const totalWasteMm = Math.max(0, totalStockMm - totalUsedMm);
    const efficiencyPct =
      totalStockMm > 0 ? Number(((totalUsedMm / totalStockMm) * 100).toFixed(1)) : 0;

    const materialLabel = CAD_MATERIALS[entry.material].label;
    const profileLabel = METAL_PROFILES[entry.profileType].shortLabel;
    const sectionLabel = `${entry.secB}×${entry.secA} mm (e=${entry.wallThicknessMm.toFixed(1)}mm)`;

    groups.push({
      groupKey,
      label: `${profileLabel} ${sectionLabel} · ${materialLabel}`,
      material: entry.material,
      materialLabel,
      profileType: entry.profileType,
      sectionLabel,
      wallThicknessMm: entry.wallThicknessMm,
      totalPieces: entry.pieces.length,
      barsRequired: bars.length,
      bars,
      totalUsedMm,
      totalStockMm,
      totalWasteMm,
      efficiencyPct,
    });
  }

  // Sort groups by most bars required first
  groups.sort((a, b) => b.barsRequired - a.barsRequired);

  const totalBarsRequired = groups.reduce((acc, g) => acc + g.barsRequired, 0);
  const totalPieces = groups.reduce((acc, g) => acc + g.totalPieces, 0);
  const totalUsedMm = groups.reduce((acc, g) => acc + g.totalUsedMm, 0);
  const totalStockMm = groups.reduce((acc, g) => acc + g.totalStockMm, 0);
  const totalWasteMm = Math.max(0, totalStockMm - totalUsedMm);
  const globalEfficiencyPct =
    totalStockMm > 0 ? Number(((totalUsedMm / totalStockMm) * 100).toFixed(1)) : 0;

  return {
    stockLengthMm,
    kerfMm,
    totalBarsRequired,
    totalPieces,
    totalUsedMm,
    totalStockMm,
    totalWasteMm,
    globalEfficiencyPct,
    groups,
  };
}
