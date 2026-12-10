import React, { useMemo, useState } from 'react';
import { Printer, Scissors, X } from 'lucide-react';
import { optimizeCutPlan, type CadElement3D } from '@/engine';

interface CutOptimizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  elements: CadElement3D[];
  modelCode: string;
}

const CUT_COLORS = ['#0F3D3E', '#1E5F61', '#2B7A78', '#334155', '#475569', '#0369A1'];

export const CutOptimizerModal: React.FC<CutOptimizerModalProps> = ({
  isOpen,
  onClose,
  elements,
  modelCode,
}) => {
  const [stockLengthMm, setStockLengthMm] = useState(6000);
  const [kerfMm, setKerfMm] = useState(3);

  const report = useMemo(
    () => optimizeCutPlan(elements, { stockLengthMm, kerfMm }),
    [elements, stockLengthMm, kerfMm],
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center bg-[#0F3D3E] text-white">
              <Scissors className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Otimizador de Corte 1D — Barras Comerciais
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                MODEL: {modelCode} · Algoritmo First-Fit Decreasing (FFD)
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

        {/* Config & KPI Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:grid-cols-5">
          <label className="block">
            <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">
              Barra Comercial
            </span>
            <select
              value={stockLengthMm}
              onChange={(e) => setStockLengthMm(Number(e.target.value))}
              className="mt-1 w-full border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#0F3D3E]"
            >
              <option value={6000}>6000 mm (6m)</option>
              <option value={3000}>3000 mm (3m)</option>
              <option value={12000}>12000 mm (12m)</option>
            </select>
          </label>

          <label className="block">
            <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">
              Disco / Kerf (mm)
            </span>
            <input
              type="number"
              min={0}
              max={10}
              value={kerfMm}
              onChange={(e) => setKerfMm(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#0F3D3E]"
            />
          </label>

          <div className="border border-slate-200 bg-white px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-slate-500">Total de Barras</p>
            <p className="font-mono text-xl font-extrabold text-[#0F3D3E]">
              {report.totalBarsRequired} un
            </p>
          </div>

          <div className="border border-slate-200 bg-white px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-slate-500">Aproveitamento</p>
            <p className="font-mono text-xl font-extrabold text-emerald-700">
              {report.globalEfficiencyPct}%
            </p>
          </div>

          <div className="border border-slate-200 bg-white px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-slate-500">Sobra Total</p>
            <p className="font-mono text-xl font-extrabold text-slate-700">
              {(report.totalWasteMm / 1000).toFixed(2)} m
            </p>
          </div>
        </div>

        {/* Visual Cut Map Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {report.groups.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhuma barra linear visível na cena atual para otimizar.
            </p>
          ) : (
            report.groups.map((group) => (
              <section key={group.groupKey} className="border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#EEF4F8] px-4 py-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{group.label}</h3>
                    <p className="font-mono text-[11px] text-slate-600">
                      {group.totalPieces} cortes · Aproveitamento {group.efficiencyPct}%
                    </p>
                  </div>
                  <span className="bg-[#0F3D3E] px-2.5 py-1 font-mono text-xs font-bold text-white">
                    COMPRAR: {group.barsRequired} {group.barsRequired === 1 ? 'BARRA' : 'BARRAS'}
                  </span>
                </div>

                <div className="space-y-3 p-4">
                  {group.bars.map((bar) => (
                    <div key={bar.barIndex}>
                      <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-slate-600">
                        <span className="font-semibold text-slate-800">
                          Barra #{bar.barIndex} ({bar.stockLengthMm} mm)
                        </span>
                        <span>
                          Usado: {bar.usedMm} mm · Sobra: {bar.wasteMm} mm ({bar.efficiencyPct}%)
                        </span>
                      </div>

                      {/* Proportional Visual Cutting Bar */}
                      <div className="flex h-7 w-full overflow-hidden border border-slate-300 bg-slate-100">
                        {bar.cuts.map((cut, cIdx) => {
                          const widthPct = (cut.lengthMm / bar.stockLengthMm) * 100;
                          const bg = CUT_COLORS[cIdx % CUT_COLORS.length];
                          return (
                            <div
                              key={`${cut.elementId}-${cIdx}`}
                              style={{ width: `${widthPct}%`, backgroundColor: bg }}
                              title={`${cut.name}: ${cut.lengthMm} mm`}
                              className="flex items-center justify-center overflow-hidden border-r border-white/60 px-1 font-mono text-[10px] font-semibold text-white"
                            >
                              {widthPct > 8 ? `${cut.lengthMm}` : ''}
                            </div>
                          );
                        })}
                        {bar.wasteMm > 0 && (
                          <div
                            style={{
                              width: `${(bar.wasteMm / bar.stockLengthMm) * 100}%`,
                              backgroundImage:
                                'repeating-linear-gradient(45deg, #e2e8f0, #e2e8f0 4px, #f8fafc 4px, #f8fafc 8px)',
                            }}
                            title={`Sobra: ${bar.wasteMm} mm`}
                            className="flex items-center justify-center overflow-hidden font-mono text-[9px] text-slate-500"
                          >
                            {(bar.wasteMm / bar.stockLengthMm) * 100 > 9
                              ? `${bar.wasteMm}mm`
                              : ''}
                          </div>
                        )}
                      </div>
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
            className="flex items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir Plano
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
