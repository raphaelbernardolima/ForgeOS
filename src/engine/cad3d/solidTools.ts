/**
 * ForgeOS — 3D Solid Tools (Boolean Subtract, Intersect & Union) — Pure CAD Kernel
 * Performs exact 3D axis-aligned solid boolean decomposition between any two CadElement3D solids
 * so users can carve niches, drill openings in slabs/furniture, intersect volumes, or fuse solids.
 */

import type { CadElement3D } from './parametricBuilder';

interface Box3Mm {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

function toBox3(el: CadElement3D): Box3Mm {
  const [cx, cy, cz] = el.positionMm;
  const [w, h, d] = el.sizeMm;
  return {
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: cy - h / 2,
    maxY: cy + h / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
  };
}

function intersectBox3(a: Box3Mm, b: Box3Mm): Box3Mm | null {
  const minX = Math.max(a.minX, b.minX);
  const maxX = Math.min(a.maxX, b.maxX);
  const minY = Math.max(a.minY, b.minY);
  const maxY = Math.min(a.maxY, b.maxY);
  const minZ = Math.max(a.minZ, b.minZ);
  const maxZ = Math.min(a.maxZ, b.maxZ);
  if (maxX - minX < 5 || maxY - minY < 5 || maxZ - minZ < 5) return null;
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function makePieceFromBox(
  template: CadElement3D,
  box: Box3Mm,
  suffix: string,
): CadElement3D | null {
  const w = Math.round(box.maxX - box.minX);
  const h = Math.round(box.maxY - box.minY);
  const d = Math.round(box.maxZ - box.minZ);
  if (w < 10 || h < 10 || d < 10) return null;

  return {
    ...template,
    id: `${template.id}-${suffix}-${Date.now()}`,
    name: `${template.name} (${suffix})`,
    positionMm: [
      Math.round((box.minX + box.maxX) / 2),
      Math.round((box.minY + box.maxY) / 2),
      Math.round((box.minZ + box.maxZ) / 2),
    ],
    sizeMm: [w, h, d],
    rotationRad: [0, 0, 0],
    shapeType: 'box',
    profileType: 'solid-box',
    hollowProfile: false,
    locked: false,
    isParametric: false,
  };
}

/**
 * Boolean Subtract (A - B): carves `cutter` out of `target` in full 3D,
 * decomposing the remaining volume into up to 6 non-overlapping exact sub-solids.
 */
export function booleanSubtract3D(
  target: CadElement3D,
  cutter: CadElement3D,
): CadElement3D[] | null {
  const a = toBox3(target);
  const b = toBox3(cutter);
  const inter = intersectBox3(a, b);
  if (!inter) return null;

  const pieces: CadElement3D[] = [];
  const push = (box: Box3Mm, label: string) => {
    const piece = makePieceFromBox(target, box, label);
    if (piece) pieces.push(piece);
  };

  // Left & Right slabs along X (full Y, full Z)
  push({ ...a, maxX: inter.minX }, 'Esq');
  push({ ...a, minX: inter.maxX }, 'Dir');

  // Bottom & Top slabs along Y (clamped to inter X, full Z)
  push({ ...a, minX: inter.minX, maxX: inter.maxX, maxY: inter.minY }, 'Base');
  push({ ...a, minX: inter.minX, maxX: inter.maxX, minY: inter.maxY }, 'Topo');

  // Back & Front slabs along Z (clamped to inter X & inter Y)
  push(
    { minX: inter.minX, maxX: inter.maxX, minY: inter.minY, maxY: inter.maxY, minZ: a.minZ, maxZ: inter.minZ },
    'Fundo',
  );
  push(
    { minX: inter.minX, maxX: inter.maxX, minY: inter.minY, maxY: inter.maxY, minZ: inter.maxZ, maxZ: a.maxZ },
    'Frente',
  );

  return pieces;
}

/**
 * Boolean Intersect (A ∩ B): returns the exact overlapping 3D solid between A and B.
 */
export function booleanIntersect3D(
  a: CadElement3D,
  b: CadElement3D,
): CadElement3D | null {
  const inter = intersectBox3(toBox3(a), toBox3(b));
  if (!inter) return null;
  return makePieceFromBox(a, inter, 'Interseção');
}

/**
 * Boolean Union (A ∪ B): creates a unified bounding solid combining A and B.
 */
export function booleanUnion3D(a: CadElement3D, b: CadElement3D): CadElement3D {
  const ba = toBox3(a);
  const bb = toBox3(b);
  const unionBox: Box3Mm = {
    minX: Math.min(ba.minX, bb.minX),
    maxX: Math.max(ba.maxX, bb.maxX),
    minY: Math.min(ba.minY, bb.minY),
    maxY: Math.max(ba.maxY, bb.maxY),
    minZ: Math.min(ba.minZ, bb.minZ),
    maxZ: Math.max(ba.maxZ, bb.maxZ),
  };
  return (
    makePieceFromBox(a, unionBox, 'União') ?? {
      ...a,
      id: `${a.id}-union-${Date.now()}`,
      name: `${a.name} (União)`,
    }
  );
}
