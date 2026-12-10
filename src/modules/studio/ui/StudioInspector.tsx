import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  Lock,
  Maximize2,
  Move,
  Ruler,
  Scale,
  Sliders,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  CAD_MATERIAL_LIST,
  MATERIAL_CATEGORIES,
  METAL_PROFILE_LIST,
  computeElementMassKg,
  computeEngineeringSummary3D,
  type CadTemplateId,
  type MaterialCategory,
  type MetalProfileType,
  type SceneLayerId,
} from '@/engine';
import { useStudioStore } from '@/core/store/useStudioStore';
import { formatCurrencyBRL, formatLinearMeters, formatWeightKg } from '@/core/utils/formatters';

const TEMPLATES: { id: CadTemplateId; label: string }[] = [
  { id: 'pergola-arch', label: 'Pergolado 3D' },
  { id: 'stair-spine', label: 'Escada Blondel' },
  { id: 'room-studio', label: 'Sala / Ambiente' },
  { id: 'mezzanine-steel', label: 'Mezanino Viga I' },
  { id: 'furniture-shelf', label: 'Estante Industrial' },
  { id: 'g750-vanguard', label: 'Portão G-750' },
];

const LAYER_LABELS: { id: SceneLayerId; label: string }[] = [
  { id: 'frame', label: 'Estrutura Principal' },
  { id: 'slats', label: 'Brises / Barras' },
  { id: 'bracing', label: 'Reforços Estruturais' },
  { id: 'hardware', label: 'Trilho & Motor' },
  { id: 'custom', label: 'Peças Livres (Sketch)' },
];

interface StudioInspectorProps {
  onExportStl: () => void;
  onExportGlb: () => void;
  onExportDxf: () => void;
  onExportCsv: () => void;
  onOpenCutOptimizer: () => void;
  onOpenSheetNesting: () => void;
  onOpenBlueprint: () => void;
  onOpenForgeQuote: () => void;
}

export const StudioInspector: React.FC<StudioInspectorProps> = ({
  onExportStl,
  onExportGlb,
  onExportDxf,
  onExportCsv,
  onOpenCutOptimizer,
  onOpenSheetNesting,
  onOpenBlueprint,
  onOpenForgeQuote,
}) => {
  const [inspectorTab, setInspectorTab] = useState<'specs' | 'outliner'>('specs');
  const [matCategory, setMatCategory] = useState<MaterialCategory>('metals');
  const [arrayCount, setArrayCount] = useState(4);
  const [arraySpacingMm, setArraySpacingMm] = useState(150);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    selectedId,
    snapMm,
    setSelectedId,
    updateConfig,
    setTemplate,
    setMaterial,
    toggleLayerVisibility,
    duplicateSelectedElement,
    arraySelectedElement,
    mirrorSelectedElement,
    setElementMaterial,
    setElementProfile,
    toggleElementLock,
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
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white lg:w-[380px] lg:shrink-0">
      {/* Inspector Tab Switcher: Specifications (Figma) vs Outliner (SketchUp) */}
      <div className="grid shrink-0 grid-cols-2 border-b border-slate-200 bg-slate-50">
        <button
          type="button"
          onClick={() => setInspectorTab('specs')}
          className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
            inspectorTab === 'specs'
              ? 'border-[#0F3D3E] bg-white text-[#0F3D3E]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Specifications
        </button>
        <button
          type="button"
          onClick={() => setInspectorTab('outliner')}
          className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
            inspectorTab === 'outliner'
              ? 'border-[#0F3D3E] bg-white text-[#0F3D3E]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Outliner ({allElements.filter((e) => e.visible).length})
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {/* Selected Element Transform, Material & Duplicate Card (visible in both tabs) */}
        {selectedElement && (
          <section className="border border-[#0F3D3E]/35 bg-[#E6F0F0]/45 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0F3D3E]">
                  Peça Selecionada · {formatWeightKg(computeElementMassKg(selectedElement))}
                </p>
                <p className="truncate text-sm font-semibold text-slate-900">
                  {selectedElement.name}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={duplicateSelectedElement}
                  title="Duplicar como peça livre (Ctrl+D)"
                  className="border border-slate-300 bg-white p-1.5 text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                {!selectedElement.isParametric && (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleElementLock(selectedElement.id)}
                      title={selectedElement.locked ? 'Destravar peça' : 'Travar peça'}
                      className="border border-slate-300 bg-white p-1.5 text-slate-700 transition-colors hover:border-[#0F3D3E]"
                    >
                      {selectedElement.locked ? (
                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                      ) : (
                        <Unlock className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelectedElement}
                      title="Excluir peça (Del)"
                      className="border border-red-200 bg-white p-1.5 text-red-600 transition-colors hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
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
                Peça paramétrica. Clique em <strong>Duplicar (Ctrl+D)</strong> para cloná-la como peça livre e arrastar/extrudar direto no 3D!
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {/* Per-Element Material Override */}
                <div>
                  <span className="mb-1 block font-mono text-[10px] font-semibold uppercase text-slate-600">
                    Material & Perfil Estrutural
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {CAD_MATERIAL_LIST.filter((m) => m.category === matCategory).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setElementMaterial(selectedElement.id, m.id)}
                        className={`flex items-center justify-center gap-1 border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                          selectedElement.material === m.id
                            ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-400/50"
                          style={{ backgroundColor: m.colorHex }}
                        />
                        <span className="truncate">{m.shortLabel}</span>
                      </button>
                    ))}
                  </div>
                  <select
                    value={selectedElement.profileType ?? 'metalon-square'}
                    onChange={(e) =>
                      setElementProfile(selectedElement.id, e.target.value as MetalProfileType)
                    }
                    className="mt-1.5 w-full border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-slate-800 outline-none focus:border-[#0F3D3E]"
                  >
                    {METAL_PROFILE_LIST.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Array Linear & Mirror (SketchUp Pro power tools) */}
                <div className="border-t border-[#0F3D3E]/15 pt-2">
                  <span className="mb-1 block font-mono text-[10px] font-semibold uppercase text-slate-600">
                    Array Linear & Espelho
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={arrayCount}
                      onChange={(e) => setArrayCount(Math.max(1, Number(e.target.value) || 1))}
                      title="Quantidade de cópias"
                      className="w-12 border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px] font-semibold"
                    />
                    <span className="font-mono text-[10px] text-slate-500">×</span>
                    <input
                      type="number"
                      min={20}
                      step={10}
                      value={arraySpacingMm}
                      onChange={(e) =>
                        setArraySpacingMm(Math.max(20, Number(e.target.value) || 100))
                      }
                      title="Passo em mm"
                      className="w-16 border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px] font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => arraySelectedElement(arrayCount, 0, arraySpacingMm)}
                      className="flex-1 border border-[#0F3D3E] bg-[#0F3D3E] py-1 font-mono text-[10px] font-semibold text-white hover:bg-[#0B2F30]"
                    >
                      Array X
                    </button>
                    <button
                      type="button"
                      onClick={() => mirrorSelectedElement('x')}
                      title="Espelhar no eixo X"
                      className="border border-slate-300 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 hover:border-[#0F3D3E]"
                    >
                      Esp. X
                    </button>
                  </div>
                </div>

                {/* Precision Nudge */}
                <div>
                  <div className="mb-1 flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-slate-600">
                    <Move className="h-3 w-3" /> Mover Preciso (Snap {snapMm}mm)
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

                {/* Push/Pull Extrude */}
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

        {inspectorTab === 'specs' ? (
          <>
            {/* Template Selector */}
            <div className="border-b border-slate-200 pb-4">
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
                Specifications
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ajuste parâmetros físicos para massa estrutural e orçamento instantâneos.
              </p>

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

              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-slate-600">Base Material (PBR)</p>
                <div className="flex gap-1">
                  {MATERIAL_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setMatCategory(cat.id)}
                      className={`px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase transition-colors ${
                        matCategory === cat.id
                          ? 'bg-[#0F3D3E] text-white'
                          : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CAD_MATERIAL_LIST.filter((m) => m.category === matCategory).map((mat) => {
                  const active = config.material === mat.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => setMaterial(mat.id)}
                      className={`flex items-center gap-2 border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-slate-400/50"
                        style={{ backgroundColor: mat.colorHex }}
                      />
                      <span className="truncate">{mat.shortLabel}</span>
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
                  <span className="text-xs font-medium text-slate-700">
                    Incluir Automatizador G-750
                  </span>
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
          </>
        ) : (
          <>
            {/* Layers Visibility */}
            <section className="border border-slate-200 bg-white p-3.5">
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <Layers className="h-3.5 w-3.5 text-[#0F3D3E]" />
                Camadas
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
                      <span
                        className={
                          hidden ? 'text-slate-400 line-through' : 'font-medium text-slate-700'
                        }
                      >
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

            {/* Interactive Scene Outliner Tree */}
            <section className="border border-slate-200 bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <span>Peças na Cena</span>
                <span className="text-slate-400">{allElements.length}</span>
              </div>
              <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
                {allElements.map((el) => {
                  const active = selectedId === el.id;
                  return (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => setSelectedId(el.id)}
                      className={`flex w-full items-center justify-between gap-2 border px-2 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? 'border-[#0F3D3E] bg-[#E6F0F0] font-semibold text-[#0F3D3E]'
                          : 'border-transparent text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Box className="h-3 w-3 shrink-0 opacity-70" />
                        <span className="truncate">{el.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {formatWeightKg(computeElementMassKg(el))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>

      {/* Sticky Footer (Exact Figma ForgeFlow + 1D/2D Cut + Blueprint + GLB/STL/DXF/CSV) */}
      <div className="border-t border-slate-200 bg-white px-5 py-3.5">
        <div className="mb-2 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={onOpenCutOptimizer}
            className="border border-[#0F3D3E]/40 bg-[#E6F0F0] py-1.5 font-mono text-[10px] font-bold text-[#0F3D3E] transition-colors hover:bg-[#0F3D3E] hover:text-white"
          >
            Barras 1D
          </button>
          <button
            type="button"
            onClick={onOpenSheetNesting}
            className="border border-[#0F3D3E]/40 bg-[#E6F0F0] py-1.5 font-mono text-[10px] font-bold text-[#0F3D3E] transition-colors hover:bg-[#0F3D3E] hover:text-white"
          >
            Chapas 2D
          </button>
          <button
            type="button"
            onClick={onOpenBlueprint}
            className="border border-slate-300 bg-slate-50 py-1.5 font-mono text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            Prancha A4
          </button>
        </div>

        <div className="mb-2.5 grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={onExportGlb}
            title="Exportar glTF Binary (.glb) para AR / Blender"
            className="flex items-center justify-center gap-0.5 border border-slate-300 bg-white py-1 font-mono text-[10px] font-bold text-[#0F3D3E] transition-colors hover:border-[#0F3D3E]"
          >
            .GLB
          </button>
          <button
            type="button"
            onClick={onExportStl}
            className="flex items-center justify-center gap-0.5 border border-slate-300 bg-white py-1 font-mono text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            .STL
          </button>
          <button
            type="button"
            onClick={onExportDxf}
            className="flex items-center justify-center gap-0.5 border border-slate-300 bg-white py-1 font-mono text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            .DXF
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="flex items-center justify-center gap-0.5 border border-slate-300 bg-white py-1 font-mono text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            <FileSpreadsheet className="h-3 w-3" />
            .CSV
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Total Estimate
            </p>
            <p className="font-mono text-xl font-extrabold tracking-tight text-slate-900">
              {formatCurrencyBRL(summary.totalEstimateBRL)}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenForgeQuote}
            className="bg-[#0F3D3E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B2F30]"
          >
            Gerar Orçamento
          </button>
        </div>
      </div>
    </aside>
  );
};
