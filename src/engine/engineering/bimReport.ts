/**
 * ForgeOS — BIM IFC 4 Classifier & Quantitative Schedule Report (Pure Engine)
 * Computes surface area (m²), volume (m³), mass (kg), and groups elements by IFC 4 class,
 * exporting an Excel-ready CSV quantitative schedule (SketchUp Pro Generate Report equivalent).
 */

import { CAD_MATERIALS } from '../cad3d/materials';
import {
  computeElementMassKg,
  inferIfcClass,
  type CadElement3D,
  type IfcClassType,
} from '../cad3d/parametricBuilder';

export interface BimRow {
  id: string;
  ifcClass: IfcClassType;
  name: string;
  material: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  surfaceAreaM2: number;
  volumeM3: number;
  massKg: number;
}

export interface BimSummary {
  rows: BimRow[];
  totalAreaM2: number;
  totalVolumeM3: number;
  totalMassKg: number;
  byIfcClass: Record<string, { count: number; areaM2: number; volumeM3: number; massKg: number }>;
}

export function computeBimSummary(elements: CadElement3D[]): BimSummary {
  const visible = elements.filter((e) => e.visible);
  const rows: BimRow[] = [];
  const byIfcClass: BimSummary['byIfcClass'] = {};

  let totalAreaM2 = 0;
  let totalVolumeM3 = 0;
  let totalMassKg = 0;

  for (const el of visible) {
    const ifcClass = inferIfcClass(el);
    const [w, h, d] = el.sizeMm;
    const wM = w / 1000;
    const hM = h / 1000;
    const dM = d / 1000;

    // Principal face area (largest of XY, XZ, YZ faces) — standard architectural takeoff
    const surfaceAreaM2 = Number(Math.max(wM * hM, wM * dM, hM * dM).toFixed(3));
    const volumeM3 = Number((wM * hM * dM).toFixed(4));
    const massKg = Number(computeElementMassKg(el).toFixed(2));

    totalAreaM2 += surfaceAreaM2;
    totalVolumeM3 += volumeM3;
    totalMassKg += massKg;

    rows.push({
      id: el.id,
      ifcClass,
      name: el.name,
      material: CAD_MATERIALS[el.material]?.label ?? el.material,
      widthMm: Math.round(w),
      heightMm: Math.round(h),
      depthMm: Math.round(d),
      surfaceAreaM2,
      volumeM3,
      massKg,
    });

    if (!byIfcClass[ifcClass]) {
      byIfcClass[ifcClass] = { count: 0, areaM2: 0, volumeM3: 0, massKg: 0 };
    }
    byIfcClass[ifcClass].count += 1;
    byIfcClass[ifcClass].areaM2 = Number((byIfcClass[ifcClass].areaM2 + surfaceAreaM2).toFixed(3));
    byIfcClass[ifcClass].volumeM3 = Number((byIfcClass[ifcClass].volumeM3 + volumeM3).toFixed(4));
    byIfcClass[ifcClass].massKg = Number((byIfcClass[ifcClass].massKg + massKg).toFixed(2));
  }

  return {
    rows,
    totalAreaM2: Number(totalAreaM2.toFixed(2)),
    totalVolumeM3: Number(totalVolumeM3.toFixed(3)),
    totalMassKg: Number(totalMassKg.toFixed(2)),
    byIfcClass,
  };
}

export function exportBimReportCsv(elements: CadElement3D[]): string {
  const summary = computeBimSummary(elements);
  const header =
    'Classe_IFC;Nome;Material;Largura_mm;Altura_mm;Profundidade_mm;Area_m2;Volume_m3;Massa_kg';
  const lines = summary.rows.map((r) =>
    [
      r.ifcClass,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.material}"`,
      r.widthMm,
      r.heightMm,
      r.depthMm,
      r.surfaceAreaM2.toFixed(3),
      r.volumeM3.toFixed(4),
      r.massKg.toFixed(2),
    ].join(';'),
  );
  lines.push(
    `TOTAL;"${summary.rows.length} elementos";"";;;;"${summary.totalAreaM2.toFixed(2)}";"${summary.totalVolumeM3.toFixed(3)}";"${summary.totalMassKg.toFixed(2)}"`,
  );
  return `\uFEFF${header}\n${lines.join('\n')}`;
}
