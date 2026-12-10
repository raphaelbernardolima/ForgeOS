/**
 * ForgeOS — 3D Clash Detection Engine (Navisworks / Revit BIM Coordination — Pure Engine)
 * Scans all visible 3D elements for volumetric AABB overlaps exceeding a tolerance threshold
 * (ignoring normal face-to-face contacts <= toleranceMm and terrain bases), reporting
 * hard vs soft clashes with interference volume (cm³) and 3D focus coordinates.
 */

import type { CadElement3D } from '../cad3d/parametricBuilder';

export type ClashSeverity = 'hard' | 'soft';

export interface ClashItem {
  id: string;
  elementAId: string;
  elementAName: string;
  elementBId: string;
  elementBName: string;
  overlapVolumeCm3: number;
  overlapCenterMm: [number, number, number];
  severity: ClashSeverity;
}

export interface ClashReport {
  totalClashes: number;
  hardCount: number;
  softCount: number;
  clashes: ClashItem[];
}

export function detectClashes3D(
  elements: CadElement3D[],
  toleranceMm = 12,
): ClashReport {
  const candidates = elements.filter(
    (e) => e.visible && e.shapeType !== 'terrain' && !e.isLightSource,
  );
  const clashes: ClashItem[] = [];
  let hardCount = 0;
  let softCount = 0;

  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i];
    const [ax, ay, az] = a.positionMm;
    const [aw, ah, ad] = a.sizeMm;
    const aMinX = ax - aw / 2;
    const aMaxX = ax + aw / 2;
    const aMinY = ay - ah / 2;
    const aMaxY = ay + ah / 2;
    const aMinZ = az - ad / 2;
    const aMaxZ = az + ad / 2;

    for (let j = i + 1; j < candidates.length; j++) {
      const b = candidates[j];
      const [bx, by, bz] = b.positionMm;
      const [bw, bh, bd] = b.sizeMm;

      const ox = Math.min(aMaxX, bx + bw / 2) - Math.max(aMinX, bx - bw / 2);
      if (ox <= toleranceMm) continue;
      const oy = Math.min(aMaxY, by + bh / 2) - Math.max(aMinY, by - bh / 2);
      if (oy <= toleranceMm) continue;
      const oz = Math.min(aMaxZ, bz + bd / 2) - Math.max(aMinZ, bz - bd / 2);
      if (oz <= toleranceMm) continue;

      const overlapVolumeCm3 = Number(((ox * oy * oz) / 1000).toFixed(1));
      const minPenetration = Math.min(ox, oy, oz);
      const severity: ClashSeverity = minPenetration >= 35 || overlapVolumeCm3 >= 500 ? 'hard' : 'soft';
      if (severity === 'hard') hardCount++;
      else softCount++;

      const cx = Math.round((Math.max(aMinX, bx - bw / 2) + Math.min(aMaxX, bx + bw / 2)) / 2);
      const cy = Math.round((Math.max(aMinY, by - bh / 2) + Math.min(aMaxY, by + bh / 2)) / 2);
      const cz = Math.round((Math.max(aMinZ, bz - bd / 2) + Math.min(aMaxZ, bz + bd / 2)) / 2);

      clashes.push({
        id: `clash-${a.id}-${b.id}`,
        elementAId: a.id,
        elementAName: a.name,
        elementBId: b.id,
        elementBName: b.name,
        overlapVolumeCm3,
        overlapCenterMm: [cx, cy, cz],
        severity,
      });
    }
  }

  clashes.sort((x, y) => y.overlapVolumeCm3 - x.overlapVolumeCm3);

  return {
    totalClashes: clashes.length,
    hardCount,
    softCount,
    clashes,
  };
}
