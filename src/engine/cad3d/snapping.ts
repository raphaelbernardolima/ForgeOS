/**
 * ForgeOS — SketchUp-Style Magnetic Snapping & Axis Inference Engine (Pure CAD Kernel)
 * Snaps 3D cursor points magnetically to existing element corners/vertices within a threshold,
 * supports keyboard X (Red) / Z (Blue) axis locks, and falls back to millimeter grid snapping.
 */

import type { CadElement3D } from './parametricBuilder';

export type AxisLock = 'none' | 'x' | 'z';
export type SnapKind = 'vertex' | 'axis' | 'grid';

export interface SnapResult3D {
  pointMm: [number, number, number];
  snapKind: SnapKind;
  snappedElementId?: string;
}

/**
 * Extracts the 4 base corners (XZ plane at ground/bottom) and center of an element for magnetic snapping.
 */
function getElementSnapTargetsXZ(el: CadElement3D): [number, number][] {
  const [cx, , cz] = el.positionMm;
  const hw = el.sizeMm[0] / 2;
  const hd = el.sizeMm[2] / 2;
  return [
    [cx - hw, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz + hd],
    [cx - hw, cz + hd],
    [cx, cz],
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
): SnapResult3D {
  let [x, y, z] = rawPtMm;

  // 1. Axis inference lock (SketchUp ArrowRight = X red, ArrowLeft = Z blue)
  if (startPtMm && axisLock === 'x') {
    const snappedX = gridMm > 0 ? Math.round(x / gridMm) * gridMm : Math.round(x);
    return {
      pointMm: [snappedX, y, startPtMm[2]],
      snapKind: 'axis',
    };
  }
  if (startPtMm && axisLock === 'z') {
    const snappedZ = gridMm > 0 ? Math.round(z / gridMm) * gridMm : Math.round(z);
    return {
      pointMm: [startPtMm[0], y, snappedZ],
      snapKind: 'axis',
    };
  }

  // 2. Magnetic vertex/corner snap to visible scene elements
  let bestDist = magneticRadiusMm;
  let bestTarget: [number, number] | null = null;
  let bestElId: string | undefined;

  for (const el of elements) {
    if (!el.visible) continue;
    for (const [tx, tz] of getElementSnapTargetsXZ(el)) {
      const dist = Math.hypot(x - tx, z - tz);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = [tx, tz];
        bestElId = el.id;
      }
    }
  }

  if (bestTarget) {
    return {
      pointMm: [Math.round(bestTarget[0]), y, Math.round(bestTarget[1])],
      snapKind: 'vertex',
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
