/**
 * ForgeOS — 2D Commercial Sheet Nesting Optimizer (Pure Engineering Engine)
 * Uses Shelf First-Fit Decreasing (SFFD) with automatic 90° part rotation
 * to pack flat panels (Oak boards, MDF, Glass panes, Slabs, Metal plates)
 * onto standard commercial sheets (2750×1850mm MDF, 2400×1800mm Glass, 3000×1200mm Steel).
 */

import type { BaseMaterial } from '@/core/types';
import { CAD_MATERIALS } from '../cad3d/materials';
import type { CadElement3D } from '../cad3d/parametricBuilder';

export interface SheetPlacement2D {
  elementId: string;
  name: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotated: boolean;
}

export interface SheetPlan2D {
  sheetIndex: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  placements: SheetPlacement2D[];
  usedAreaM2: number;
  totalAreaM2: number;
  efficiencyPct: number;
}

export interface SheetMaterialGroup {
  material: BaseMaterial;
  materialLabel: string;
  sheetWidthMm: number;
  sheetHeightMm: number;
  totalParts: number;
  sheetsRequired: number;
  sheets: SheetPlan2D[];
  efficiencyPct: number;
}

export interface SheetNestingReport {
  kerfMm: number;
  totalSheetsRequired: number;
  totalParts: number;
  globalEfficiencyPct: number;
  groups: SheetMaterialGroup[];
}

function getStandardSheetSizeMm(material: BaseMaterial): [number, number] {
  if (material === 'clear-glass' || material === 'smoked-glass') {
    return [2400, 1800];
  }
  if (material === 'oak-wood' || material === 'mdf-graphite') {
    return [2750, 1850];
  }
  return [3000, 1200];
}

/**
 * Optimizes 2D panel cutting for all flat/panel/solid elements (non-hollow bars).
 */
export function optimizeSheetNesting2D(
  elements: CadElement3D[],
  kerfMm = 4,
): SheetNestingReport {
  const flatElements = elements.filter(
    (el) => el.visible && (!el.hollowProfile || el.profileType === 'solid-box'),
  );

  const byMaterial = new Map<
    BaseMaterial,
    { id: string; name: string; w: number; h: number }[]
  >();

  for (const el of flatElements) {
    // Two largest dimensions define the 2D panel face (smallest is panel thickness)
    const dims = [...el.sizeMm].map((v) => Math.round(v)).sort((a, b) => b - a);
    const [panelW, panelH] = dims;
    if (panelW < 30 || panelH < 30) continue;

    const list = byMaterial.get(el.material) ?? [];
    list.push({ id: el.id, name: el.name, w: panelW, h: panelH });
    byMaterial.set(el.material, list);
  }

  const groups: SheetMaterialGroup[] = [];

  for (const [material, rawParts] of byMaterial.entries()) {
    const [sheetW, sheetH] = getStandardSheetSizeMm(material);
    // Sort by area descending (First-Fit Decreasing)
    const parts = [...rawParts].sort((a, b) => b.w * b.h - a.w * a.h);

    interface Shelf {
      y: number;
      height: number;
      cursorX: number;
    }
    interface SheetBin {
      shelves: Shelf[];
      placements: SheetPlacement2D[];
    }

    const bins: SheetBin[] = [];

    for (const part of parts) {
      // Clamp oversized slabs to commercial sheet bounds for nesting visualization
      const pw = Math.min(part.w, sheetW);
      const ph = Math.min(part.h, sheetH);

      let placed = false;

      for (const bin of bins) {
        for (const shelf of bin.shelves) {
          // Try normal orientation
          if (ph <= shelf.height && shelf.cursorX + pw <= sheetW) {
            bin.placements.push({
              elementId: part.id,
              name: part.name,
              xMm: shelf.cursorX,
              yMm: shelf.y,
              widthMm: pw,
              heightMm: ph,
              rotated: false,
            });
            shelf.cursorX += pw + kerfMm;
            placed = true;
            break;
          }
          // Try rotated 90°
          if (pw <= shelf.height && shelf.cursorX + ph <= sheetW) {
            bin.placements.push({
              elementId: part.id,
              name: part.name,
              xMm: shelf.cursorX,
              yMm: shelf.y,
              widthMm: ph,
              heightMm: pw,
              rotated: true,
            });
            shelf.cursorX += ph + kerfMm;
            placed = true;
            break;
          }
        }
        if (placed) break;

        // Open a new shelf on existing sheet
        const usedY =
          bin.shelves.length > 0
            ? bin.shelves[bin.shelves.length - 1].y +
              bin.shelves[bin.shelves.length - 1].height +
              kerfMm
            : 0;

        if (usedY + ph <= sheetH && pw <= sheetW) {
          const newShelf: Shelf = { y: usedY, height: ph, cursorX: pw + kerfMm };
          bin.shelves.push(newShelf);
          bin.placements.push({
            elementId: part.id,
            name: part.name,
            xMm: 0,
            yMm: usedY,
            widthMm: pw,
            heightMm: ph,
            rotated: false,
          });
          placed = true;
          break;
        }
      }

      if (!placed) {
        const newBin: SheetBin = {
          shelves: [{ y: 0, height: ph, cursorX: pw + kerfMm }],
          placements: [
            {
              elementId: part.id,
              name: part.name,
              xMm: 0,
              yMm: 0,
              widthMm: pw,
              heightMm: ph,
              rotated: false,
            },
          ],
        };
        bins.push(newBin);
      }
    }

    const totalSheetAreaM2 = (sheetW * sheetH) / 1e6;
    const sheets: SheetPlan2D[] = bins.map((bin, idx) => {
      const usedAreaM2 =
        bin.placements.reduce((acc, p) => acc + p.widthMm * p.heightMm, 0) / 1e6;
      const efficiencyPct = Number(
        Math.min(100, (usedAreaM2 / totalSheetAreaM2) * 100).toFixed(1),
      );
      return {
        sheetIndex: idx + 1,
        sheetWidthMm: sheetW,
        sheetHeightMm: sheetH,
        placements: bin.placements,
        usedAreaM2: Number(usedAreaM2.toFixed(2)),
        totalAreaM2: Number(totalSheetAreaM2.toFixed(2)),
        efficiencyPct,
      };
    });

    const sumUsed = sheets.reduce((acc, s) => acc + s.usedAreaM2, 0);
    const sumTotal = sheets.reduce((acc, s) => acc + s.totalAreaM2, 0);
    const efficiencyPct = sumTotal > 0 ? Number(((sumUsed / sumTotal) * 100).toFixed(1)) : 0;

    groups.push({
      material,
      materialLabel: CAD_MATERIALS[material].label,
      sheetWidthMm: sheetW,
      sheetHeightMm: sheetH,
      totalParts: rawParts.length,
      sheetsRequired: sheets.length,
      sheets,
      efficiencyPct,
    });
  }

  const totalSheetsRequired = groups.reduce((acc, g) => acc + g.sheetsRequired, 0);
  const totalParts = groups.reduce((acc, g) => acc + g.totalParts, 0);
  const totalUsed = groups.reduce(
    (acc, g) => acc + g.sheets.reduce((sAcc, s) => sAcc + s.usedAreaM2, 0),
    0,
  );
  const totalArea = groups.reduce(
    (acc, g) => acc + g.sheets.reduce((sAcc, s) => sAcc + s.totalAreaM2, 0),
    0,
  );
  const globalEfficiencyPct =
    totalArea > 0 ? Number(((totalUsed / totalArea) * 100).toFixed(1)) : 0;

  return {
    kerfMm,
    totalSheetsRequired,
    totalParts,
    globalEfficiencyPct,
    groups,
  };
}
