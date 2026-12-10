import React, { useMemo } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  EyeOff,
  FileDown,
  Layers,
  Maximize2,
  Move,
  Ruler,
  Scale,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  CAD_MATERIAL_LIST,
  computeEngineeringSummary3D,
  type CadTemplateId,
  type SceneLayerId,
} from '@/engine';
import { useStudioStore } from '@/core/store/useStudioStore';
import { formatCurrencyBRL, formatLinearMeters, formatWeightKg } from '@/core/utils/formatters';

const TEMPLATES: { id: CadTemplateId; label: string }[] = [
  { id: 'g750-vanguard', label: 'G-750 Vanguard' },
  { id: 'industrial-frame', label: 'Grade Industrial' },
  { id: 'guardrail-nbr', label: 'Guarda-Corpo NBR' },
  { id: 'blank-canvas', label: 'Canvas Livre' },
];

const LAYER_LABELS: { id: SceneLayerId; label: string }[] = [
  { id: 'frame', label: 'Estrutura Principal' },
  { id: 'slats', label: 'Brises / Barras' },
  { id: 'bracing', label: 'Reforços Estruturais' },
  { id: 'hardware', label: 'Trilho & Motor' },
  { id: 'custom', label: 'Peças Livres (Sketch)' },
];

interface StudioInspectorProps {
  onExportForge: () => void;
  onOpenErpQuote: () => void;
}

export const StudioInspector: React.FC<StudioInspectorProps> = ({
  onExportForge,
  onOpenErpQuote,
}) => {
  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    selectedId,
    snapMm,
    updateConfig,
    setTemplate,
    setMaterial,
    toggleLayerVisibility,
    nudgeSelectedElement,
    extrudeSelectedElement,
    deleteSelectedElement,
  } = useStudioStore();

  const allElements = useMemo(
    () =>
      [...parametricElements, ...customElements].map((el) => ({
        ...el,
        visible: el.visible && !hiddenLayers[el.layer],
      })),
    [parametricElements, customElements, hiddenLayers],
  );

  const summary = useMemo(() => computeEngineeringSummary3D(allElements), [allElements]);

  const selectedElement = useMemo(
    () => allElements.find((el) => el.id === selectedId) ?? null,
    [allElements, selectedId],
  );

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-[372px] lg:shrink-0">
      {/* Scrollable Inspector Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {/* Header (Figma ForgeFlow: Specifications) */}
        <div className="border-b border-slate-200 pb-4">
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
            Specifications
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ajuste parâmetros físicos para massa estrutural e orçamento instantâneos.
          </p>

          {/* Template Selector */}
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {TEMPLATES.map((tpl) => {
              const active = config.template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplate(tpl.id)}
                  className={`border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Element Transform & Push/Pull Inspector (SketchUp mode) */}
        {selectedElement && (
          <section className="border border-[#0F3D3E]/30 bg-[#E6F0F0]/45 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0F3D3E]">
                  Peça Selecionada
                </p>
                <p className="truncate text-sm font-semibold text-slate-900">
                  {selectedElement.name}
                </p>
              </div>
              {!selectedElement.isParametric && (
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  title="Excluir peça (Del)"
                  className="border border-red-200 bg-white p-1.5 text-red-600 transition-colors hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-1.5 font-mono text-[11px] text-slate-700">
              <div className="border border-slate-200 bg-white px-2 py-1">
                L: {Math.round(selectedElement.sizeMm[0])}mm
              </div>
              <div className="border border-slate-200 bg-white px-2 py-1">
                H: {Math.round(selectedElement.sizeMm[1])}mm
              </div>
              <div className="border border-slate-200 bg-white px-2 py-1">
                P: {Math.round(selectedElement.sizeMm[2])}mm
              </div>
            </div>

            {selectedElement.isParametric ? (
              <p className="mt-2 text-[11px] text-slate-600">
                Peça controlada pelos parâmetros globais abaixo. Adicione peças livres na barra lateral para extrudar/mover livremente.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                <div>
                  <div className="mb-1 flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-slate-600">
                    <Move className="h-3 w-3" /> Mover (Snap {snapMm}mm)
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={() => nudgeSelectedElement(0, -snapMm)}
                      className="flex items-center justify-center border border-slate-300 bg-white py-1 text-slate-700 hover:border-[#0F3D3E]"
                      title="-X"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeSelectedElement(0, snapMm)}
                      className="flex items-center justify-center border border-slate-300 bg-white py-1 text-slate-700 hover:border-[#0F3D3E]"
                      title="+X"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeSelectedElement(1, snapMm)}
                      className="flex items-center justify-center border border-slate-300 bg-white py-1 text-slate-700 hover:border-[#0F3D3E]"
                      title="+Y"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeSelectedElement(1, -snapMm)}
                      className="flex items-center justify-center border border-slate-300 bg-white py-1 text-slate-700 hover:border-[#0F3D3E]"
                      title="-Y"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-slate-600">
                    <Maximize2 className="h-3 w-3" /> Push / Pull (Extrudar ±{snapMm}mm)
                  </div>
                  <div className="grid grid-cols-3 gap-1 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => extrudeSelectedElement(0, snapMm)}
                      className="border border-slate-300 bg-white py-1 text-slate-800 hover:border-[#0F3D3E]"
                    >
                      +Larg
                    </button>
                    <button
                      type="button"
                      onClick={() => extrudeSelectedElement(1, snapMm)}
                      className="border border-slate-300 bg-white py-1 text-slate-800 hover:border-[#0F3D3E]"
                    >
                      +Alt
                    </button>
                    <button
                      type="button"
                      onClick={() => extrudeSelectedElement(2, snapMm)}
                      className="border border-slate-300 bg-white py-1 text-slate-800 hover:border-[#0F3D3E]"
                    >
                      +Prof
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* DIMENSIONS Card (Exact Figma ForgeFlow layout) */}
        <section className="border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <Ruler className="h-3.5 w-3.5 text-[#0F3D3E]" />
            Dimensions
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Width (mm)</span>
              <div className="mt-1 flex items-center border border-slate-300 bg-white px-2.5 py-2 focus-within:border-[#0F3D3E]">
                <input
                  type="number"
                  min={800}
                  max={8000}
                  step={50}
                  value={config.widthMm}
                  onChange={(e) =>
                    updateConfig({ widthMm: Math.max(800, Number(e.target.value) || 800) })
                  }
                  className="w-full bg-transparent font-mono text-sm font-semibold text-slate-900 outline-none"
                />
                <span className="font-mono text-xs text-slate-400">mm</span>
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">Height (mm)</span>
              <div className="mt-1 flex items-center border border-slate-300 bg-white px-2.5 py-2 focus-within:border-[#0F3D3E]">
                <input
                  type="number"
                  min={config.template === 'guardrail-nbr' ? 1100 : 900}
                  max={4000}
                  step={50}
                  value={config.heightMm}
                  onChange={(e) =>
                    updateConfig({ heightMm: Math.max(900, Number(e.target.value) || 900) })
                  }
                  className="w-full bg-transparent font-mono text-sm font-semibold text-slate-900 outline-none"
                />
                <span className="font-mono text-xs text-slate-400">mm</span>
              </div>
            </label>
          </div>
        </section>

        {/* MATERIAL SPECS Card (Exact Figma ForgeFlow layout) */}
        <section className="border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <Sliders className="h-3.5 w-3.5 text-[#0F3D3E]" />
            Material Specs
          </div>

          <p className="mb-2 text-xs font-medium text-slate-600">Base Material</p>
          <div className="grid grid-cols-3 gap-2">
            {CAD_MATERIAL_LIST.map((mat) => {
              const active = config.material === mat.id;
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => setMaterial(mat.id)}
                  className={`border px-2 py-2 text-center text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  {mat.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Profile Thickness</span>
              <span className="font-mono text-sm font-bold text-[#0F3D3E]">
                {config.profileThicknessMm.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              min={1.5}
              max={5.0}
              step={0.5}
              value={config.profileThicknessMm}
              onChange={(e) => updateConfig({ profileThicknessMm: Number(e.target.value) })}
              className="mt-2 h-1.5 w-full cursor-pointer appearance-none bg-slate-200 accent-[#0F3D3E]"
            />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
              <span>1.5 (Light)</span>
              <span>5.0 (Heavy)</span>
            </div>
          </div>

          {config.template === 'g750-vanguard' && (
            <label className="mt-4 flex cursor-pointer items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs font-medium text-slate-700">Incluir Automatizador G-750</span>
              <input
                type="checkbox"
                checked={config.includeAutomationMotor}
                onChange={(e) => updateConfig({ includeAutomationMotor: e.target.checked })}
                className="h-4 w-4 accent-[#0F3D3E]"
              />
            </label>
          )}
        </section>

        {/* ESTIMATED MASS Card (Exact Figma ForgeFlow light slate-blue card) */}
        <section className="border border-slate-200/90 bg-[#EEF4F8] p-4">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <Scale className="h-3.5 w-3.5 text-[#0F3D3E]" />
            Estimated Mass
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-4xl font-extrabold tracking-tight text-slate-900">
              {formatWeightKg(summary.estimatedMassKg).replace(' kg', '')}
            </span>
            <span className="font-mono text-sm font-semibold text-slate-500">kg</span>
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/80 pt-2 font-mono text-[11px] text-slate-600">
            <span>{formatLinearMeters(summary.totalLinearMeters)} lineares</span>
            <span>{summary.elementCount} peças na cena</span>
          </div>
        </section>

        {/* Layers / Outliner (SketchUp style) */}
        <section className="border border-slate-200 bg-white p-4">
          <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <Layers className="h-3.5 w-3.5 text-[#0F3D3E]" />
            Camadas da Cena
          </div>
          <div className="space-y-1">
            {LAYER_LABELS.map((layer) => {
              const hidden = hiddenLayers[layer.id];
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => toggleLayerVisibility(layer.id)}
                  className="flex w-full items-center justify-between px-2 py-1.5 text-left text-xs transition-colors hover:bg-slate-50"
                >
                  <span className={hidden ? 'text-slate-400 line-through' : 'font-medium text-slate-700'}>
                    {layer.label}
                  </span>
                  {hidden ? (
                    <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-[#0F3D3E]" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Footer (Exact Figma ForgeFlow: Total Estimate + Primary Teal CTA) */}
      <div className="border-t border-slate-200 bg-white px-5 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Total Estimate
            </p>
            <p className="font-mono text-xl font-extrabold tracking-tight text-slate-900">
              {formatCurrencyBRL(summary.totalEstimateBRL)}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportForge}
              title="Exportar arquivo .forge"
              className="border border-slate-300 bg-white p-2.5 text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
            >
              <FileDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenErpQuote}
              className="bg-[#0F3D3E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B2F30]"
            >
              Gerar Orçamento
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
