/**
 * ForgeOS — True-Mesh Wavefront .OBJ 3D Exporter
 * Exports visible 3D scene elements as an industry-standard triangulated .OBJ mesh in meters
 * using `buildElementBufferGeometry` (faithful to cylinders, curved walls, lathe, terrain & BVH-CSG).
 */

import { resolveLiveCutouts } from './liveCutouts';
import { buildElementBufferGeometry } from './meshCsgKernel';
import type { CadElement3D } from './parametricBuilder';

function rotateEuler(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
): [number, number, number] {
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
    `# ForgeOS Studio Wavefront OBJ Export (True Geometry + BVH-CSG)`,
    `# Model: ${modelName}`,
    `# Units: meters`,
    `o ${modelName.replace(/\s+/g, '_')}`,
  ];

  let vertexOffset = 1;
  const visible = resolveLiveCutouts(elements.filter((e) => e.visible));

  for (const el of visible) {
    const safeName = el.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    lines.push(`g ${safeName}`);

    const rawGeo = buildElementBufferGeometry(el);
    const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');

    const cx = el.positionMm[0] / 1000;
    const cy = el.positionMm[1] / 1000;
    const cz = el.positionMm[2] / 1000;
    const [rx, ry, rz] = el.rotationRad;

    if (pos && pos.count >= 3) {
      for (let i = 0; i < pos.count; i++) {
        const [wx, wy, wz] = rotateEuler(pos.getX(i), pos.getY(i), pos.getZ(i), rx, ry, rz);
        lines.push(`v ${(cx + wx).toFixed(4)} ${(cy + wy).toFixed(4)} ${(cz + wz).toFixed(4)}`);
        if (norm) {
          const [nx, ny, nz] = rotateEuler(norm.getX(i), norm.getY(i), norm.getZ(i), rx, ry, rz);
          lines.push(`vn ${nx.toFixed(4)} ${ny.toFixed(4)} ${nz.toFixed(4)}`);
        }
      }

      for (let i = 0; i + 2 < pos.count; i += 3) {
        const a = vertexOffset + i;
        const b = vertexOffset + i + 1;
        const c = vertexOffset + i + 2;
        if (norm) {
          lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
        } else {
          lines.push(`f ${a} ${b} ${c}`);
        }
      }

      vertexOffset += pos.count;
    }

    if (geo !== rawGeo) geo.dispose();
    rawGeo.dispose();
  }

  return lines.join('\n');
}
