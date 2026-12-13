/**
 * ForgeOS — Non-Destructive Live Architectural Opening Cutouts ("Furo Vivo")
 * Automatically wraps any solid wall overlapping a live Door or Window (`isOpeningCutter`)
 * with a non-destructive BVH-CSG boolean subtraction.
 * - Drag the window/door -> the cutout moves with it and the wall heals behind it!
 * - Resize the window/door -> the cutout resizes live!
 * - Delete the window/door -> the wall heals back 100% solid!
 */

import { getRotatedFootprintMm } from './facePlacement';
import type { CadElement3D } from './parametricBuilder';

function isWallCandidate(el: CadElement3D): boolean {
  if (!el.visible || el.isOpeningCutter) return false;
  if (el.shapeType && el.shapeType !== 'box') return false;
  if (el.material === 'clear-glass' || el.material === 'smoked-glass' || el.material === 'pool-water') {
    return false;
  }
  const minHoriz = Math.min(el.sizeMm[0], el.sizeMm[2]);
  const maxHoriz = Math.max(el.sizeMm[0], el.sizeMm[2]);
  return el.sizeMm[1] >= 1600 && minHoriz <= 420 && maxHoriz >= 600;
}

function aabbIntersects(
  aPos: [number, number, number],
  aHalf: [number, number, number],
  bPos: [number, number, number],
  bHalf: [number, number, number],
  toleranceMm = 120,
): boolean {
  return (
    Math.abs(aPos[0] - bPos[0]) <= aHalf[0] + bHalf[0] + toleranceMm &&
    Math.abs(aPos[1] - bPos[1]) <= aHalf[1] + bHalf[1] + 20 &&
    Math.abs(aPos[2] - bPos[2]) <= aHalf[2] + bHalf[2] + toleranceMm
  );
}

/**
 * Pure non-destructive pass that equips overlapping walls with live BVH-CSG cutouts
 * for every active `isOpeningCutter` door/window in the scene.
 */
export function resolveLiveCutouts(elements: CadElement3D[]): CadElement3D[] {
  const cutters = elements.filter((e) => e.visible && e.isOpeningCutter);
  if (cutters.length === 0) return elements;

  const cutterBounds = cutters.map((c) => {
    const [fw, fh, fd] = getRotatedFootprintMm(c.sizeMm, c.rotationRad[1]);
    return {
      el: c,
      half: [fw / 2, fh / 2, fd / 2] as [number, number, number],
    };
  });

  return elements.map((wall) => {
    if (!isWallCandidate(wall)) return wall;

    const [ww, wh, wd] = getRotatedFootprintMm(wall.sizeMm, wall.rotationRad[1]);
    const wallHalf: [number, number, number] = [ww / 2, wh / 2, wd / 2];

    const hitting = cutterBounds.filter((c) =>
      aabbIntersects(wall.positionMm, wallHalf, c.el.positionMm, c.half, 140),
    );
    if (hitting.length === 0) return wall;

    // Chain non-destructive BVH-CSG subtractions using inflated cutter depth so it punches cleanly through both sides
    let currentWall: CadElement3D = wall;
    for (const hit of hitting) {
      const c = hit.el;
      const punchThickness = Math.max(wall.sizeMm[0], wall.sizeMm[2]) > 0
        ? Math.min(wall.sizeMm[0], wall.sizeMm[2]) + 320
        : 500;
      const punchSize: [number, number, number] =
        c.sizeMm[2] <= c.sizeMm[0]
          ? [c.sizeMm[0], c.sizeMm[1], Math.max(c.sizeMm[2], punchThickness)]
          : [Math.max(c.sizeMm[0], punchThickness), c.sizeMm[1], c.sizeMm[2]];

      const punchTool: CadElement3D = {
        ...c,
        shapeType: 'box',
        sizeMm: punchSize,
        isOpeningCutter: false,
      };

      currentWall = {
        ...wall,
        shapeType: 'csg-mesh',
        csgRecipe: {
          op: 'subtract',
          base: currentWall,
          tool: punchTool,
        },
      };
    }

    return currentWall;
  });
}
