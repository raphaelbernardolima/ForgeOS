import React, { useMemo, useState } from 'react';
import { FileText, Printer, X } from 'lucide-react';
import {
  CAD_MATERIALS,
  computeEngineeringSummary3D,
  formatLength,
  optimizeCutPlan,
  type CadElement3D,
  type DisplayUnit,
  type ParametricModelConfig,
} from '@/engine';
import { formatCurrencyBRL, formatLinearMeters, formatWeightKg } from '@/core/utils/formatters';

interface TechnicalBlueprintModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ParametricModelConfig;
  elements: CadElement3D[];
  displayUnit?: DisplayUnit;
}

export const TechnicalBlueprintModal: React.FC<TechnicalBlueprintModalProps> = ({
  isOpen,
  onClose,
  config,
  elements,
  displayUnit = 'mm',
}) => {
  const [scaleLabel, setScaleLabel] = useState<'Auto' | '1:20' | '1:50' | '1:100' | '1:200'>('Auto');
  const visible = useMemo(() => elements.filter((e) => e.visible), [elements]);
  const summary = useMemo(() => computeEngineeringSummary3D(visible), [visible]);
  const cutReport = useMemo(() => optimizeCutPlan(visible, { stockLengthMm: 6000 }), [visible]);

  if (!isOpen) return null;

  // Dynamic bounding box across all visible elements for accurate 3-view orthographic projections
  let minX = -config.widthMm / 2;
  let maxX = config.widthMm / 2;
  let maxY = config.heightMm;
  let minZ = -1200;
  let maxZ = 1200;
  for (const el of visible) {
    minX = Math.min(minX, el.positionMm[0] - el.sizeMm[0] / 2);
    maxX = Math.max(maxX, el.positionMm[0] + el.sizeMm[0] / 2);
    maxY = Math.max(maxY, el.positionMm[1] + el.sizeMm[1] / 2);
    minZ = Math.min(minZ, el.positionMm[2] - el.sizeMm[2] / 2);
    maxZ = Math.max(maxZ, el.positionMm[2] + el.sizeMm[2] / 2);
  }
  const spanX = Math.max(maxX - minX, 1200);
  const spanY = Math.max(maxY, 1200);
  const spanZ = Math.max(maxZ - minZ, 1200);

  const viewW = Math.max(spanX + 800, 4200);
  const viewH = Math.max(spanY + 600, 2600);
  const offsetX = viewW / 2 - (minX + maxX) / 2;

  const planW = Math.max(spanX + 800, 4200);
  const planH = Math.max(spanZ + 800, 2600);
  const planOffsetX = planW / 2 - (minX + maxX) / 2;
  const planOffsetZ = planH / 2 - (minZ + maxZ) / 2;

  const sideW = Math.max(spanZ + 800, 3200);
  const sideH = Math.max(spanY + 600, 2600);
  const sideOffsetZ = sideW / 2 - (minZ + maxZ) / 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Non-print toolbar */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0F3D3E]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Prancha Técnica A4 — Desenho de Engenharia
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={scaleLabel}
              onChange={(e) =>
                setScaleLabel(e.target.value as 'Auto' | '1:20' | '1:50' | '1:100' | '1:200')
              }
              title="Escala da Prancha Técnica (LayOut)"
              className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-bold text-slate-700 outline-none"
            >
              <option value="Auto">Escala: Auto</option>
              <option value="1:20">Escala 1:20</option>
              <option value="1:50">Escala 1:50</option>
              <option value="1:100">Escala 1:100</option>
              <option value="1:200">Escala 1:200</option>
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 bg-[#0F3D3E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2F30]"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir / Salvar PDF A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="border border-slate-200 p-1.5 text-slate-500 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Technical Sheet */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-6">
          <div
            id="printable-document"
            className="mx-auto max-w-[794px] border-2 border-slate-900 bg-white p-6 text-slate-900 shadow-md"
          >
            {/* Drawing Border Header */}
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#0F3D3E]">
                  FORGEOS LAYOUT · PRANCHA MULTI-VISTA DE ENGENHARIA (3 VISTAS)
                </p>
                <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-900">
                  {config.modelCode} — Elevação Frontal, Planta Baixa & Lateral
                </h1>
              </div>
              <div className="text-right font-mono text-[11px] text-slate-600">
                <p>
                  UNIDADE:{' '}
                  {displayUnit === 'm'
                    ? 'METROS (m)'
                    : displayUnit === 'cm'
                      ? 'CENTÍMETROS (cm)'
                      : 'MILÍMETROS (mm)'}
                </p>
                <p>ESCALA: {scaleLabel.toUpperCase()} · DATA: {new Date().toLocaleDateString('pt-BR')}</p>
              </div>
            </div>

            {/* SketchUp LayOut Multi-View Grid: Front (XY) + Top Plan (XZ) & Side Elevation (ZY) */}
            <div className="my-4 space-y-3">
              {/* Vista 1: Front Elevation (XY) */}
              <div className="border border-slate-300 bg-[#F8FAFC] p-2.5">
                <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  1. VISTA FRONTAL ORTOGRÁFICA (ELEVAÇÃO XY) · {formatLength(spanX, displayUnit)} ×{' '}
                  {formatLength(spanY, displayUnit)}
                </p>
                <svg
                  viewBox={`0 0 ${viewW} ${viewH}`}
                  className="h-[205px] w-full bg-white"
                  preserveAspectRatio="xMidYMid meet"
                >
                  {/* Ground line */}
                  <line
                    x1={100}
                    y1={viewH - 220}
                    x2={viewW - 100}
                    y2={viewH - 220}
                    stroke="#94A3B8"
                    strokeWidth={8}
                    strokeDasharray="30 20"
                  />

                  {/* Render each 3D element projected on XY front elevation */}
                  {visible.map((el) => {
                    const cx = offsetX + el.positionMm[0];
                    const cy = viewH - 220 - el.positionMm[1];
                    const w = el.sizeMm[0];
                    const h = el.sizeMm[1];
                    const rotDeg = -(el.rotationRad[2] * 180) / Math.PI;
                    return (
                      <rect
                        key={el.id}
                        x={cx - w / 2}
                        y={cy - h / 2}
                        width={w}
                        height={h}
                        transform={rotDeg !== 0 ? `rotate(${rotDeg} ${cx} ${cy})` : undefined}
                        fill={el.layer === 'hardware' ? '#CBD5E1' : '#E6F0F0'}
                        stroke="#0F3D3E"
                        strokeWidth={14}
                      />
                    );
                  })}

                  {/* Width Dimension Line */}
                  <line
                    x1={offsetX + minX}
                    y1={140}
                    x2={offsetX + maxX}
                    y2={140}
                    stroke="#0F3D3E"
                    strokeWidth={10}
                  />
                  <text
                    x={offsetX + (minX + maxX) / 2}
                    y={110}
                    textAnchor="middle"
                    fill="#0F3D3E"
                    fontSize={95}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    L = {formatLength(spanX, displayUnit)}
                  </text>

                  {/* Height Dimension Label */}
                  <text
                    x={offsetX + maxX + 120}
                    y={viewH - 220 - spanY / 2}
                    fill="#0F3D3E"
                    fontSize={90}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                  >
                    H = {formatLength(spanY, displayUnit)}
                  </text>
                </svg>
              </div>

              {/* Vistas 2 & 3: Planta Baixa (XZ) + Elevação Lateral (ZY) */}
              <div className="grid grid-cols-2 gap-3">
                {/* Vista 2: Planta Baixa (XZ) */}
                <div className="border border-slate-300 bg-[#F8FAFC] p-2.5">
                  <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    2. PLANTA BAIXA (TOPO XZ) · {formatLength(spanX, displayUnit)} ×{' '}
                    {formatLength(spanZ, displayUnit)}
                  </p>
                  <svg
                    viewBox={`0 0 ${planW} ${planH}`}
                    className="h-[165px] w-full bg-white"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    {visible.map((el) => {
                      const cx = planOffsetX + el.positionMm[0];
                      const cz = planOffsetZ + el.positionMm[2];
                      const w = el.sizeMm[0];
                      const d = el.sizeMm[2];
                      const rotDeg = -(el.rotationRad[1] * 180) / Math.PI;
                      return (
                        <rect
                          key={`plan-${el.id}`}
                          x={cx - w / 2}
                          y={cz - d / 2}
                          width={w}
                          height={d}
                          transform={rotDeg !== 0 ? `rotate(${rotDeg} ${cx} ${cz})` : undefined}
                          fill={el.layer === 'hardware' ? '#E2E8F0' : '#EEF6F6'}
                          stroke="#0F3D3E"
                          strokeWidth={14}
                        />
                      );
                    })}
                    <text
                      x={planW / 2}
                      y={planH - 80}
                      textAnchor="middle"
                      fill="#0F3D3E"
                      fontSize={100}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                      P = {formatLength(spanZ, displayUnit)}
                    </text>
                  </svg>
                </div>

                {/* Vista 3: Elevação Lateral (ZY) */}
                <div className="border border-slate-300 bg-[#F8FAFC] p-2.5">
                  <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    3. ELEVAÇÃO LATERAL (ZY) · {formatLength(spanZ, displayUnit)} ×{' '}
                    {formatLength(spanY, displayUnit)}
                  </p>
                  <svg
                    viewBox={`0 0 ${sideW} ${sideH}`}
                    className="h-[165px] w-full bg-white"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    <line
                      x1={80}
                      y1={sideH - 220}
                      x2={sideW - 80}
                      y2={sideH - 220}
                      stroke="#94A3B8"
                      strokeWidth={8}
                      strokeDasharray="30 20"
                    />
                    {visible.map((el) => {
                      const cz = sideOffsetZ + el.positionMm[2];
                      const cy = sideH - 220 - el.positionMm[1];
                      const d = el.sizeMm[2];
                      const h = el.sizeMm[1];
                      const rotDeg = -(el.rotationRad[0] * 180) / Math.PI;
                      return (
                        <rect
                          key={`side-${el.id}`}
                          x={cz - d / 2}
                          y={cy - h / 2}
                          width={d}
                          height={h}
                          transform={rotDeg !== 0 ? `rotate(${rotDeg} ${cz} ${cy})` : undefined}
                          fill={el.layer === 'hardware' ? '#CBD5E1' : '#E6F0F0'}
                          stroke="#0F3D3E"
                          strokeWidth={14}
                        />
                      );
                    })}
                    <text
                      x={sideW / 2}
                      y={120}
                      textAnchor="middle"
                      fill="#0F3D3E"
                      fontSize={100}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="700"
                    >
                      P = {formatLength(spanZ, displayUnit)}
                    </text>
                  </svg>
                </div>
              </div>
            </div>

            {/* Cut Optimizer Summary Table */}
            <div className="mb-5">
              <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                RESUMO DE COMPRAS — BARRAS COMERCIAIS (6000 mm)
              </p>
              <table className="w-full border-collapse border border-slate-300 font-mono text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="border border-slate-300 px-2.5 py-1.5">Perfil & Material</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-center">Cortes</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-center">Barras 6m</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 text-right">Aproveit.</th>
                  </tr>
                </thead>
                <tbody>
                  {cutReport.groups.map((g) => (
                    <tr key={g.groupKey}>
                      <td className="border border-slate-300 px-2.5 py-1.5">{g.label}</td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                        {g.totalPieces}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-center font-bold text-[#0F3D3E]">
                        {g.barsRequired} un
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-right">
                        {g.efficiencyPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Engineering Title Block (Carimbo ABNT) */}
            <div className="grid grid-cols-4 border-2 border-slate-900 font-mono text-[11px]">
              <div className="border-r border-slate-900 p-2.5">
                <p className="text-[9px] text-slate-500">MATERIAL BASE</p>
                <p className="font-bold">{CAD_MATERIALS[config.material].label}</p>
                <p className="text-[10px] text-slate-600">Parede {config.profileThicknessMm} mm</p>
              </div>
              <div className="border-r border-slate-900 p-2.5">
                <p className="text-[9px] text-slate-500">MASSA ESTRUTURAL</p>
                <p className="text-sm font-extrabold text-[#0F3D3E]">
                  {formatWeightKg(summary.estimatedMassKg)}
                </p>
                <p className="text-[10px] text-slate-600">
                  {formatLinearMeters(summary.totalLinearMeters)} totais
                </p>
              </div>
              <div className="border-r border-slate-900 p-2.5">
                <p className="text-[9px] text-slate-500">BARRAS 6M (OTIMIZADO)</p>
                <p className="text-sm font-extrabold">{cutReport.totalBarsRequired} barras</p>
                <p className="text-[10px] text-slate-600">
                  Aproveit. {cutReport.globalEfficiencyPct}%
                </p>
              </div>
              <div className="bg-[#EEF4F8] p-2.5">
                <p className="text-[9px] text-slate-500">ESTIMATIVA COMERCIAL</p>
                <p className="text-sm font-extrabold text-[#0F3D3E]">
                  {formatCurrencyBRL(summary.totalEstimateBRL)}
                </p>
                <p className="text-[10px] text-slate-600">{summary.elementCount} peças</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
