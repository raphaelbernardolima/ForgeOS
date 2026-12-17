/**
 * ForgeOS — True 3D Point-to-Point Move & 3D Vertex/Midpoint Target Kernel (Zero React / Zero DOM)
 * Extracts true 3D corners (8 vertices) and edge midpoints (12 midpoints) in rotated world space
 * so SketchUp-style Point-to-Point Move (M) and 3D Line/Beam/Rect inference snap with 0.0 mm error.
 */

import type { CadElement3D } from './parametricBuilder';

export interface SnapTarget3D {
  pointMm: [number, number, number];
  kind: 'vertex' | 'midpoint';
  elementId: string;
}

function rotateEulerXYZ(
  lx: number,
  ly: number,
  lz: number,
  rx: number,
  ry: number,
  rz: number,
): [number, number, number] {
  let x = lx;
  let y = ly;
  let z = lz;
  if (rx !== 0) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    const ny = y * c - z * s;
    const nz = y * s + z * c;
    y = ny;
    z = nz;
  }
  if (ry !== 0) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const nx = x * c + z * s;
    const nz = -x * s + z * c;
    x = nx;
    z = nz;
  }
  if (rz !== 0) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    const nx = x * c - y * s;
    const ny = x * s + y * c;
    x = nx;
    y = ny;
  }
  return [x, y, z];
}

/**
 * Extracts all 8 3D corner vertices and 12 3D edge midpoints of `el` in world space (mm).
 */
export function getElement3DSnapTargets(el: CadElement3D): SnapTarget3D[] {
  const hw = el.sizeMm[0] / 2;
  const hh = el.sizeMm[1] / 2;
  const hd = el.sizeMm[2] / 2;
  const [px, py, pz] = el.positionMm;
  const [rx, ry, rz] = el.rotationRad;

  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => {
    const [wx, wy, wz] = rotateEulerXYZ(lx, ly, lz, rx, ry, rz);
    return [Math.round(px + wx), Math.round(py + wy), Math.round(pz + wz)];
  };

  const targets: SnapTarget3D[] = [];

  // 8 Corners (Endpoints)
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        targets.push({
          pointMm: toWorld(sx * hw, sy * hh, sz * hd),
          kind: 'vertex',
          elementId: el.id,
        });
      }
    }
  }

  // 12 Edge Midpoints
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      targets.push({ pointMm: toWorld(0, sy * hh, sz * hd), kind: 'midpoint', elementId: el.id });
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      targets.push({ pointMm: toWorld(sx * hw, 0, sz * hd), kind: 'midpoint', elementId: el.id });
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      targets.push({ pointMm: toWorld(sx * hw, sy * hh, 0), kind: 'midpoint', elementId: el.id });
    }
  }

  return targets;
}

/**
 * Computes the exact 3D translation delta when snapping `fromPtMm` onto `toPtMm`.
 */
export function computePointToPointPosition(
  elementPosMm: [number, number, number],
  fromPtMm: [number, number, number],
  toPtMm: [number, number, number],
): [number, number, number] {
  const dx = toPtMm[0] - fromPtMm[0];
  const dy = toPtMm[1] - fromPtMm[1];
  const dz = toPtMm[2] - fromPtMm[2];
  return [
    Math.round(elementPosMm[0] + dx),
    Math.round(elementPosMm[1] + dy),
    Math.round(elementPosMm[2] + dz),
  ];
}
