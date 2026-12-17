import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Box,
  Circle,
  Component,
  Copy,
  Crosshair,
  Cylinder,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Grid2x2,
  Group,
  ImagePlus,
  Layers,
  Lightbulb,
  Lock,
  PaintBucket,
  PanelRightClose,
  Plus,
  RotateCw,
  Ruler,
  Scale,
  Scissors,
  Search,
  ShieldCheck,
  Sliders,
  SquareDashed,
  Trash2,
  Triangle,
  Type,
  Ungroup,
  Unlock,
  Wind,
  X,
} from 'lucide-react';
import {
  ARCHITECTURAL_CATALOG,
  CAD_MATERIALS,
  CAD_MATERIAL_LIST,
  IFC_CLASS_LIST,
  MATERIAL_CATEGORIES,
  METAL_PROFILE_LIST,
  analyzeStructure,
  computeElementMassKg,
  computeEngineeringSummary3D,
  detectClashes3D,
  displayToMm,
  formatLength,
  getUnitStep,
  inferIfcClass,
  mmToDisplay,
  optimizeCutPlan,
  optimizeSheetNesting2D,
  type CatalogItemCategory,
  type IfcClassType,
  type MaterialCategory,
  type MetalProfileType,
  type SceneLayerId,
  type SupportCondition,
} from '@/engine';
import { useStudioStore } from '@/core/store/useStudioStore';
import { formatCurrencyBRL, formatLinearMeters, formatWeightKg } from '@/core/utils/formatters';
import { SmartColorPicker } from './SmartColorPicker';
import { InspectorAccordion } from './InspectorAccordion';

const LAYER_LABELS: { id: SceneLayerId; label: string }[] = [
  { id: 'frame', label: 'Estrutura Principal' },
  { id: 'slats', label: 'Brises / Painéis' },
  { id: 'bracing', label: 'Reforços & Vidros' },
  { id: 'hardware', label: 'Ferragens & Automação' },
  { id: 'custom', label: 'Peças Livres (Sketch)' },
];

interface StudioInspectorProps {
  onOpenCutOptimizer: () => void;
  onOpenSheetNesting: () => void;
  onOpenBlueprint: () => void;
  onOpenEngineeringReport: () => void;
  onOpenForgeQuote: () => void;
  onCollapse?: () => void;
}

export const StudioInspector: React.FC<StudioInspectorProps> = ({
  onOpenCutOptimizer,
  onOpenSheetNesting,
  onOpenBlueprint,
  onOpenEngineeringReport,
  onOpenForgeQuote,
  onCollapse,
}) => {
  const [tab, setTab] = useState<'design' | 'build' | 'parts' | 'engineering'>('design');
  const [matCategory, setMatCategory] = useState<MaterialCategory>('metals');
  const [catalogCategory, setCatalogCategory] = useState<CatalogItemCategory>('house');
  const [arrayCount, setArrayCount] = useState(5);
  const [arrayAxis, setArrayAxis] = useState<0 | 1 | 2>(0);
  const [arraySpacingMm, setArraySpacingMm] = useState(150);
  const [showText3dForm, setShowText3dForm] = useState(false);
  const [text3dDraft, setText3dDraft] = useState('FORGEOS');
  const [outlinerQuery, setOutlinerQuery] = useState('');
  const textureInputRef = useRef<HTMLInputElement | null>(null);
  const floorplanInputRef = useRef<HTMLInputElement | null>(null);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    hiddenElementIds,
    floorplanUnderlay,
    structuralLoads,
    showCenterOfGravity,
    activeTool,
    pendingCatalogPresetId,
    displayUnit,
    proEngineeringMode,
    activePaintColorHex,
    activePaintFinish,
    selectedId,
    selectedIds,
    setSelectedId,
    focusSelectedElement,
    updateStructuralLoads,
    toggleCenterOfGravity,
    setTemplate,
    groupSelectedElements,
    ungroupSelectedElements,
    alignSelectedElements,
    addArchitecturalLight,
    setActivePaint,
    setRenderMode,
    updateConfig,
    setMaterial,
    toggleLayerVisibility,
    addCatalogPreset,
    startCatalogPlacement,
    selectAllElements,
    clearAllElements,
    copySelectedElements,
    pasteClipboardElements,
    addPrimitiveShape,
    paintElement,
    setElementCustomTexture,
    clearElementCustomColor,
    alignSelectedToFloor,
    cutOpeningWithSelected,
    transformElement,
    duplicateSelectedElement,
    arraySelectedElement,
    radialArraySelectedElement,
    mirrorSelectedElement,
    setElementMaterial,
    setElementProfile,
    setElementIfcClass,
    setElementCallout,
    setElementBevel,
    runBooleanOp,
    duplicateAboveSelected,
    addText3DElement,
    addTerrainSandbox,
    sculptTerrain,
    addLatheShape,
    setFloorplanUnderlay,
    updateFloorplanUnderlay,
    clearFloorplanUnderlay,
    toggleElementLock,
    renameElement,
    deleteSelectedElement,
    offsetSelectedElement,
    makeComponentFromSelected,
    instantiateComponent,
    hideElement,
    toggleElementHidden,
  } = useStudioStore();

  const allElements = useMemo(
    () =>
      [...parametricElements, ...customElements].map((el) => ({
        ...el,
        visible: el.visible && !hiddenLayers[el.layer],
      })),
    [parametricElements, customElements, hiddenLayers],
  );

  const visibleElements = useMemo(() => allElements.filter((e) => e.visible), [allElements]);
  const summary = useMemo(() => computeEngineeringSummary3D(visibleElements), [visibleElements]);
  const cut1D = useMemo(() => optimizeCutPlan(visibleElements), [visibleElements]);
  const nest2D = useMemo(() => optimizeSheetNesting2D(visibleElements), [visibleElements]);
  const stress = useMemo(
    () => analyzeStructure(visibleElements, structuralLoads),
    [visibleElements, structuralLoads],
  );
  const clashes = useMemo(() => detectClashes3D(visibleElements), [visibleElements]);

  const selectedElement = useMemo(
    () => allElements.find((el) => el.id === selectedId) ?? null,
    [allElements, selectedId],
  );

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200/90 bg-white lg:w-[348px] lg:shrink-0">
      {/* Segmented Control Tabs + Collapse Toggle (Apple / Linear style) */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-100 px-3 py-2.5">
        <div
          className={`grid flex-1 rounded-xl bg-slate-100/90 p-1 ${
            proEngineeringMode ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {(
            proEngineeringMode
              ? ([
                  { id: 'design', label: 'Design' },
                  { id: 'build', label: 'Construir' },
                  { id: 'parts', label: 'Peças' },
                  { id: 'engineering', label: 'Eng.' },
                ] as const)
              : ([
                  { id: 'design', label: 'Design' },
                  { id: 'build', label: 'Catálogo' },
                  { id: 'parts', label: 'Peças' },
                ] as const)
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            title="Recolher Painel (Tab)"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {/* Paint Bucket Active Card */}
        {activeTool === 'paint' && (
          <section className="rounded-xl border border-[#0F3D3E]/30 bg-[#E6F0F0]/50 p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0F3D3E]">
              <PaintBucket className="h-4 w-4" />
              Balde de Tinta Ativo — Clique nas Peças 3D
            </div>
            <SmartColorPicker
              colorHex={activePaintColorHex}
              finish={activePaintFinish}
              onApply={(hex, finish) => setActivePaint(hex, finish)}
            />
          </section>
        )}

        {/* Multi-Selection Group & Alignment Card */}
        {selectedIds.length >= 2 && (
          <section className="space-y-2 rounded-xl border border-[#0F3D3E]/30 bg-[#E6F0F0]/70 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F3D3E]">
                {selectedIds.length} peças selecionadas
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    copySelectedElements();
                    pasteClipboardElements();
                  }}
                  title="Duplicar seleção inteira (Ctrl+C / Ctrl+V)"
                  className="rounded-lg border border-slate-300 bg-white p-1 text-slate-600 hover:border-[#0F3D3E]"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={groupSelectedElements}
                  title="Agrupar seleção (Ctrl+G)"
                  className="flex items-center gap-1 rounded-lg bg-[#0F3D3E] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#0B2F30]"
                >
                  <Group className="h-3.5 w-3.5" />
                  Agrupar
                </button>
                <button
                  type="button"
                  onClick={ungroupSelectedElements}
                  title="Desagrupar (Ctrl+Shift+G)"
                  className="rounded-lg border border-slate-300 bg-white p-1 text-slate-600 hover:border-[#0F3D3E]"
                >
                  <Ungroup className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  title={`Excluir todas as ${selectedIds.length} peças selecionadas (Delete)`}
                  className="rounded-lg border border-red-200 bg-red-50 p-1 text-red-600 hover:bg-red-600 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
              <button
                type="button"
                onClick={() => alignSelectedElements('center-x')}
                className="rounded-lg border border-slate-200 bg-white py-1 font-semibold text-slate-700 hover:border-[#0F3D3E]"
              >
                Alinhar X
              </button>
              <button
                type="button"
                onClick={() => alignSelectedElements('center-z')}
                className="rounded-lg border border-slate-200 bg-white py-1 font-semibold text-slate-700 hover:border-[#0F3D3E]"
              >
                Alinhar Z
              </button>
              <button
                type="button"
                onClick={() => alignSelectedElements('floor')}
                className="rounded-lg border border-slate-200 bg-white py-1 font-semibold text-slate-700 hover:border-[#0F3D3E]"
              >
                Piso Y=0
              </button>
              <button
                type="button"
                onClick={() => alignSelectedElements('stack-y')}
                className="rounded-lg border border-slate-200 bg-white py-1 font-semibold text-slate-700 hover:border-[#0F3D3E]"
              >
                Empilhar
              </button>
            </div>
            {/* Solid Tools 3D Booleans (when exactly 2 solids are selected) */}
            {selectedIds.length === 2 && (
              <div className="border-t border-[#0F3D3E]/15 pt-2">
                <p className="mb-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#0F3D3E]">
                  Solid Tools Booleanas 3D (A vs B)
                </p>
                <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
                  <button
                    type="button"
                    onClick={() => runBooleanOp('subtract')}
                    title="Subtrair Peça B da Peça A (Perfurar / Entalhar)"
                    className="rounded-lg border border-slate-300 bg-white py-1 font-semibold text-slate-800 hover:border-red-500 hover:text-red-600"
                  >
                    Subtrair
                  </button>
                  <button
                    type="button"
                    onClick={() => runBooleanOp('intersect')}
                    title="Manter apenas o volume onde A e B se cruzam"
                    className="rounded-lg border border-slate-300 bg-white py-1 font-semibold text-slate-800 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    Interseção
                  </button>
                  <button
                    type="button"
                    onClick={() => runBooleanOp('union')}
                    title="Fundir A e B em um único sólido"
                    className="rounded-lg bg-[#0F3D3E] py-1 font-semibold text-white hover:bg-[#0B2F30]"
                  >
                    Unir
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Selected Element Inspector — Clean Figma/Shapr3D Collapsible Accordions */}
        {selectedElement && (
          <section className="space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                    {formatWeightKg(computeElementMassKg(selectedElement))}
                  </span>
                  {selectedElement.componentId && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#0F3D3E]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#0F3D3E]">
                      <Component className="h-2.5 w-2.5" />
                      {allElements.filter((e) => e.componentId === selectedElement.componentId).length}×
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={selectedElement.name}
                  onChange={(e) => renameElement(selectedElement.id, e.target.value)}
                  className="mt-1 w-full rounded-md bg-transparent text-sm font-bold text-slate-900 outline-none focus:bg-white focus:px-1.5"
                />
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => cutOpeningWithSelected()}
                  title="Recortar vão (porta/janela) na parede que encosta nesta peça (CSG)"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 shadow-2xs transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Scissors className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={duplicateSelectedElement}
                  title="Duplicar (Ctrl+D)"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 shadow-2xs transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleElementLock(selectedElement.id)}
                  title={selectedElement.locked ? 'Destravar' : 'Travar'}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 shadow-2xs hover:border-[#0F3D3E]"
                >
                  {selectedElement.locked ? (
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => hideElement(selectedElement.id)}
                  title="Ocultar peça (H)"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 shadow-2xs hover:border-[#0F3D3E]"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  title="Excluir (Del)"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 shadow-2xs hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Sandbox Smoove Terrain Sculpting Controls (Contextual — only shown for Terrain) */}
            {selectedElement.shapeType === 'terrain' && (
              <div className="rounded-lg border border-slate-200 bg-white p-2">
                <p className="mb-1.5 font-mono text-[10px] font-bold uppercase text-slate-600">
                  Esculpir Terreno (Sandbox)
                </p>
                <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => sculptTerrain(selectedElement.id, 'hill', 280)}
                    className="rounded border border-slate-200 bg-slate-50 py-1 text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    + Colina
                  </button>
                  <button
                    type="button"
                    onClick={() => sculptTerrain(selectedElement.id, 'valley', 280)}
                    className="rounded border border-slate-200 bg-slate-50 py-1 text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    - Vale
                  </button>
                  <button
                    type="button"
                    onClick={() => sculptTerrain(selectedElement.id, 'flatten')}
                    className="rounded border border-slate-200 bg-slate-50 py-1 text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    Aplanar
                  </button>
                  <button
                    type="button"
                    onClick={() => sculptTerrain(selectedElement.id, 'random', 360)}
                    className="rounded border border-slate-200 bg-slate-50 py-1 text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    Orgânico
                  </button>
                </div>
              </div>
            )}

            {/* Direct Numeric Size (L / H / P in active displayUnit) — Always visible & clean */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Tamanho ({displayUnit})
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['L', 'H', 'P'] as const).map((label, axis) => (
                  <label
                    key={label}
                    className="flex items-center rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 focus-within:border-[#0F3D3E] focus-within:bg-white"
                  >
                    <span className="mr-1 font-mono text-[10px] font-bold text-slate-400">
                      {label}
                    </span>
                    <input
                      type="number"
                      min={mmToDisplay(10, displayUnit)}
                      step={getUnitStep(displayUnit)}
                      value={mmToDisplay(selectedElement.sizeMm[axis], displayUnit)}
                      onChange={(e) => {
                        const next: [number, number, number] = [...selectedElement.sizeMm];
                        next[axis] = Math.max(10, displayToMm(Number(e.target.value) || 0, displayUnit));
                        transformElement(selectedElement.id, { sizeMm: next });
                      }}
                      className="w-full bg-transparent font-mono text-xs font-semibold text-slate-900 outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Accordion 1: Posição, Giro & Chanfro (Collapsed by default for clean UX) */}
            <InspectorAccordion title="Posição, Giro & Chanfro" badge={displayUnit} defaultOpen={false}>

            {/* Direct Numeric Position (X / Y / Z in active displayUnit) + Align to Floor */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Posição ({displayUnit})
                </span>
                <button
                  type="button"
                  onClick={alignSelectedToFloor}
                  className="flex items-center gap-1 text-[10px] font-semibold text-[#0F3D3E] hover:underline"
                >
                  <ArrowDownToLine className="h-3 w-3" />
                  Piso
                </button>
                <button
                  type="button"
                  onClick={duplicateAboveSelected}
                  title="Duplicar apoiado exatamente no topo (Shift+D)"
                  className="ml-2 text-[10px] font-semibold text-indigo-700 hover:underline"
                >
                  + Acima (⇧D)
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['X', 'Y', 'Z'] as const).map((label, axis) => (
                  <label
                    key={label}
                    className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1 focus-within:border-[#0F3D3E]"
                  >
                    <span className="mr-1 font-mono text-[10px] font-bold text-slate-400">
                      {label}
                    </span>
                    <input
                      type="number"
                      step={getUnitStep(displayUnit)}
                      value={mmToDisplay(selectedElement.positionMm[axis], displayUnit)}
                      onChange={(e) => {
                        const next: [number, number, number] = [...selectedElement.positionMm];
                        next[axis] = displayToMm(Number(e.target.value) || 0, displayUnit);
                        transformElement(selectedElement.id, { positionMm: next });
                      }}
                      className="w-full bg-transparent font-mono text-xs font-semibold text-slate-900 outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Direct Numeric Rotation (degrees) + Quick +90° */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Rotação (°)
                </span>
                <div className="flex items-center gap-1">
                  {[15, 30, 45, 90].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => {
                        const next: [number, number, number] = [...selectedElement.rotationRad];
                        next[1] += (deg * Math.PI) / 180;
                        transformElement(selectedElement.id, { rotationRad: next });
                      }}
                      className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0F3D3E] hover:bg-[#0F3D3E] hover:text-white"
                    >
                      +{deg}°
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['RX', 'RY', 'RZ'] as const).map((label, axis) => (
                  <label
                    key={label}
                    className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1 focus-within:border-[#0F3D3E]"
                  >
                    <span className="mr-1 font-mono text-[10px] font-bold text-slate-400">
                      {label}
                    </span>
                    <input
                      type="number"
                      step={15}
                      value={Math.round((selectedElement.rotationRad[axis] * 180) / Math.PI)}
                      onChange={(e) => {
                        const deg = Number(e.target.value) || 0;
                        const next: [number, number, number] = [...selectedElement.rotationRad];
                        next[axis] = (deg * Math.PI) / 180;
                        transformElement(selectedElement.id, { rotationRad: next });
                      }}
                      className="w-full bg-transparent font-mono text-xs font-semibold text-slate-900 outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Shapr3D-Style Edge Bevel / Fillet Slider */}
            <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Chanfro / Arredondar (Bevel)
                </span>
                <span className="font-mono text-[10px] font-bold text-[#0F3D3E]">
                  {formatLength(selectedElement.bevelMm ?? 0, displayUnit)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                step={5}
                value={selectedElement.bevelMm ?? 0}
                onChange={(e) => setElementBevel(selectedElement.id, Number(e.target.value))}
                className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#0F3D3E]"
              />
            </div>
            </InspectorAccordion>

            {/* Accordion 2: Aparência, Cor & Material (Open by default — visual & friendly) */}
            <InspectorAccordion
              title="Cor & Material"
              badge={selectedElement.customTextureUrl ? 'Foto' : CAD_MATERIALS[selectedElement.material].shortLabel}
              defaultOpen
            >
              <SmartColorPicker
                colorHex={
                  selectedElement.customColorHex ?? CAD_MATERIALS[selectedElement.material].colorHex
                }
                finish={selectedElement.surfaceFinish ?? 'satin'}
                onApply={(hex, finish) => paintElement(selectedElement.id, hex, finish)}
                onResetTexture={
                  selectedElement.customColorHex
                    ? () => clearElementCustomColor(selectedElement.id)
                    : undefined
                }
              />

              {proEngineeringMode && (
                <select
                  value={selectedElement.profileType ?? 'metalon-square'}
                  onChange={(e) =>
                    setElementProfile(selectedElement.id, e.target.value as MetalProfileType)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#0F3D3E]"
                >
                  {METAL_PROFILE_LIST.map((p) => (
                    <option key={p.id} value={p.id}>
                      Perfil: {p.label}
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {CAD_MATERIAL_LIST.filter((m) => m.category === matCategory).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setElementMaterial(selectedElement.id, m.id)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-all ${
                      selectedElement.material === m.id && !selectedElement.customColorHex
                        ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: m.colorHex }}
                    />
                    <span className="truncate">{m.shortLabel}</span>
                  </button>
                ))}
              </div>

              <input
                ref={textureInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      setElementCustomTexture(selectedElement.id, reader.result, 1);
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => textureInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-slate-500" />
                  {selectedElement.customTextureUrl ? 'Trocar Foto / Textura' : 'Aplicar Foto / Textura'}
                </button>
                {selectedElement.customTextureUrl && (
                  <button
                    type="button"
                    onClick={() => setElementCustomTexture(selectedElement.id, undefined)}
                    title="Remover foto/textura"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-300 hover:text-red-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {selectedElement.customTextureUrl && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-500">Repetição</span>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={selectedElement.textureRepeat ?? 1}
                    onChange={(e) =>
                      setElementCustomTexture(
                        selectedElement.id,
                        selectedElement.customTextureUrl,
                        Number(e.target.value),
                      )
                    }
                    className="h-1 flex-1 accent-[#0F3D3E]"
                  />
                  <span className="font-mono text-[10px] font-bold text-[#0F3D3E]">
                    {selectedElement.textureRepeat ?? 1}×
                  </span>
                </div>
              )}
            </InspectorAccordion>

            {/* Accordion 3: Repetição, Ripado/Grade, Offset & Espelho */}
            <InspectorAccordion title="Repetir em Série / Ripado">
              <div className="mb-1.5 flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold text-slate-500">Eixo</span>
                <div className="grid flex-1 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5 font-mono text-[10px]">
                  {(
                    [
                      { axis: 0, label: 'X Larg.' },
                      { axis: 1, label: 'Y Alt.' },
                      { axis: 2, label: 'Z Prof.' },
                    ] as const
                  ).map((ax) => (
                    <button
                      key={ax.axis}
                      type="button"
                      onClick={() => setArrayAxis(ax.axis)}
                      className={`rounded-md py-1 font-bold transition-all ${
                        arrayAxis === ax.axis
                          ? 'bg-[#0F3D3E] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ax.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={arrayCount}
                  onChange={(e) => setArrayCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  title="Quantidade de cópias"
                  className="w-11 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs font-semibold"
                />
                <span className="text-xs text-slate-400">×</span>
                <input
                  type="number"
                  min={mmToDisplay(20, displayUnit)}
                  step={getUnitStep(displayUnit)}
                  value={mmToDisplay(arraySpacingMm, displayUnit)}
                  onChange={(e) =>
                    setArraySpacingMm(
                      Math.max(20, displayToMm(Number(e.target.value) || 0, displayUnit)),
                    )
                  }
                  title={`Espaçamento em ${displayUnit}`}
                  className="w-14 rounded-lg border border-slate-200 bg-white px-1.5 py-1 font-mono text-xs font-semibold"
                />
                <button
                  type="button"
                  onClick={() => arraySelectedElement(arrayCount, arrayAxis, arraySpacingMm)}
                  className="flex-1 rounded-lg bg-[#0F3D3E] py-1.5 text-[11px] font-semibold text-white hover:bg-[#0B2F30]"
                >
                  Gerar ({arrayCount})
                </button>
                <button
                  type="button"
                  onClick={() => radialArraySelectedElement(Math.max(3, arrayCount), 1400, 360)}
                  title="Criar Array Radial Circular 360°"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  Radial
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => arraySelectedElement(10, 0, 120)}
                  title="Criar grade de portão com 10 barras a cada 120mm no eixo X"
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1 font-mono text-[9px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  Grade 10×
                </button>
                <button
                  type="button"
                  onClick={() => arraySelectedElement(8, 0, 180)}
                  title="Criar painel ripado com 8 ripas a cada 180mm no eixo X"
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1 font-mono text-[9px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  Ripado 8×
                </button>
                <button
                  type="button"
                  onClick={() => arraySelectedElement(4, 1, 350)}
                  title="Empilhar 4 prateleiras/degraus a cada 350mm no eixo Y"
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1 font-mono text-[9px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  Níveis Y 4×
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => offsetSelectedElement(80)}
                  title="Criar borda interna paralela de 80mm (Atalho: O)"
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[10px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <SquareDashed className="h-3 w-3" />
                  Offset (O)
                </button>
                <button
                  type="button"
                  onClick={() => mirrorSelectedElement('x')}
                  className="rounded-lg border border-slate-200 bg-white py-1.5 text-[10px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  Espelhar X
                </button>
                <button
                  type="button"
                  onClick={() => mirrorSelectedElement('z')}
                  className="rounded-lg border border-slate-200 bg-white py-1.5 text-[10px] font-semibold text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  Espelhar Z
                </button>
              </div>
            </InspectorAccordion>

            {/* Accordion 4: BIM IFC 4, Componente & Anotação 3D */}
            <InspectorAccordion title="BIM & Componente" badge={inferIfcClass(selectedElement)}>
              <button
                type="button"
                onClick={() => {
                  if (selectedElement.componentId) {
                    instantiateComponent();
                  } else {
                    makeComponentFromSelected();
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
              >
                <Component className="h-3.5 w-3.5 text-[#0F3D3E]" />
                {selectedElement.componentId
                  ? 'Nova Instância Sincronizada'
                  : 'Transformar em Componente Instanciado'}
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={inferIfcClass(selectedElement)}
                  onChange={(e) =>
                    setElementIfcClass(selectedElement.id, e.target.value as IfcClassType)
                  }
                  title="Classificação BIM (IFC 4)"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 outline-none focus:border-[#0F3D3E]"
                >
                  {IFC_CLASS_LIST.map((ifc) => (
                    <option key={ifc.id} value={ifc.id}>
                      {ifc.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={selectedElement.calloutNote ?? ''}
                  onChange={(e) => setElementCallout(selectedElement.id, e.target.value)}
                  placeholder="Anotação 3D..."
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-800 outline-none focus:border-[#0F3D3E]"
                />
              </div>
            </InspectorAccordion>
          </section>
        )}

        {/* TAB 1: DESIGN */}
        {tab === 'design' && (
          <>
            {/* Dimensions Card */}
            <section className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-800">
                <Ruler className="h-3.5 w-3.5 text-[#0F3D3E]" />
                Dimensões Principais
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-medium text-slate-500">Largura</span>
                  <div className="mt-1 flex items-center rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 transition-all focus-within:border-[#0F3D3E] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0F3D3E]/15">
                    <input
                      type="number"
                      min={mmToDisplay(800, displayUnit)}
                      max={mmToDisplay(8000, displayUnit)}
                      step={getUnitStep(displayUnit)}
                      value={mmToDisplay(config.widthMm, displayUnit)}
                      onChange={(e) =>
                        updateConfig({
                          widthMm: Math.max(800, displayToMm(Number(e.target.value) || 0, displayUnit)),
                        })
                      }
                      className="w-full bg-transparent font-mono text-sm font-semibold text-slate-900 outline-none"
                    />
                    <span className="font-mono text-[11px] text-slate-400">{displayUnit}</span>
                  </div>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-slate-500">Altura</span>
                  <div className="mt-1 flex items-center rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 transition-all focus-within:border-[#0F3D3E] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0F3D3E]/15">
                    <input
                      type="number"
                      min={mmToDisplay(config.template === 'guardrail-nbr' ? 1100 : 900, displayUnit)}
                      max={mmToDisplay(4500, displayUnit)}
                      step={getUnitStep(displayUnit)}
                      value={mmToDisplay(config.heightMm, displayUnit)}
                      onChange={(e) =>
                        updateConfig({
                          heightMm: Math.max(900, displayToMm(Number(e.target.value) || 0, displayUnit)),
                        })
                      }
                      className="w-full bg-transparent font-mono text-sm font-semibold text-slate-900 outline-none"
                    />
                    <span className="font-mono text-[11px] text-slate-400">{displayUnit}</span>
                  </div>
                </label>
              </div>
            </section>

            {/* Universal PBR Material Library Card */}
            <section className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Sliders className="h-3.5 w-3.5 text-[#0F3D3E]" />
                  Material PBR
                </span>
                <div className="flex rounded-lg bg-slate-100 p-0.5">
                  {MATERIAL_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setMatCategory(cat.id)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-all ${
                        matCategory === cat.id
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {CAD_MATERIAL_LIST.filter((m) => m.category === matCategory).map((mat) => {
                  const active = config.material === mat.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => setMaterial(mat.id)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                        active
                          ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white shadow-sm'
                          : 'border-slate-200/90 bg-slate-50/50 text-slate-700 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-black/15 shadow-inner"
                        style={{ backgroundColor: mat.colorHex }}
                      />
                      <span className="truncate text-xs font-semibold">{mat.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Profile Wall Thickness */}
              <div className="mt-4 border-t border-slate-100 pt-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Espessura de Parede</span>
                  <span className="rounded-md bg-[#E6F0F0] px-2 py-0.5 font-mono text-xs font-bold text-[#0F3D3E]">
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
                  className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-[#0F3D3E]"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>1.5 mm (Leve)</span>
                  <span>5.0 mm (Pesado)</span>
                </div>
              </div>
            </section>

            {/* Estimated Mass Card (Figma ForgeFlow clean slate-blue card) */}
            <section className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-[#F1F6FA] to-[#E8F1F5] p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Scale className="h-3.5 w-3.5 text-[#0F3D3E]" />
                  Massa Estimada
                </span>
                <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {formatLinearMeters(summary.totalLinearMeters)}
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-extrabold tracking-tight text-slate-900">
                  {formatWeightKg(summary.estimatedMassKg).replace(' kg', '')}
                </span>
                <span className="font-mono text-sm font-semibold text-slate-500">kg</span>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: CONSTRUIR DO ZERO (TERRENO LIVRE + 10 FORMAS 3D + CATÁLOGO UNIVERSAL) */}
        {tab === 'build' && (
          <div className="space-y-3.5">
            {/* 1-Click Blank Canvas Sandbox + Terrain & Inline 3D Text */}
            <div className="space-y-1.5">
              {config.template !== 'blank-canvas' && (
                <button
                  type="button"
                  onClick={() => setTemplate('blank-canvas')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-left text-slate-800 transition-all hover:border-[#0F3D3E] hover:bg-[#0F3D3E] hover:text-white"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <Plus className="h-3.5 w-3.5" />
                    Terreno Livre (Começar do Zero)
                  </span>
                  <span className="font-mono text-[10px] opacity-70">Limpar</span>
                </button>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={addTerrainSandbox}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  + Terreno Sandbox
                </button>
                <button
                  type="button"
                  onClick={() => setShowText3dForm((v) => !v)}
                  className={`flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                    showText3dForm
                      ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E]'
                  }`}
                >
                  <Type className="h-3.5 w-3.5" />
                  Texto 3D
                </button>
              </div>
              {showText3dForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addText3DElement(text3dDraft);
                    setShowText3dForm(false);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5"
                >
                  <input
                    type="text"
                    value={text3dDraft}
                    onChange={(e) => setText3dDraft(e.target.value)}
                    placeholder="Texto da placa 3D..."
                    autoFocus
                    className="flex-1 bg-transparent px-2 text-xs font-medium text-slate-900 outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0F3D3E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B2F30]"
                  >
                    Criar
                  </button>
                </form>
              )}
            </div>

            {/* Freeform 3D Shapes (10 Clean Monochrome Primitives) */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Primitivas 3D
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('box')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Box className="h-3.5 w-3.5 text-slate-600" />
                  Bloco
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('cylinder')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Cylinder className="h-3.5 w-3.5 text-slate-600" />
                  Cilindro
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('arch')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <svg className="h-3.5 w-3.5 text-slate-600" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M2.5 13.5V7.5a5.5 5.5 0 0 1 11 0v6h-3v-5a2.5 2.5 0 0 0-5 0v5h-3Z" />
                  </svg>
                  Arco
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('stairs')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <svg className="h-3.5 w-3.5 text-slate-600" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M2 13h12V3h-3v3H8v3H5v4" />
                  </svg>
                  Escada
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('wedge')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Triangle className="h-3.5 w-3.5 text-slate-600" />
                  Telhado
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('cone')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Triangle className="h-3.5 w-3.5 fill-slate-200 text-slate-600" />
                  Cone
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('sphere')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Circle className="h-3.5 w-3.5 text-slate-600" />
                  Esfera
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('torus')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <svg className="h-3.5 w-3.5 text-slate-600" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <circle cx="8" cy="8" r="5.5" />
                    <circle cx="8" cy="8" r="2.2" />
                  </svg>
                  Anel
                </button>
                <button
                  type="button"
                  onClick={() => addPrimitiveShape('capsule')}
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <svg className="h-3.5 w-3.5 text-slate-600" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <rect x="4.5" y="2" width="7" height="12" rx="3.5" />
                  </svg>
                  Cápsula
                </button>
                <button
                  type="button"
                  onClick={addArchitecturalLight}
                  title="Adicionar Spot de Luz Quente 2700K (brilha no Modo Noite)"
                  className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-[10px] font-medium text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-slate-600" />
                  Spot
                </button>
              </div>
            </div>

            {/* Follow Me / 360° Lathe Revolution */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Revolução 3D (Follow Me / Torno)
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'vase', label: 'Vaso' },
                    { id: 'column', label: 'Coluna' },
                    { id: 'dome', label: 'Cúpula' },
                    { id: 'pedestal', label: 'Pedestal' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addLatheShape(item.id)}
                    className="rounded-xl border border-slate-200 bg-white py-1.5 text-[10px] font-semibold text-slate-700 transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Floorplan Underlay (Trace Walls on top of a real blueprint/sketch!) */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5">
              <input
                ref={floorplanInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      setFloorplanUnderlay({
                        dataUrl: reader.result,
                        widthMm: 10000,
                        depthMm: 8000,
                        opacity: 0.65,
                      });
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Planta Baixa no Piso
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => floorplanInputRef.current?.click()}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-[#0F3D3E] hover:border-[#0F3D3E]"
                  >
                    {floorplanUnderlay ? 'Trocar' : '+ Subir Planta'}
                  </button>
                  {floorplanUnderlay && (
                    <button
                      type="button"
                      onClick={clearFloorplanUnderlay}
                      title="Remover planta baixa"
                      className="rounded-lg border border-red-200 bg-white p-1 text-red-500 hover:bg-red-50"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
              {floorplanUnderlay && (
                <div className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1">
                      <span className="mr-1 font-mono text-[10px] font-bold text-slate-400">L</span>
                      <input
                        type="number"
                        step={getUnitStep(displayUnit)}
                        value={mmToDisplay(floorplanUnderlay.widthMm, displayUnit)}
                        onChange={(e) =>
                          updateFloorplanUnderlay({
                            widthMm: Math.max(
                              1000,
                              displayToMm(Number(e.target.value) || 0, displayUnit),
                            ),
                          })
                        }
                        className="w-full bg-transparent font-mono text-[11px] font-semibold outline-none"
                      />
                      <span className="font-mono text-[9px] text-slate-400">{displayUnit}</span>
                    </label>
                    <label className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1">
                      <span className="mr-1 font-mono text-[10px] font-bold text-slate-400">P</span>
                      <input
                        type="number"
                        step={getUnitStep(displayUnit)}
                        value={mmToDisplay(floorplanUnderlay.depthMm, displayUnit)}
                        onChange={(e) =>
                          updateFloorplanUnderlay({
                            depthMm: Math.max(
                              1000,
                              displayToMm(Number(e.target.value) || 0, displayUnit),
                            ),
                          })
                        }
                        className="w-full bg-transparent font-mono text-[11px] font-semibold outline-none"
                      />
                      <span className="font-mono text-[9px] text-slate-400">{displayUnit}</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-500">Opacidade</span>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={floorplanUnderlay.opacity}
                      onChange={(e) =>
                        updateFloorplanUnderlay({ opacity: Number(e.target.value) })
                      }
                      className="h-1 flex-1 accent-[#0F3D3E]"
                    />
                    <span className="font-mono text-[10px] font-bold text-[#0F3D3E]">
                      {Math.round(floorplanUnderlay.opacity * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'house', label: 'Casas' },
                  { id: 'furniture', label: 'Móveis' },
                  { id: 'outdoor', label: 'Externo' },
                  { id: 'decor', label: 'Decor' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCatalogCategory(cat.id)}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold transition-all ${
                    catalogCategory === cat.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Clique em qualquer item para <strong>posicionar direto com o mouse no 3D</strong>{' '}
              (<strong>Espaço</strong> gira 90°). Portas e janelas abrem <strong>furo vivo</strong> em paredes!
            </p>

            <div className="space-y-2">
              {ARCHITECTURAL_CATALOG.filter((item) => item.category === catalogCategory).map(
                (item) => {
                  const isPlacingThis =
                    activeTool === 'place' && pendingCatalogPresetId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                        isPlacingThis
                          ? 'border-[#0F3D3E] bg-[#E6F0F0]/60 shadow-xs'
                          : 'border-slate-200/90 bg-white hover:border-[#0F3D3E]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => startCatalogPlacement(item.id)}
                        className="min-w-0 flex-1 pr-2 text-left"
                      >
                        <p className="text-xs font-bold text-slate-900">{item.name}</p>
                        <p className="truncate text-[11px] text-slate-500">{item.description}</p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startCatalogPlacement(item.id)}
                          title="Posicionar com o mouse em qualquer piso ou parede"
                          className={`rounded-lg px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                            isPlacingThis
                              ? 'bg-[#0F3D3E] text-white'
                              : 'bg-[#E6F0F0] text-[#0F3D3E] hover:bg-[#0F3D3E] hover:text-white'
                          }`}
                        >
                          {isPlacingThis ? 'Ativo' : 'Colocar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => addCatalogPreset(item.id)}
                          title="Inserir direto no centro"
                          className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 font-mono text-[10px] font-bold text-slate-600 hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </div>
        )}

        {/* TAB 3: PEÇAS (OUTLINER + CAMADAS) */}
        {tab === 'parts' && (
          <>
            <section className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Layers className="h-3.5 w-3.5 text-[#0F3D3E]" />
                Camadas
              </p>
              <div className="space-y-0.5">
                {LAYER_LABELS.map((layer) => {
                  const hidden = hiddenLayers[layer.id];
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => toggleLayerVisibility(layer.id)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-slate-50"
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

            <section className="rounded-xl border border-slate-200/80 bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Árvore da Cena</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                  {allElements.length}
                </span>
              </div>
              {/* Quick Bulk Actions: Select All (Ctrl+A) & Clear Scene (Ctrl+Z undoable) */}
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => selectAllElements()}
                  disabled={allElements.length === 0}
                  title="Selecionar todas as peças visíveis (Ctrl+A)"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E] disabled:opacity-40"
                >
                  Selecionar Tudo (Ctrl+A)
                </button>
                <button
                  type="button"
                  onClick={() => clearAllElements()}
                  disabled={allElements.length === 0}
                  title="Apagar todas as peças e começar do zero (Ctrl+Z restaura)"
                  className="rounded-lg border border-red-200 bg-red-50/70 px-2 py-1 text-[10px] font-semibold text-red-600 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-40"
                >
                  Limpar Tudo
                </button>
              </div>
              {/* Figma-style Layer Filter Input */}
              <div className="mb-2 flex items-center rounded-lg border border-slate-200 bg-slate-50/80 px-2 py-1 focus-within:border-[#0F3D3E] focus-within:bg-white">
                <Search className="mr-1.5 h-3 w-3 text-slate-400" />
                <input
                  type="text"
                  value={outlinerQuery}
                  onChange={(e) => setOutlinerQuery(e.target.value)}
                  placeholder="Filtrar peças..."
                  className="w-full bg-transparent text-[11px] text-slate-800 outline-none placeholder:text-slate-400"
                />
                {outlinerQuery && (
                  <button
                    type="button"
                    onClick={() => setOutlinerQuery('')}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="max-h-[360px] space-y-1 overflow-y-auto pr-1">
                {allElements
                  .filter(
                    (el) =>
                      !outlinerQuery.trim() ||
                      el.name.toLowerCase().includes(outlinerQuery.trim().toLowerCase()),
                  )
                  .map((el) => {
                    const active = selectedId === el.id;
                    const isHidden = hiddenElementIds.includes(el.id);
                    return (
                      <div
                        key={el.id}
                        className={`group flex w-full items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs transition-all ${
                          active
                            ? 'bg-[#0F3D3E] font-semibold text-white shadow-xs'
                            : 'text-slate-700 hover:bg-slate-100/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(el.id)}
                          className={`flex min-w-0 flex-1 items-center gap-1.5 text-left ${
                            isHidden ? 'opacity-45 line-through' : ''
                          }`}
                        >
                          <Box className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{el.name}</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => toggleElementHidden(el.id)}
                            title={isHidden ? 'Mostrar peça' : 'Ocultar peça (H)'}
                            className={`rounded p-1 transition-colors ${
                              active
                                ? 'text-white/75 hover:bg-white/15 hover:text-white'
                                : isHidden
                                  ? 'text-slate-400 hover:text-slate-800'
                                  : 'text-slate-400 opacity-0 hover:text-slate-800 group-hover:opacity-100'
                            }`}
                          >
                            {isHidden ? (
                              <EyeOff className="h-3 w-3" />
                            ) : (
                              <Eye className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleElementLock(el.id)}
                            title={el.locked ? 'Destravar peça' : 'Travar peça'}
                            className={`rounded p-1 transition-colors ${
                              active
                                ? 'text-white/75 hover:bg-white/15 hover:text-white'
                                : el.locked
                                  ? 'text-amber-600'
                                  : 'text-slate-400 opacity-0 hover:text-slate-800 group-hover:opacity-100'
                            }`}
                          >
                            {el.locked ? (
                              <Lock className="h-3 w-3" />
                            ) : (
                              <Unlock className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          </>
        )}

        {/* TAB 4: ENGENHARIA PRO ABNT (NBR 8800 / 6120 / 6123 + CLASH DETECTION + MEMORIAL) */}
        {tab === 'engineering' && (
          <div className="space-y-3">
            {/* Structural Safety & Live Heatmap Card */}
            <button
              type="button"
              onClick={() => setRenderMode('stress')}
              className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-all hover:shadow-xs ${
                stress.overallStatus === 'critical'
                  ? 'border-red-200 bg-red-50/75 hover:border-red-400'
                  : stress.overallStatus === 'warning'
                    ? 'border-amber-200 bg-amber-50/75 hover:border-amber-400'
                    : 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-400'
              }`}
            >
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      stress.overallStatus === 'critical'
                        ? 'text-red-600'
                        : stress.overallStatus === 'warning'
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                    }`}
                  />
                  FEA Estrutural (NBR 8800)
                </p>
                <p className="mt-1 font-mono text-[10px] text-slate-700">
                  FS {stress.minSafetyFactor}× · Flecha {stress.maxDeflectionMm}mm · λ {stress.maxSlenderness}
                </p>
              </div>
              <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F3D3E] shadow-2xs">
                Heatmap 3D
              </span>
            </button>

            {/* Live Load & Wind Scenario Controls (NBR 6120 + NBR 6123) */}
            <section className="space-y-2.5 rounded-xl border border-slate-200/90 bg-white p-3.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                  <Wind className="h-3.5 w-3.5 text-[#0F3D3E]" />
                  Cargas (NBR 6120 / 6123)
                </span>
                <button
                  type="button"
                  onClick={toggleCenterOfGravity}
                  className={`flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                    showCenterOfGravity
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Crosshair className="h-3 w-3" />
                  CoG 3D
                </button>
              </div>

              {/* NBR 6120 Live Load Presets */}
              <div className="grid grid-cols-4 gap-1 font-mono text-[9.5px]">
                {[
                  { v: 50, label: 'Cobert.' },
                  { v: 150, label: 'Resid.' },
                  { v: 250, label: 'Comerc.' },
                  { v: 400, label: 'Industr.' },
                ].map((preset) => (
                  <button
                    key={preset.v}
                    type="button"
                    onClick={() => updateStructuralLoads({ liveLoadKgPerMeter: preset.v })}
                    className={`rounded-lg py-1 font-bold transition-all ${
                      structuralLoads.liveLoadKgPerMeter === preset.v
                        ? 'bg-[#0F3D3E] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* NBR 6123 Wind Speed V0 Slider */}
              <div>
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate-500">Vento V₀ (NBR 6123)</span>
                  <span className="font-bold text-[#0F3D3E]">
                    {structuralLoads.windSpeedMs} m/s · {stress.windPressurePa} Pa
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={55}
                  step={5}
                  value={structuralLoads.windSpeedMs}
                  onChange={(e) =>
                    updateStructuralLoads({ windSpeedMs: Number(e.target.value) })
                  }
                  className="mt-1 h-1.5 w-full accent-[#0F3D3E]"
                />
              </div>

              {/* Support Condition */}
              <select
                value={structuralLoads.supportCondition}
                onChange={(e) =>
                  updateStructuralLoads({
                    supportCondition: e.target.value as SupportCondition,
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-semibold text-slate-700 outline-none focus:border-[#0F3D3E]"
              >
                <option value="simply-supported">Apoio: Bi-apoiada (5wL⁴/384EI · K=1.0)</option>
                <option value="fixed-fixed">Apoio: Bi-engastada (wL⁴/384EI · K=0.65)</option>
                <option value="cantilever">Apoio: Em Balanço (wL⁴/8EI · K=2.0)</option>
              </select>

              {/* Global Statics & Foundation Reactions */}
              <div className="grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-2 font-mono text-[10px]">
                <div className="rounded-lg bg-slate-50 px-2 py-1.5">
                  <p className="text-[9px] text-slate-400">CARGA TOTAL</p>
                  <p className="font-bold text-slate-900">{stress.totalVerticalLoadKn} kN</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-2 py-1.5">
                  <p className="text-[9px] text-slate-400">REAÇÃO / APOIO ({stress.supportCount}×)</p>
                  <p className="font-bold text-[#0F3D3E]">{stress.avgSupportReactionKn} kN</p>
                </div>
              </div>
            </section>

            {/* 3D Clash Detection (Navisworks-style) */}
            <section className="rounded-xl border border-slate-200/90 bg-white p-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                  <AlertTriangle
                    className={`h-3.5 w-3.5 ${
                      clashes.hardCount > 0 ? 'text-red-500' : 'text-emerald-600'
                    }`}
                  />
                  Clash Detection 3D
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold ${
                    clashes.totalClashes === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {clashes.totalClashes === 0
                    ? '0 colisões'
                    : `${clashes.totalClashes} interferências`}
                </span>
              </div>
              {clashes.clashes.length > 0 && (
                <div className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                  {clashes.clashes.slice(0, 6).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(c.elementAId);
                        focusSelectedElement();
                      }}
                      className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-2 py-1 text-left text-[10px] hover:bg-amber-50"
                    >
                      <span className="truncate font-medium text-slate-700">
                        {c.elementAName} × {c.elementBName}
                      </span>
                      <span
                        className={`ml-1 shrink-0 font-mono text-[9px] font-bold ${
                          c.severity === 'hard' ? 'text-red-600' : 'text-amber-600'
                        }`}
                      >
                        {c.overlapVolumeCm3} cm³
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* ABNT Printable Memorial Card */}
            <button
              type="button"
              onClick={onOpenEngineeringReport}
              className="flex w-full items-center justify-between rounded-xl border border-[#0F3D3E]/30 bg-[#E6F0F0]/60 p-3.5 text-left transition-all hover:bg-[#0F3D3E] hover:text-white"
            >
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold">
                  <FileCheck2 className="h-4 w-4" />
                  Memorial de Cálculo ABNT (PDF A4)
                </p>
                <p className="mt-0.5 text-[10px] opacity-80">
                  Ix, Mmax, σ, Flambagem Euler, CoG e Colisões
                </p>
              </div>
              <span className="text-xs font-bold">Gerar →</span>
            </button>

            {/* 1D Bar Cut Optimizer Card */}
            <button
              type="button"
              onClick={onOpenCutOptimizer}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 text-left transition-all hover:border-[#0F3D3E] hover:shadow-xs"
            >
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Scissors className="h-4 w-4 text-[#0F3D3E]" />
                  Otimizador de Barras 1D (6m)
                </p>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  {cut1D.totalBarsRequired} barras · {cut1D.globalEfficiencyPct}% aproveitamento
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F3D3E]">Abrir →</span>
            </button>

            {/* 2D Sheet Nesting Card */}
            <button
              type="button"
              onClick={onOpenSheetNesting}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 text-left transition-all hover:border-[#0F3D3E] hover:shadow-xs"
            >
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Grid2x2 className="h-4 w-4 text-[#0F3D3E]" />
                  Otimizador de Chapas 2D
                </p>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  {nest2D.totalSheetsRequired} chapas · {nest2D.totalParts} painéis planos
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F3D3E]">Abrir →</span>
            </button>

            {/* A4 Technical Blueprint Card */}
            <button
              type="button"
              onClick={onOpenBlueprint}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 text-left transition-all hover:border-[#0F3D3E] hover:shadow-xs"
            >
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <FileText className="h-4 w-4 text-[#0F3D3E]" />
                  Prancha Técnica LayOut A4 (3 Vistas)
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Frontal, Planta Baixa & Lateral + Escala ABNT
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F3D3E]">Gerar →</span>
            </button>
          </div>
        )}
      </div>

      {/* Sticky Estimate Footer — only visible in Pro Engineering Mode (keeps Creative Studio clean!) */}
      {proEngineeringMode && (
        <div className="border-t border-slate-200/90 bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Estimativa Total</p>
              <p className="font-mono text-xl font-extrabold tracking-tight text-slate-900">
                {formatCurrencyBRL(summary.totalEstimateBRL)}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenForgeQuote}
              className="rounded-xl bg-[#0F3D3E] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#0B2F30] active:scale-[0.98]"
            >
              Gerar Orçamento
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
