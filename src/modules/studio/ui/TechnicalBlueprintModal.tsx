import React, { useMemo } from 'react';
import { FileText, Printer, X } from 'lucide-react';
import {
  CAD_MATERIALS,
  computeEngineeringSummary3D,
  optimizeCutPlan,
  type CadElement3D,
  type ParametricModelConfig,
} from '@/engine';
import { formatCurrencyBRL, formatLinearMeters, formatWeightKg } from '@/core/utils/formatters';

interface TechnicalBlueprintModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ParametricModelConfig;
  elements: CadElement3D[];
}

export const TechnicalBlueprintModal: React.FC<TechnicalBlueprintModalProps> = ({
  isOpen,
  onClose,
  config,
  elements,
}) => {
  const visible = useMemo(() => elements.filter((e) => e.visible), [elements]);
  const summary = useMemo(() => computeEngineeringSummary3D(visible), [visible]);
  const cutReport = useMemo(() => optimizeCutPlan(visible, { stockLengthMm: 6000 }), [visible]);

  if (!isOpen) return null;

  const viewW = Math.max(config.widthMm + 800, 4200);
  const viewH = Math.max(config.heightMm + 600, 2600);
  const offsetX = viewW / 2;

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
                  FORGEOS ENGINEERING · PRANCHA DE FABRICAÇÃO
                </p>
                <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-900">
                  {config.modelCode} — Elevação Frontal & Plano de Corte
                </h1>
              </div>
              <div className="text-right font-mono text-[11px] text-slate-600">
                <p>UNIDADE: MILÍMETROS (mm)</p>
                <p>DATA: {new Date().toLocaleDateString('pt-BR')}</p>
              </div>
            </div>

            {/* Orthographic Front Elevation SVG */}
            <div className="my-5 border border-slate-300 bg-[#F8FAFC] p-3">
              <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                VISTA FRONTAL ORTOGRÁFICA (ELEVAÇÃO XY)
              </p>
              <svg
                viewBox={`0 0 ${viewW} ${viewH}`}
                className="h-[260px] w-full bg-white"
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
                  x1={offsetX - config.widthMm / 2}
                  y1={140}
                  x2={offsetX + config.widthMm / 2}
                  y2={140}
                  stroke="#0F3D3E"
                  strokeWidth={10}
                />
                <text
                  x={offsetX}
                  y={110}
                  textAnchor="middle"
                  fill="#0F3D3E"
                  fontSize={95}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  L = {config.widthMm} mm
                </text>

                {/* Height Dimension Label */}
                <text
                  x={offsetX + config.widthMm / 2 + 120}
                  y={viewH - 220 - config.heightMm / 2}
                  fill="#0F3D3E"
                  fontSize={90}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  H = {config.heightMm} mm
                </text>
              </svg>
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
