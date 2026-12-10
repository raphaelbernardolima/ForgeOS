import React, { useMemo } from 'react';
import { AlertTriangle, FileCheck2, Printer, ShieldCheck, X } from 'lucide-react';
import {
  analyzeStructure,
  detectClashes3D,
  formatLength,
  type CadElement3D,
  type DisplayUnit,
  type ParametricModelConfig,
  type StructuralLoadConfig,
} from '@/engine';

interface EngineeringReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ParametricModelConfig;
  elements: CadElement3D[];
  loadConfig: StructuralLoadConfig;
  displayUnit: DisplayUnit;
}

const SUPPORT_LABELS = {
  'simply-supported': 'Bi-apoiada (K=1.0 · 5wL⁴/384EI)',
  'fixed-fixed': 'Bi-engastada (K=0.65 · wL⁴/384EI)',
  cantilever: 'Em Balanço (K=2.0 · wL⁴/8EI)',
};

export const EngineeringReportModal: React.FC<EngineeringReportModalProps> = ({
  isOpen,
  onClose,
  config,
  elements,
  loadConfig,
  displayUnit,
}) => {
  const report = useMemo(() => analyzeStructure(elements, loadConfig), [elements, loadConfig]);
  const clashes = useMemo(() => detectClashes3D(elements), [elements]);

  if (!isOpen) return null;

  const rows = Object.values(report.byElementId).sort((a, b) => a.safetyFactor - b.safetyFactor);
  const recs = rows.filter((r) => r.recommendation);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col border border-slate-300 bg-white shadow-2xl">
        {/* Non-print toolbar */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#0F3D3E]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Memorial de Cálculo Estrutural — ABNT NBR 8800 / 6120 / 6123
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

        {/* Printable A4 Engineering Memorial */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-6">
          <div
            id="printable-document"
            className="mx-auto max-w-[794px] border-2 border-slate-900 bg-white p-6 text-slate-900 shadow-md"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#0F3D3E]">
                  FORGEOS STRUCTURAL KERNEL · MEMORIAL DE PRÉ-DIMENSIONAMENTO
                </p>
                <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-900">
                  {config.modelCode} — Relatório Estrutural & Coordenação 3D
                </h1>
                <p className="mt-0.5 font-mono text-[10px] text-slate-600">
                  NORMAS: ABNT NBR 8800 (Aço/Flambagem) · NBR 6120 (Cargas) · NBR 6123 (Vento)
                </p>
              </div>
              <div className="text-right font-mono text-[10px] text-slate-600">
                <p>DATA: {new Date().toLocaleDateString('pt-BR')}</p>
                <p>PEÇAS ANALISADAS: {report.analyzedCount}</p>
                <p className="mt-1 font-bold uppercase text-[#0F3D3E]">
                  STATUS:{' '}
                  {report.overallStatus === 'safe'
                    ? 'APROVADO'
                    : report.overallStatus === 'warning'
                      ? 'ATENÇÃO'
                      : 'CRÍTICO'}
                </p>
              </div>
            </div>

            {/* Load Parameters */}
            <div className="my-4 grid grid-cols-3 gap-2 border border-slate-300 bg-slate-50 p-3 font-mono text-[10px]">
              <div>
                <p className="text-slate-500">SOBRECARGA (NBR 6120)</p>
                <p className="font-bold text-slate-900">{loadConfig.liveLoadKgPerMeter} kg/m</p>
              </div>
              <div>
                <p className="text-slate-500">VENTO DINÂMICO (NBR 6123)</p>
                <p className="font-bold text-slate-900">
                  V₀ = {loadConfig.windSpeedMs} m/s · q = {report.windPressurePa} Pa
                </p>
              </div>
              <div>
                <p className="text-slate-500">VINCULAÇÃO / APOIO</p>
                <p className="font-bold text-slate-900">
                  {SUPPORT_LABELS[loadConfig.supportCondition]}
                </p>
              </div>
            </div>

            {/* Global Statics & Foundations */}
            <div className="mb-4 grid grid-cols-4 gap-2 font-mono text-[10px]">
              <div className="border border-slate-300 p-2.5">
                <p className="text-slate-500">CARGA VERTICAL TOTAL</p>
                <p className="text-sm font-extrabold text-[#0F3D3E]">
                  {report.totalVerticalLoadKn} kN
                </p>
                <p className="text-slate-600">Massa: {report.totalMassKg} kg</p>
              </div>
              <div className="border border-slate-300 p-2.5">
                <p className="text-slate-500">REAÇÃO / APOIO ({report.supportCount}×)</p>
                <p className="text-sm font-extrabold text-slate-900">
                  {report.avgSupportReactionKn} kN
                </p>
                <p className="text-slate-600">≈ {Math.round(report.avgSupportReactionKn * 102)} kgf</p>
              </div>
              <div className="border border-slate-300 p-2.5">
                <p className="text-slate-500">FS MÍN · FLECHA MÁX</p>
                <p className="text-sm font-extrabold text-slate-900">
                  {report.minSafetyFactor}× · {report.maxDeflectionMm} mm
                </p>
                <p className="text-slate-600">Esbeltez Máx λ = {report.maxSlenderness}</p>
              </div>
              <div className="border border-slate-300 p-2.5">
                <p className="text-slate-500">CENTRO DE GRAVIDADE (CoG)</p>
                <p className="font-bold text-slate-900">
                  X {formatLength(report.centerOfGravityMm[0], displayUnit)}
                </p>
                <p className="text-slate-600">
                  Y {formatLength(report.centerOfGravityMm[1], displayUnit)} · Z{' '}
                  {formatLength(report.centerOfGravityMm[2], displayUnit)}
                </p>
              </div>
            </div>

            {/* Element-by-Element Calculation Table */}
            <div className="mb-4">
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                MEMÓRIA DE CÁLCULO POR ELEMENTO (ORDENADO POR MENOR FATOR DE SEGURANÇA)
              </p>
              <table className="w-full border-collapse border border-slate-300 font-mono text-[9.5px]">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="border border-slate-300 px-2 py-1">Elemento</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">Vão</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">Ix (cm⁴)</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">M (kN·m)</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">σ (MPa)</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">δ / Lim</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">λ / Pcr</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-right">FS</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 28).map((r) => (
                    <tr key={r.elementId}>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{r.name}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right">
                        {formatLength(r.spanMm, displayUnit)}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right">
                        {(r.momentOfInertiaMm4 / 10000).toFixed(1)}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right">
                        {r.bendingMomentKnm.toFixed(2)}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right">
                        {r.bendingStressMPa}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right">
                        {r.deflectionMm}/{r.deflectionLimitMm}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right">
                        {r.isColumn ? `${r.slendernessRatio} / ${r.eulerBucklingKn}kN` : '—'}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-bold">
                        {r.safetyFactor}×
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-center font-bold">
                        <span
                          className={
                            r.status === 'safe'
                              ? 'text-emerald-700'
                              : r.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          {r.status === 'safe' ? 'OK' : r.status === 'warning' ? 'ATENÇÃO' : 'CRÍTICO'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Recommendations & Clash Detection */}
            <div className="grid grid-cols-2 gap-3 font-mono text-[10px]">
              <div className="border border-slate-300 p-2.5">
                <p className="mb-1 flex items-center gap-1 font-bold text-slate-800">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0F3D3E]" />
                  RECOMENDAÇÕES ESTRUTURAIS ({recs.length})
                </p>
                {recs.length === 0 ? (
                  <p className="text-emerald-700">
                    Todos os elementos atendem aos critérios de flecha e flambagem para este cenário.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[9.5px] text-slate-700">
                    {recs.slice(0, 5).map((r) => (
                      <li key={r.elementId}>
                        <strong>{r.name}:</strong> {r.recommendation}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border border-slate-300 p-2.5">
                <p className="mb-1 flex items-center gap-1 font-bold text-slate-800">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  CLASH DETECTION 3D ({clashes.totalClashes} interferências)
                </p>
                {clashes.totalClashes === 0 ? (
                  <p className="text-emerald-700">
                    Nenhuma colisão volumétrica detectada acima da tolerância (12 mm).
                  </p>
                ) : (
                  <ul className="space-y-1 text-[9.5px] text-slate-700">
                    {clashes.clashes.slice(0, 5).map((c) => (
                      <li key={c.id}>
                        <strong className={c.severity === 'hard' ? 'text-red-700' : 'text-amber-700'}>
                          [{c.severity.toUpperCase()}]
                        </strong>{' '}
                        {c.elementAName} × {c.elementBName} ({c.overlapVolumeCm3} cm³)
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <p className="mt-4 border-t border-slate-200 pt-2 font-mono text-[9px] text-slate-500">
              AVISO TÉCNICO: Este memorial apresenta pré-dimensionamento estrutural indicativo (Euler-Bernoulli + Flambagem de Euler). A execução em obra requer verificação e emissão de ART/RRT por engenheiro civil ou arquiteto legalmente habilitado.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
