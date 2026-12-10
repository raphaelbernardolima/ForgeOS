/**
 * ForgeOS — Pure Wavefront .OBJ 3D Exporter (Zero DOM / Zero Three.js)
 * Exports visible 3D scene elements as an industry-standard .OBJ mesh in meters,
 * compatible with Blender, 3ds Max, Maya, Rhino, and SketchUp Pro.
 */

import type { CadElement3D } from './parametricBuilder';

function rotateEuler(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
): [number, number, number] {
  // XYZ Euler rotation matching Three.js default order
  let y1 = y * Math.cos(rx) - z * Math.sin(rx);
  let z1 = y * Math.sin(rx) + z * Math.cos(rx);
  let x1 = x;

  const x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
  const z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
  const y2 = y1;

  const x3 = x2 * Math.cos(rz) - y2 * Math.sin(rz);
  const y3 = x2 * Math.sin(rz) + y2 * Math.cos(rz);
  return [x3, y3, z2];
}

export function exportElementsToObj(elements: CadElement3D[], modelName = 'ForgeOS_Scene'): string {
  const lines: string[] = [
    `# ForgeOS Studio Wavefront OBJ Export`,
    `# Model: ${modelName}`,
    `# Units: meters`,
    `o ${modelName.replace(/\s+/g, '_')}`,
  ];

  let vertexOffset = 1;
  const visible = elements.filter((e) => e.visible);

  for (const el of visible) {
    const safeName = el.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    lines.push(`g ${safeName}`);

    const hx = el.sizeMm[0] / 2000;
    const hy = el.sizeMm[1] / 2000;
    const hz = el.sizeMm[2] / 2000;
    const cx = el.positionMm[0] / 1000;
    const cy = el.positionMm[1] / 1000;
    const cz = el.positionMm[2] / 1000;
    const [rx, ry, rz] = el.rotationRad;

    const localVerts: [number, number, number][] = [
      [-hx, -hy, -hz],
      [hx, -hy, -hz],
      [hx, hy, -hz],
      [-hx, hy, -hz],
      [-hx, -hy, hz],
      [hx, -hy, hz],
      [hx, hy, hz],
      [-hx, hy, hz],
    ];

    for (const [lx, ly, lz] of localVerts) {
      const [wx, wy, wz] = rotateEuler(lx, ly, lz, rx, ry, rz);
      lines.push(`v ${(cx + wx).toFixed(4)} ${(cy + wy).toFixed(4)} ${(cz + wz).toFixed(4)}`);
    }

    const o = vertexOffset;
    const faces = [
      [o + 0, o + 3, o + 2, o + 1],
      [o + 4, o + 5, o + 6, o + 7],
      [o + 0, o + 1, o + 5, o + 4],
      [o + 2, o + 3, o + 7, o + 6],
      [o + 1, o + 2, o + 6, o + 5],
      [o + 0, o + 4, o + 7, o + 3],
    ];
    for (const f of faces) {
      lines.push(`f ${f.join(' ')}`);
    }

    vertexOffset += 8;
  }

  return lines.join('\n');
}
