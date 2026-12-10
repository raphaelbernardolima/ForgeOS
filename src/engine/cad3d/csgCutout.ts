/**
 * ForgeOS — Pure Architectural CSG Wall Opening Cutout Engine
 * Given a wall element and an intersecting opening (door, window, or cutter box),
 * splits the wall cleanly into up to 4 millimeter-accurate solid sub-walls
 * (Left Pier, Right Pier, Sill / Peitoril, Header / Verga), creating a true
 * pass-through 3D architectural opening.
 */

import type { CadElement3D } from './parametricBuilder';

function boxesOverlap1D(aMin: number, aMax: number, bMin: number, bMax: number): boolean {
  return aMin < bMax && aMax > bMin;
}

/**
 * Checks if two axis-aligned elements overlap in 3D space (with optional tolerance in mm).
 */
export function elementsIntersect3D(
  wall: CadElement3D,
  cutter: CadElement3D,
  toleranceMm = 120,
): boolean {
  const [wx, wy, wz] = wall.positionMm;
  const [ww, wh, wd] = wall.sizeMm;
  const [cx, cy, cz] = cutter.positionMm;
  const [cw, ch, cd] = cutter.sizeMm;

  const overlapX = boxesOverlap1D(
    wx - ww / 2,
    wx + ww / 2,
    cx - cw / 2 - toleranceMm,
    cx + cw / 2 + toleranceMm,
  );
  const overlapY = boxesOverlap1D(wy - wh / 2, wy + wh / 2, cy - ch / 2, cy + ch / 2);
  const overlapZ = boxesOverlap1D(
    wz - wd / 2,
    wz + wd / 2,
    cz - cd / 2 - toleranceMm,
    cz + cd / 2 + toleranceMm,
  );

  return overlapX && overlapY && overlapZ;
}

/**
 * Splits a wall element along its primary horizontal axis (X or Z) around an opening box.
 * Returns null if the cutter does not meaningfully intersect the wall.
 */
export function cutOpeningInWall(
  wall: CadElement3D,
  opening: CadElement3D,
): CadElement3D[] | null {
  if (!elementsIntersect3D(wall, opening, 150)) {
    return null;
  }

  const [wx, wy, wz] = wall.positionMm;
  const [ww, wh, wd] = wall.sizeMm;
  const [ox, oy, oz] = opening.positionMm;
  const [ow, oh, od] = opening.sizeMm;

  const wallAlongX = ww >= wd;
  const minPieceMm = 40;
  const results: CadElement3D[] = [];
  const stamp = Date.now();

  const wallY0 = wy - wh / 2;
  const wallY1 = wy + wh / 2;
  const cutY0 = Math.max(wallY0, oy - oh / 2);
  const cutY1 = Math.min(wallY1, oy + oh / 2);

  if (cutY1 - cutY0 < minPieceMm) return null;

  const makePiece = (
    suffix: string,
    label: string,
    pos: [number, number, number],
    size: [number, number, number],
  ): CadElement3D => ({
    ...wall,
    id: `${wall.id}-${suffix}-${stamp}`,
    name: `${wall.name} (${label})`,
    positionMm: [Math.round(pos[0]), Math.round(pos[1]), Math.round(pos[2])],
    sizeMm: [Math.round(size[0]), Math.round(size[1]), Math.round(size[2])],
    isParametric: false,
    locked: false,
  });

  if (wallAlongX) {
    const wallX0 = wx - ww / 2;
    const wallX1 = wx + ww / 2;
    const cutX0 = Math.max(wallX0, ox - ow / 2);
    const cutX1 = Math.min(wallX1, ox + ow / 2);
    if (cutX1 - cutX0 < minPieceMm) return null;

    // Left Pier
    if (cutX0 - wallX0 >= minPieceMm) {
      const len = cutX0 - wallX0;
      results.push(makePiece('left', 'Esq.', [wallX0 + len / 2, wy, wz], [len, wh, wd]));
    }
    // Right Pier
    if (wallX1 - cutX1 >= minPieceMm) {
      const len = wallX1 - cutX1;
      results.push(makePiece('right', 'Dir.', [cutX1 + len / 2, wy, wz], [len, wh, wd]));
    }
    // Sill (Peitoril below opening)
    if (cutY0 - wallY0 >= minPieceMm) {
      const h = cutY0 - wallY0;
      results.push(
        makePiece('sill', 'Peitoril', [(cutX0 + cutX1) / 2, wallY0 + h / 2, wz], [
          cutX1 - cutX0,
          h,
          wd,
        ]),
      );
    }
    // Header (Verga above opening)
    if (wallY1 - cutY1 >= minPieceMm) {
      const h = wallY1 - cutY1;
      results.push(
        makePiece('header', 'Verga', [(cutX0 + cutX1) / 2, cutY1 + h / 2, wz], [
          cutX1 - cutX0,
          h,
          wd,
        ]),
      );
    }
  } else {
    const wallZ0 = wz - wd / 2;
    const wallZ1 = wz + wd / 2;
    const cutZ0 = Math.max(wallZ0, oz - od / 2);
    const cutZ1 = Math.min(wallZ1, oz + od / 2);
    if (cutZ1 - cutZ0 < minPieceMm) return null;

    // Back Pier
    if (cutZ0 - wallZ0 >= minPieceMm) {
      const len = cutZ0 - wallZ0;
      results.push(makePiece('back', 'Fundo', [wx, wy, wallZ0 + len / 2], [ww, wh, len]));
    }
    // Front Pier
    if (wallZ1 - cutZ1 >= minPieceMm) {
      const len = wallZ1 - cutZ1;
      results.push(makePiece('front', 'Frente', [wx, wy, cutZ1 + len / 2], [ww, wh, len]));
    }
    // Sill
    if (cutY0 - wallY0 >= minPieceMm) {
      const h = cutY0 - wallY0;
      results.push(
        makePiece('sill', 'Peitoril', [wx, wallY0 + h / 2, (cutZ0 + cutZ1) / 2], [
          ww,
          h,
          cutZ1 - cutZ0,
        ]),
      );
    }
    // Header
    if (wallY1 - cutY1 >= minPieceMm) {
      const h = wallY1 - cutY1;
      results.push(
        makePiece('header', 'Verga', [wx, cutY1 + h / 2, (cutZ0 + cutZ1) / 2], [
          ww,
          h,
          cutZ1 - cutZ0,
        ]),
      );
    }
  }

  return results.length > 0 ? results : null;
}
