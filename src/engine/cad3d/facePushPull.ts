/**
 * ForgeOS — Pure SketchUp-Style Face Push/Pull Math Kernel (Zero React / Zero DOM)
 * Moves ONLY the dragged face along its local axis while keeping the opposite face
 * 100% anchored in world space (even when the element is rotated!).
 */

import type { CadElement3D } from './parametricBuilder';

export interface FacePushPullResult {
  sizeMm: [number, number, number];
  positionMm: [number, number, number];
  appliedDeltaMm: number;
}

function rotateLocalVectorXYZ(
  lx: number,
  ly: number,
  lz: number,
  rx: number,
  ry: number,
  rz: number,
): [number, number, number] {
  const y1 = ly * Math.cos(rx) - lz * Math.sin(rx);
  const z1 = ly * Math.sin(rx) + lz * Math.cos(rx);
  const x1 = lx;

  const x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
  const z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
  const y2 = y1;

  const x3 = x2 * Math.cos(rz) - y2 * Math.sin(rz);
  const y3 = x2 * Math.sin(rz) + y2 * Math.cos(rz);
  return [x3, y3, z2];
}

/**
 * Computes the new sizeMm and center positionMm when pulling/pushing a single face
 * (`faceAxis`: 0=X, 1=Y, 2=Z; `faceSign`: +1 or -1) by `deltaMm` (+ expands outward, - pushes inward).
 */
export function computeFacePushPullPatch(
  element: CadElement3D,
  faceAxis: 0 | 1 | 2,
  faceSign: 1 | -1,
  deltaMm: number,
  minSizeMm = 20,
): FacePushPullResult {
  const currentDim = element.sizeMm[faceAxis];
  const nextDim = Math.max(minSizeMm, Math.round(currentDim + deltaMm));
  const appliedDeltaMm = nextDim - currentDim;

  const nextSize: [number, number, number] = [...element.sizeMm];
  nextSize[faceAxis] = nextDim;

  // Shift center by half the applied delta along the face's outward local normal,
  // rotated into world space so the opposite face stays completely fixed!
  const localShift: [number, number, number] = [0, 0, 0];
  localShift[faceAxis] = (appliedDeltaMm / 2) * faceSign;

  const [rx, ry, rz] = element.rotationRad;
  const [wx, wy, wz] = rotateLocalVectorXYZ(
    localShift[0],
    localShift[1],
    localShift[2],
    rx,
    ry,
    rz,
  );

  const nextPos: [number, number, number] = [
    Math.round(element.positionMm[0] + wx),
    Math.round(element.positionMm[1] + wy),
    Math.round(element.positionMm[2] + wz),
  ];

  return {
    sizeMm: nextSize,
    positionMm: nextPos,
    appliedDeltaMm,
  };
}
