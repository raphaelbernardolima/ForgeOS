/**
 * ForgeOS — Pure SketchUp-Style Face-to-Face & Floor Magnetic Alignment Kernel
 * When moving an element with the 3D Gizmo (M), snaps its outer faces flush (0 mm gap)
 * against nearby neighbors along X, Y, and Z — or cleanly onto the active workplane level.
 */

import { getRotatedFootprintMm } from './facePlacement';
import type { CadElement3D } from './parametricBuilder';

export interface MagneticSnapResult {
  positionMm: [number, number, number];
  snappedAxes: { x: boolean; y: boolean; z: boolean };
}

/**
 * Computes magnetically snapped center `positionMm` so `movingEl` sits flush
 * face-to-face against nearby visible elements (within `thresholdMm`) and/or `workplaneYmm`.
 */
export function snapElementPositionToNeighbors(
  movingEl: CadElement3D,
  targetPosMm: [number, number, number],
  allElements: CadElement3D[],
  thresholdMm = 120,
  workplaneYmm = 0,
): MagneticSnapResult {
  const [mw, mh, md] = getRotatedFootprintMm(movingEl.sizeMm, movingEl.rotationRad[1]);
  const mHalf: [number, number, number] = [mw / 2, mh / 2, md / 2];

  let bestX = targetPosMm[0];
  let bestY = targetPosMm[1];
  let bestZ = targetPosMm[2];
  let bestDx = thresholdMm + 1;
  let bestDy = thresholdMm + 1;
  let bestDz = thresholdMm + 1;

  // 1. Snap bottom face cleanly onto the active workplane elevation (e.g. Térreo 0mm or 2º Piso 2800mm)
  const targetBottomY = targetPosMm[1] - mHalf[1];
  const distToFloor = Math.abs(targetBottomY - workplaneYmm);
  if (distToFloor <= thresholdMm) {
    bestDy = distToFloor;
    bestY = Math.round(workplaneYmm + mHalf[1]);
  }

  // 2. Check face-to-face and coplanar edge alignment against visible neighbors
  for (const other of allElements) {
    if (other.id === movingEl.id || !other.visible) continue;
    const [ow, oh, od] = getRotatedFootprintMm(other.sizeMm, other.rotationRad[1]);
    const oHalf: [number, number, number] = [ow / 2, oh / 2, od / 2];
    const [ox, oy, oz] = other.positionMm;

    // Only snap along an axis if the two elements are reasonably near each other on the perpendicular axes
    const nearY = Math.abs(targetPosMm[1] - oy) <= mHalf[1] + oHalf[1] + 500;
    const nearZ = Math.abs(targetPosMm[2] - oz) <= mHalf[2] + oHalf[2] + 500;
    const nearX = Math.abs(targetPosMm[0] - ox) <= mHalf[0] + oHalf[0] + 500;

    if (nearY && nearZ) {
      // Flush face-to-face X: moving -X touches other +X, OR moving +X touches other -X, OR coplanar alignment
      const candidatesX = [
        ox + oHalf[0] + mHalf[0],
        ox - oHalf[0] - mHalf[0],
        ox - oHalf[0] + mHalf[0],
        ox + oHalf[0] - mHalf[0],
      ];
      for (const cx of candidatesX) {
        const d = Math.abs(targetPosMm[0] - cx);
        if (d < bestDx) {
          bestDx = d;
          bestX = Math.round(cx);
        }
      }
    }

    if (nearX && nearY) {
      const candidatesZ = [
        oz + oHalf[2] + mHalf[2],
        oz - oHalf[2] - mHalf[2],
        oz - oHalf[2] + mHalf[2],
        oz + oHalf[2] - mHalf[2],
      ];
      for (const cz of candidatesZ) {
        const d = Math.abs(targetPosMm[2] - cz);
        if (d < bestDz) {
          bestDz = d;
          bestZ = Math.round(cz);
        }
      }
    }

    if (nearX && nearZ) {
      // Stack flush on top of neighbor (+Y) or under neighbor (-Y)
      const candidatesY = [
        oy + oHalf[1] + mHalf[1],
        oy - oHalf[1] - mHalf[1],
      ];
      for (const cy of candidatesY) {
        if (cy < mHalf[1]) continue;
        const d = Math.abs(targetPosMm[1] - cy);
        if (d < bestDy) {
          bestDy = d;
          bestY = Math.round(cy);
        }
      }
    }
  }

  return {
    positionMm: [bestX, bestY, bestZ],
    snappedAxes: {
      x: bestDx <= thresholdMm,
      y: bestDy <= thresholdMm,
      z: bestDz <= thresholdMm,
    },
  };
}
