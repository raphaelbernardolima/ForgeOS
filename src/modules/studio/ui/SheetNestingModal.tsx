import React, { useMemo } from 'react';
import { Grid2x2, Printer, X } from 'lucide-react';
import { optimizeSheetNesting2D, type CadElement3D } from '@/engine';

interface SheetNestingModalProps {
  isOpen: boolean;
  onClose: () => void;
  elements: CadElement3D[];
  modelCode: string;
}

const PANEL_COLORS = ['#0F3D3E', '#1E5F61', '#2B7A78', '#334155', '#475569', '#0369A1'];

export const SheetNestingModal: React.FC<SheetNestingModalProps> = ({
  isOpen,
  onClose,
  elements,
  modelCode,
}) => {
  const report = useMemo(() => optimizeSheetNesting2D(elements, 4), [elements]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center bg-[#0F3D3E] text-white">
              <Grid2x2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Otimizador 2D de Chapas — MDF, Madeira, Vidro & Placas
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                MODEL: {modelCode} · Shelf First-Fit Decreasing com rotação 90° automática
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-200 p-1.5 text-slate-500 hover:border-slate-300 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* KPI Bar */}
        <div className="grid grid-cols-3 gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="border border-slate-200 bg-white px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-slate-500">Total de Chapas</p>
            <p className="font-mono text-xl font-extrabold text-[#0F3D3E]">
              {report.totalSheetsRequired} un
            </p>
          </div>
          <div className="border border-slate-200 bg-white px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-slate-500">Peças Planas</p>
            <p className="font-mono text-xl font-extrabold text-slate-900">
              {report.totalParts}
            </p>
          </div>
          <div className="border border-slate-200 bg-white px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-slate-500">Aproveitamento 2D</p>
            <p className="font-mono text-xl font-extrabold text-emerald-700">
              {report.globalEfficiencyPct}%
            </p>
          </div>
        </div>

        {/* Visual 2D Sheet SVG Maps */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {report.groups.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Nenhuma peça plana/chapa (madeira, MDF, vidro ou laje) encontrada nesta cena.
            </p>
          ) : (
            report.groups.map((group) => (
              <section key={group.material} className="border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#EEF4F8] px-4 py-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {group.materialLabel} — Chapa {group.sheetWidthMm} × {group.sheetHeightMm} mm
                    </h3>
                    <p className="font-mono text-[11px] text-slate-600">
                      {group.totalParts} painéis · Aproveitamento {group.efficiencyPct}%
                    </p>
                  </div>
                  <span className="bg-[#0F3D3E] px-2.5 py-1 font-mono text-xs font-bold text-white">
                    COMPRAR: {group.sheetsRequired}{' '}
                    {group.sheetsRequired === 1 ? 'CHAPA' : 'CHAPAS'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
                  {group.sheets.map((sheet) => (
                    <div key={sheet.sheetIndex} className="border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                        <span className="font-bold text-slate-800">
                          Chapa #{sheet.sheetIndex}
                        </span>
                        <span className="text-slate-600">
                          {sheet.usedAreaM2} / {sheet.totalAreaM2} m² ({sheet.efficiencyPct}%)
                        </span>
                      </div>
                      <svg
                        viewBox={`0 0 ${sheet.sheetWidthMm} ${sheet.sheetHeightMm}`}
                        className="h-44 w-full border border-slate-300 bg-white"
                        preserveAspectRatio="xMidYMid meet"
                      >
                        {sheet.placements.map((p, idx) => (
                          <g key={`${p.elementId}-${idx}`}>
                            <rect
                              x={p.xMm}
                              y={p.yMm}
                              width={p.widthMm}
                              height={p.heightMm}
                              fill={PANEL_COLORS[idx % PANEL_COLORS.length]}
                              fillOpacity={0.85}
                              stroke="#FFFFFF"
                              strokeWidth={14}
                            />
                            <text
                              x={p.xMm + p.widthMm / 2}
                              y={p.yMm + p.heightMm / 2}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              fill="#FFFFFF"
                              fontSize={90}
                              fontFamily="JetBrains Mono, monospace"
                              fontWeight="700"
                            >
                              {p.widthMm}×{p.heightMm}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#0F3D3E]"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir Mapa 2D
          </button>
          <button
            type="button"
            onClick={onClose}
            className="bg-[#0F3D3E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2F30]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
