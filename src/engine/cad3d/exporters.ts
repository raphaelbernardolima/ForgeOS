/**
 * ForgeOS — Pure CAD Exporters (Zero React / Zero DOM)
 * - Standard ASCII STL 3D mesh export (millimeters, compatible with SketchUp, Blender, Fusion 360, slicers)
 * - Workshop Cut List / BOM CSV export (Excel-ready UTF-8 with BOM)
 */

import { CAD_MATERIALS } from './materials';
import { resolveLiveCutouts } from './liveCutouts';
import { buildElementBufferGeometry } from './meshCsgKernel';
import { computeElementMassKg, type CadElement3D } from './parametricBuilder';

type Vec3 = [number, number, number];

function rotateEulerXYZ(v: Vec3, r: Vec3): Vec3 {
  let [x, y, z] = v;
  const [rx, ry, rz] = r;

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

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/**
 * Exports all visible 3D CAD elements to standard ASCII STL format (units: mm)
 * using the true triangulated mesh from `buildElementBufferGeometry` (supports cylinders,
 * curved arc walls, lathe shapes, terrain, bevels, and BVH-CSG boolean cutouts).
 * Z-up conversion is applied so models open upright in SketchUp, Fusion 360, and slicers.
 */
export function exportElementsToStl(elements: CadElement3D[], solidName = 'ForgeOS_Model'): string {
  const safeName = solidName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const visible = resolveLiveCutouts(elements.filter((el) => el.visible));
  const lines: string[] = [`solid ${safeName}`];

  for (const el of visible) {
    const rawGeo = buildElementBufferGeometry(el);
    const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
    const posAttr = geo.getAttribute('position');
    const [px, py, pz] = el.positionMm;

    if (posAttr && posAttr.count >= 3) {
      const toWorldZUp = (idx: number): Vec3 => {
        const localMm: Vec3 = [
          posAttr.getX(idx) * 1000,
          posAttr.getY(idx) * 1000,
          posAttr.getZ(idx) * 1000,
        ];
        const r = rotateEulerXYZ(localMm, el.rotationRad);
        const wx = r[0] + px;
        const wy = r[1] + py;
        const wz = r[2] + pz;
        return [wx, -wz, wy];
      };

      for (let i = 0; i + 2 < posAttr.count; i += 3) {
        const v0 = toWorldZUp(i);
        const v1 = toWorldZUp(i + 1);
        const v2 = toWorldZUp(i + 2);
        const n = normalize(cross(sub(v1, v0), sub(v2, v0)));

        lines.push(`  facet normal ${n[0].toFixed(5)} ${n[1].toFixed(5)} ${n[2].toFixed(5)}`);
        lines.push('    outer loop');
        lines.push(`      vertex ${v0[0].toFixed(2)} ${v0[1].toFixed(2)} ${v0[2].toFixed(2)}`);
        lines.push(`      vertex ${v1[0].toFixed(2)} ${v1[1].toFixed(2)} ${v1[2].toFixed(2)}`);
        lines.push(`      vertex ${v2[0].toFixed(2)} ${v2[1].toFixed(2)} ${v2[2].toFixed(2)}`);
        lines.push('    endloop');
        lines.push('  endfacet');
      }
    }

    if (geo !== rawGeo) geo.dispose();
    rawGeo.dispose();
  }

  lines.push(`endsolid ${safeName}`);
  return lines.join('\n');
}

/**
 * Exports a workshop-ready Bill of Materials / Cut List in CSV format.
 */
export function exportCutListCsv(elements: CadElement3D[]): string {
  const visible = elements.filter((el) => el.visible);
  const header = [
    'ID',
    'Peca',
    'Camada',
    'Material',
    'Largura (mm)',
    'Altura (mm)',
    'Profundidade (mm)',
    'Parede (mm)',
    'Massa Estimada (kg)',
  ].join(';');

  const rows = visible.map((el) => {
    const mass = computeElementMassKg(el).toFixed(2);
    const matLabel = CAD_MATERIALS[el.material].label;
    const safeName = `"${el.name.replace(/"/g, '""')}"`;
    return [
      el.id,
      safeName,
      el.layer,
      matLabel,
      Math.round(el.sizeMm[0]),
      Math.round(el.sizeMm[1]),
      Math.round(el.sizeMm[2]),
      el.wallThicknessMm.toFixed(1),
      mass,
    ].join(';');
  });

  // UTF-8 BOM for proper Portuguese accent rendering in Excel
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

/**
 * Computes exact 3D Euclidean distance and axis deltas in millimeters between two 3D points.
 */
export function computeMeasure3D(a: Vec3, b: Vec3): {
  distanceMm: number;
  dxMm: number;
  dyMm: number;
  dzMm: number;
} {
  const dxMm = Math.abs(b[0] - a[0]);
  const dyMm = Math.abs(b[1] - a[1]);
  const dzMm = Math.abs(b[2] - a[2]);
  const distanceMm = Math.hypot(dxMm, dyMm, dzMm);
  return {
    distanceMm: Math.round(distanceMm),
    dxMm: Math.round(dxMm),
    dyMm: Math.round(dyMm),
    dzMm: Math.round(dzMm),
  };
}

/**
 * Exports visible 3D elements as standard AutoCAD R12 ASCII DXF (units: mm).
 * Includes Front Elevation (XY) and Top Plan View (offset below) with layer separation.
 */
export function exportElementsToDxf(elements: CadElement3D[]): string {
  const visible = elements.filter((el) => el.visible);
  const out: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4', // Millimeters
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  const pushLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    out.push(
      '0',
      'LINE',
      '8',
      layer.toUpperCase(),
      '10',
      x1.toFixed(2),
      '20',
      y1.toFixed(2),
      '30',
      '0.00',
      '11',
      x2.toFixed(2),
      '21',
      y2.toFixed(2),
      '31',
      '0.00',
    );
  };

  const pushRect = (layer: string, cx: number, cy: number, w: number, h: number) => {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const y0 = cy - h / 2;
    const y1 = cy + h / 2;
    pushLine(layer, x0, y0, x1, y0);
    pushLine(layer, x1, y0, x1, y1);
    pushLine(layer, x1, y1, x0, y1);
    pushLine(layer, x0, y1, x0, y0);
  };

  for (const el of visible) {
    const [px, py, pz] = el.positionMm;
    const [w, h, d] = el.sizeMm;
    // Front Elevation (X, Y)
    pushRect(el.layer, px, py, w, h);
    // Top Plan View offset below origin (X, -1200 - Z)
    pushRect(`${el.layer}_TOP`, px, -1200 - pz, w, d);
  }

  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}
