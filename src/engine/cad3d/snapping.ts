/**
 * ForgeOS — SketchUp-Style Magnetic Snapping & Axis Inference Engine (Pure CAD Kernel)
 * Snaps 3D cursor points magnetically to existing element corners/vertices within a threshold,
 * supports keyboard X (Red) / Z (Blue) axis locks, and falls back to millimeter grid snapping.
 */

import type { CadElement3D, ConstructionGuide3D } from './parametricBuilder';
import { getElement3DSnapTargets } from './pointToPointMove';

export type AxisLock = 'none' | 'x' | 'y' | 'z';
export type SnapKind = 'vertex' | 'midpoint' | 'face' | 'axis' | 'grid';

export interface SnapResult3D {
  pointMm: [number, number, number];
  snapKind: SnapKind;
  snappedElementId?: string;
}

/**
 * Extracts corners (vertex) and edge midpoints (midpoint) on the XZ plane for magnetic snapping.
 */
function getElementSnapTargetsXZ(
  el: CadElement3D,
): { pt: [number, number]; kind: 'vertex' | 'midpoint' }[] {
  const [cx, , cz] = el.positionMm;
  const hw = el.sizeMm[0] / 2;
  const hd = el.sizeMm[2] / 2;
  return [
    // 4 Corners (Vertices)
    { pt: [cx - hw, cz - hd], kind: 'vertex' },
    { pt: [cx + hw, cz - hd], kind: 'vertex' },
    { pt: [cx + hw, cz + hd], kind: 'vertex' },
    { pt: [cx - hw, cz + hd], kind: 'vertex' },
    // 4 Edge Midpoints + Center (Midpoints)
    { pt: [cx, cz - hd], kind: 'midpoint' },
    { pt: [cx, cz + hd], kind: 'midpoint' },
    { pt: [cx - hw, cz], kind: 'midpoint' },
    { pt: [cx + hw, cz], kind: 'midpoint' },
    { pt: [cx, cz], kind: 'midpoint' },
  ];
}

/**
 * Snaps a raw ground-plane point [xMm, yMm, zMm] using:
 * 1. Axis Lock (if user pressed ArrowRight for X or ArrowLeft for Z while drawing)
 * 2. Magnetic Vertex Snap to existing scene corners (within radiusMm)
 * 3. Millimeter Grid Snap
 */
export function snapPoint3D(
  rawPtMm: [number, number, number],
  elements: CadElement3D[],
  gridMm: number,
  axisLock: AxisLock = 'none',
  startPtMm: [number, number, number] | null = null,
  magneticRadiusMm = 140,
  guides: ConstructionGuide3D[] = [],
): SnapResult3D {
  let [x, y, z] = rawPtMm;

  // 1. Axis inference lock (SketchUp ArrowRight = X red, ArrowUp = Y green vertical, ArrowLeft = Z blue)
  if (startPtMm && axisLock === 'x') {
    const snappedX = gridMm > 0 ? Math.round(x / gridMm) * gridMm : Math.round(x);
    return {
      pointMm: [snappedX, startPtMm[1], startPtMm[2]],
      snapKind: 'axis',
    };
  }
  if (startPtMm && axisLock === 'y') {
    const snappedY = gridMm > 0 ? Math.round(y / gridMm) * gridMm : Math.round(y);
    return {
      pointMm: [startPtMm[0], Math.max(0, snappedY), startPtMm[2]],
      snapKind: 'axis',
    };
  }
  if (startPtMm && axisLock === 'z') {
    const snappedZ = gridMm > 0 ? Math.round(z / gridMm) * gridMm : Math.round(z);
    return {
      pointMm: [startPtMm[0], startPtMm[1], snappedZ],
      snapKind: 'axis',
    };
  }

  // 2. Magnetic vertex & edge-midpoint snap to visible scene elements
  let bestDist = magneticRadiusMm;
  let bestTarget: [number, number] | null = null;
  let bestKind: 'vertex' | 'midpoint' = 'vertex';
  let bestElId: string | undefined;

  for (const el of elements) {
    if (!el.visible) continue;
    for (const { pt: [tx, tz], kind } of getElementSnapTargetsXZ(el)) {
      const dist = Math.hypot(x - tx, z - tz);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = [tx, tz];
        bestKind = kind;
        bestElId = el.id;
      }
    }
  }

  // Also snap magnetically to Construction Guide endpoints & midpoints (SketchUp Tape Measure Guides!)
  for (const g of guides) {
    const pts: { pt: [number, number]; kind: 'vertex' | 'midpoint' }[] = [
      { pt: [g.startMm[0], g.startMm[2]], kind: 'vertex' },
      { pt: [g.endMm[0], g.endMm[2]], kind: 'vertex' },
      { pt: [(g.startMm[0] + g.endMm[0]) / 2, (g.startMm[2] + g.endMm[2]) / 2], kind: 'midpoint' },
    ];
    for (const { pt: [tx, tz], kind } of pts) {
      const dist = Math.hypot(x - tx, z - tz);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = [tx, tz];
        bestKind = kind;
        bestElId = g.id;
      }
    }
  }

  if (bestTarget) {
    return {
      pointMm: [Math.round(bestTarget[0]), y, Math.round(bestTarget[1])],
      snapKind: bestKind,
      snappedElementId: bestElId,
    };
  }

  // 3. Millimeter grid snap fallback
  x = gridMm > 0 ? Math.round(x / gridMm) * gridMm : Math.round(x);
  z = gridMm > 0 ? Math.round(z / gridMm) * gridMm : Math.round(z);
  return {
    pointMm: [x, y, z],
    snapKind: 'grid',
  };
}

/**
 * True 3D Space Inference Snap (used when hovering any 3D face/corner in Space).
 * Locks onto 3D vertices (8 corners), 3D edge midpoints (12 edges), and guides within `magneticRadiusMm`,
 * otherwise keeps the exact 3D surface hit point snapped cleanly on `gridMm` or `On Face`.
 */
export function snapPointFull3D(
  rawPtMm: [number, number, number],
  elements: CadElement3D[],
  gridMm: number,
  axisLock: AxisLock = 'none',
  startPtMm: [number, number, number] | null = null,
  magneticRadiusMm = 160,
  guides: ConstructionGuide3D[] = [],
  onSurface = false,
): SnapResult3D {
  if (startPtMm && axisLock !== 'none') {
    return snapPoint3D(rawPtMm, elements, gridMm, axisLock, startPtMm, magneticRadiusMm, guides);
  }

  let bestDist = magneticRadiusMm;
  let bestPt: [number, number, number] | null = null;
  let bestKind: 'vertex' | 'midpoint' = 'vertex';
  let bestElId: string | undefined;

  for (const el of elements) {
    if (!el.visible) continue;
    for (const t of getElement3DSnapTargets(el)) {
      const dist = Math.hypot(
        rawPtMm[0] - t.pointMm[0],
        rawPtMm[1] - t.pointMm[1],
        rawPtMm[2] - t.pointMm[2],
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestPt = t.pointMm;
        bestKind = t.kind;
        bestElId = t.elementId;
      }
    }
  }

  for (const g of guides) {
    const pts: { pt: [number, number, number]; kind: 'vertex' | 'midpoint' }[] = [
      { pt: g.startMm, kind: 'vertex' },
      { pt: g.endMm, kind: 'vertex' },
      {
        pt: [
          Math.round((g.startMm[0] + g.endMm[0]) / 2),
          Math.round((g.startMm[1] + g.endMm[1]) / 2),
          Math.round((g.startMm[2] + g.endMm[2]) / 2),
        ],
        kind: 'midpoint',
      },
    ];
    for (const { pt, kind } of pts) {
      const dist = Math.hypot(rawPtMm[0] - pt[0], rawPtMm[1] - pt[1], rawPtMm[2] - pt[2]);
      if (dist < bestDist) {
        bestDist = dist;
        bestPt = pt;
        bestKind = kind;
        bestElId = g.id;
      }
    }
  }

  if (bestPt) {
    return {
      pointMm: bestPt,
      snapKind: bestKind,
      snappedElementId: bestElId,
    };
  }

  if (onSurface) {
    return {
      pointMm: [Math.round(rawPtMm[0]), Math.round(rawPtMm[1]), Math.round(rawPtMm[2])],
      snapKind: 'face',
    };
  }

  return {
    pointMm: [
      gridMm > 0 ? Math.round(rawPtMm[0] / gridMm) * gridMm : Math.round(rawPtMm[0]),
      Math.round(rawPtMm[1]),
      gridMm > 0 ? Math.round(rawPtMm[2] / gridMm) * gridMm : Math.round(rawPtMm[2]),
    ],
    snapKind: 'grid',
  };
}
