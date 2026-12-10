import React, { useMemo, useState } from 'react';
import { FileCheck2, Printer, ShieldCheck, X } from 'lucide-react';
import {
  CAD_MATERIALS,
  analyzeStructure,
  computeEngineeringSummary3D,
  optimizeCutPlan,
  optimizeSheetNesting2D,
  type CadElement3D,
  type ParametricModelConfig,
} from '@/engine';
import { formatCurrencyBRL, formatLinearMeters, formatWeightKg } from '@/core/utils/formatters';

interface ForgeQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ParametricModelConfig;
  elements: CadElement3D[];
  thumbnailDataUrl?: string;
}

export const ForgeQuoteModal: React.FC<ForgeQuoteModalProps> = ({
  isOpen,
  onClose,
  config,
  elements,
  thumbnailDataUrl,
}) => {
  const [clientName, setClientName] = useState('Cliente Projeto Arquitetônico');
  const [marginPct, setMarginPct] = useState(40);
  const [laborExtraBRL, setLaborExtraBRL] = useState(650);

  const visible = useMemo(() => elements.filter((e) => e.visible), [elements]);
  const summary = useMemo(() => computeEngineeringSummary3D(visible), [visible]);
  const cut1D = useMemo(() => optimizeCutPlan(visible, { stockLengthMm: 6000 }), [visible]);
  const nest2D = useMemo(() => optimizeSheetNesting2D(visible, 4), [visible]);
  const stress = useMemo(() => analyzeStructure(visible), [visible]);

  if (!isOpen) return null;

  const baseCost = summary.materialCostBRL + summary.fabricationCostBRL + laborExtraBRL;
  const finalPrice = baseCost * (1 + marginPct / 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Non-print top bar */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#0F3D3E]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Orçamento Detalhado — ForgeFlow Proposal
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 bg-[#0F3D3E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2F30]"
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

        {/* Interactive Margin Controls (hidden on print) */}
        <div className="no-print grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3 sm:grid-cols-3">
          <label className="block">
            <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">
              Cliente / Obra
            </span>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="mt-1 w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#0F3D3E]"
            />
          </label>

          <label className="block">
            <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">
              Instalação / Extras (R$)
            </span>
            <input
              type="number"
              min={0}
              step={50}
              value={laborExtraBRL}
              onChange={(e) => setLaborExtraBRL(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold outline-none focus:border-[#0F3D3E]"
            />
          </label>

          <label className="block">
            <div className="flex justify-between font-mono text-[10px] font-semibold uppercase text-slate-500">
              <span>Margem Comercial</span>
              <span className="text-[#0F3D3E]">{marginPct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={marginPct}
              onChange={(e) => setMarginPct(Number(e.target.value))}
              className="mt-2 w-full accent-[#0F3D3E]"
            />
          </label>
        </div>

        {/* Printable ForgeFlow Proposal Document */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-6">
          <div
            id="printable-document"
            className="mx-auto max-w-[794px] border border-slate-300 bg-white p-8 text-slate-900 shadow-sm"
          >
            {/* Brand Header */}
            <div className="flex items-start justify-between border-b-2 border-[#0F3D3E] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center bg-[#0F3D3E] font-mono text-xs font-bold text-white">
                    F
                  </span>
                  <span className="font-display text-xl font-extrabold text-[#0F3D3E]">
                    ForgeOS
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-slate-500">
                  PROPOSTA TÉCNICA & ORÇAMENTO PARAMÉTRICO 3D
                </p>
              </div>
              <div className="text-right font-mono text-xs text-slate-600">
                <p className="font-bold text-slate-900">{clientName}</p>
                <p>MODEL: {config.modelCode}</p>
                <p>{new Date().toLocaleDateString('pt-BR')}</p>
              </div>
            </div>

            {/* 3D Render + Key Engineering Specs */}
            <div className="my-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="overflow-hidden border border-slate-200 bg-[#E8EEF3]">
                {thumbnailDataUrl ? (
                  <img
                    src={thumbnailDataUrl}
                    alt={config.modelCode}
                    className="h-52 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-52 items-center justify-center font-mono text-xs text-slate-500">
                    Render 3D — {config.modelCode}
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between space-y-2.5">
                <div className="border border-slate-200 bg-[#F8FAFC] p-3 font-mono text-xs">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    ESPECIFICAÇÕES DO PROJETO
                  </p>
                  <div className="mt-2 space-y-1">
                    <p>
                      Dimensões:{' '}
                      <strong>
                        {config.widthMm} × {config.heightMm} mm
                      </strong>
                    </p>
                    <p>
                      Material Base: <strong>{CAD_MATERIALS[config.material].label}</strong>
                    </p>
                    <p>
                      Massa Estrutural: <strong>{formatWeightKg(summary.estimatedMassKg)}</strong>
                    </p>
                    <p>
                      Metros Lineares:{' '}
                      <strong>{formatLinearMeters(summary.totalLinearMeters)}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 border border-emerald-200 bg-emerald-50 px-3 py-2 font-mono text-[11px] text-emerald-900">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    Pré-Análise Estrutural: <strong>FS {stress.minSafetyFactor}×</strong> · Flecha
                    máx {stress.maxDeflectionMm} mm
                  </span>
                </div>
              </div>
            </div>

            {/* Quantitative Summary (1D Bars + 2D Sheets) */}
            <div className="my-5">
              <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                QUANTITATIVO DE MATERIAIS (OTIMIZADOR 1D + 2D)
              </p>
              <table className="w-full border-collapse border border-slate-200 font-mono text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="border border-slate-200 px-3 py-2">Item / Composição</th>
                    <th className="border border-slate-200 px-3 py-2 text-center">Qtd Comercial</th>
                    <th className="border border-slate-200 px-3 py-2 text-right">Aproveitamento</th>
                  </tr>
                </thead>
                <tbody>
                  {cut1D.groups.map((g) => (
                    <tr key={g.groupKey}>
                      <td className="border border-slate-200 px-3 py-1.5">{g.label}</td>
                      <td className="border border-slate-200 px-3 py-1.5 text-center font-bold">
                        {g.barsRequired} barras (6m)
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right">
                        {g.efficiencyPct}%
                      </td>
                    </tr>
                  ))}
                  {nest2D.groups.map((g) => (
                    <tr key={g.material}>
                      <td className="border border-slate-200 px-3 py-1.5">
                        Chapas {g.materialLabel} ({g.sheetWidthMm}×{g.sheetHeightMm}mm)
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-center font-bold">
                        {g.sheetsRequired} {g.sheetsRequired === 1 ? 'chapa' : 'chapas'}
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right">
                        {g.efficiencyPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Financial Breakdown */}
            <div className="mt-6 flex items-end justify-between border-t-2 border-slate-900 pt-4">
              <div className="space-y-1 font-mono text-xs text-slate-600">
                <p>Matéria-Prima: {formatCurrencyBRL(summary.materialCostBRL)}</p>
                <p>Fabricação & Acabamento: {formatCurrencyBRL(summary.fabricationCostBRL)}</p>
                <p>Instalação / Extras: {formatCurrencyBRL(laborExtraBRL)}</p>
              </div>
              <div className="bg-[#0F3D3E] px-6 py-3.5 text-right text-white">
                <p className="font-mono text-[10px] uppercase tracking-wider opacity-80">
                  INVESTIMENTO TOTAL
                </p>
                <p className="font-mono text-2xl font-extrabold">
                  {formatCurrencyBRL(finalPrice)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
