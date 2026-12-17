import React, { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import {
  Box,
  Boxes,
  Briefcase,
  BrickWall,
  Camera,
  CheckCircle2,
  ChevronDown,
  Circle,
  Code2,
  Columns3,
  Download,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  HelpCircle,
  Link2,
  Maximize2,
  Moon,
  MousePointer2,
  Move,
  PaintBucket,
  PanelRightOpen,
  Pencil,
  Pentagon,
  Pipette,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  ScanLine,
  Search,
  SlidersHorizontal,
  Spline,
  Square,
  Sun,
  Sunset,
  Undo2,
  Upload,
  Waves,
} from 'lucide-react';
import {
  DISPLAY_UNITS,
  METAL_PROFILE_LIST,
  SHOWROOM_TEMPLATES,
  computeEngineeringSummary3D,
  encodeSceneToHash,
  exportBimReportCsv,
  exportCutListCsv,
  exportElementsToDxf,
  exportElementsToObj,
  exportElementsToStl,
  exportObject3DToGlb,
  formatLength,
  type MetalProfileType,
} from '@/engine';
import { formatCurrencyBRL } from '@/core/utils/formatters';
import { useStudioStore, type StudioTool } from '@/core/store/useStudioStore';
import { Viewport3D } from './Viewport3D';
import { StudioInspector } from './StudioInspector';
import { CutOptimizerModal } from './CutOptimizerModal';
import { SheetNestingModal } from './SheetNestingModal';
import { TechnicalBlueprintModal } from './TechnicalBlueprintModal';
import { ShowroomModal } from './ShowroomModal';
import { CommandPalette } from './CommandPalette';
import { ProjectsHubModal } from './ProjectsHubModal';
import { ForgeQuoteModal } from './ForgeQuoteModal';
import { ShortcutsModal } from './ShortcutsModal';
import { ForgeScriptModal } from './ForgeScriptModal';
import { WelcomeQuickStart } from './WelcomeQuickStart';
import { EngineeringReportModal } from './EngineeringReportModal';

function triggerDownload(content: string | Blob, filename: string, mime = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface FloatingToolButtonProps {
  active?: boolean;
  label: string;
  shortcut?: string;
  onClick: () => void;
  children: React.ReactNode;
}

const FloatingToolButton: React.FC<FloatingToolButtonProps> = ({
  active,
  label,
  shortcut,
  onClick,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    title={shortcut ? `${label} (${shortcut})` : label}
    className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
      active
        ? 'bg-[#0F3D3E] text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`}
  >
    {children}
    {/* Crisp Tooltip Pill on Hover */}
    <span className="pointer-events-none absolute left-13 z-30 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 lg:flex lg:items-center lg:gap-1.5">
      <span>{label}</span>
      {shortcut && (
        <kbd className="rounded bg-white/15 px-1 font-mono text-[10px] text-white/90">
          {shortcut}
        </kbd>
      )}
    </span>
  </button>
);

export const CadStudioWorkspace: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const model3DInputRef = useRef<HTMLInputElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const sceneGroupRef = useRef<THREE.Group | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [openFlyout, setOpenFlyout] = useState<'draw' | 'transform' | 'paint' | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [cutOptimizerOpen, setCutOptimizerOpen] = useState(false);
  const [sheetNestingOpen, setSheetNestingOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [showroomOpen, setShowroomOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [projectsHubOpen, setProjectsHubOpen] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [scriptModalOpen, setScriptModalOpen] = useState(false);
  const [engineeringReportOpen, setEngineeringReportOpen] = useState(false);
  const [quoteThumbnail, setQuoteThumbnail] = useState<string | undefined>(undefined);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    activeTool,
    drawStartPointMm,
    activeProfileType,
    snapMm,
    projectTitle,
    displayUnit,
    structuralLoads,
    lightingMood,
    cinemaMode,
    clientPresentationMode,
    selectedId,
    past,
    future,
    setTool,
    setDrawStartPoint,
    setActiveBuilderSlot,
    rotateBuilderGhost90,
    selectAllElements,
    copySelectedElements,
    pasteClipboardElements,
    setLightingMood,
    setClientPresentationMode,
    setActiveProfileType,
    setSelectedId,
    setDisplayUnit,
    groupSelectedElements,
    ungroupSelectedElements,
    focusSelectedElement,
    zoomExtents,
    hideElement,
    unhideAllElements,
    offsetSelectedElement,
    addImportedModel,
    setSnapMm,
    setProjectTitle,
    setTemplate,
    toggleCinemaMode,
    runCopilotPrompt,
    addFreeformElement,
    duplicateSelectedElement,
    duplicateAboveSelected,
    deleteSelectedElement,
    resetScene,
    undo,
    redo,
    exportForgeJson,
    importForgeJson,
    setSurfaceMode,
    proEngineeringMode,
    toggleProEngineeringMode,
  } = useStudioStore();

  const currentTemplateName =
    SHOWROOM_TEMPLATES.find((t) => t.id === config.template)?.name ?? config.modelCode;

  const flashToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Global SketchUp / Figma / Minecraft-Builder Keyboard Shortcuts + Smart Escape (Anti-Bug Guarded)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      if (clientPresentationMode) {
        if (e.key === 'Escape') {
          setClientPresentationMode(false);
        }
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        setInspectorOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        if (cinemaMode) {
          toggleCinemaMode();
        } else if (drawStartPointMm) {
          setDrawStartPoint(null);
        } else if (activeTool !== 'select') {
          setTool('select');
        } else {
          setSelectedId(null);
        }
        return;
      }

      if (activeTool === 'place' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === ' ') {
          e.preventDefault();
          rotateBuilderGhost90();
          return;
        }
        if (/^[1-9]$/.test(e.key)) {
          e.preventDefault();
          setActiveBuilderSlot(Number(e.key) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && key === 'k') {
        e.preventDefault();
        setCopilotOpen((prev) => !prev);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'a') {
        e.preventDefault();
        const count = selectAllElements();
        flashToast(
          count > 0
            ? `${count} peça${count > 1 ? 's' : ''} selecionada${count > 1 ? 's' : ''} · Delete apaga todas`
            : 'Cena vazia',
        );
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'c') {
        e.preventDefault();
        const copied = copySelectedElements();
        if (copied > 0) flashToast(`${copied} peça${copied > 1 ? 's' : ''} copiada${copied > 1 ? 's' : ''} (Ctrl+C)`);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'v') {
        e.preventDefault();
        const pasted = pasteClipboardElements();
        if (pasted > 0) flashToast(`${pasted} peça${pasted > 1 ? 's' : ''} colada${pasted > 1 ? 's' : ''} (Ctrl+V)`);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'd') {
        e.preventDefault();
        duplicateSelectedElement();
        flashToast('Peça duplicada como elemento livre');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          ungroupSelectedElements();
          flashToast('Grupo desfeito');
        } else {
          groupSelectedElements();
          flashToast('Peças agrupadas (Ctrl+G)');
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const toolMap: Record<string, StudioTool> = {
        v: 'select',
        e: 'place',
        l: 'draw',
        w: 'wall',
        r: 'rect',
        c: 'circle',
        a: 'arc',
        u: 'sweep',
        g: 'polygon',
        k: 'paint',
        i: 'eyedropper',
        m: 'move',
        p: 'extrude',
        s: 'extrude',
        q: 'rotate',
        t: 'measure',
      };
      if (e.key === '?') {
        setShortcutsOpen((prev) => !prev);
      } else if (e.shiftKey && key === 'z') {
        e.preventDefault();
        zoomExtents();
        flashToast('Enquadrado toda a cena (Shift+Z)');
      } else if (e.shiftKey && key === 'h') {
        e.preventDefault();
        unhideAllElements();
        flashToast('Peças ocultas restauradas');
      } else if (key === 'h') {
        if (selectedId) {
          hideElement(selectedId);
          flashToast('Peça ocultada · Shift+H mostra');
        }
      } else if (key === 'f') {
        if (selectedId) {
          focusSelectedElement();
          flashToast('Câmera focada na peça (F)');
        }
      } else if (e.shiftKey && key === 'd') {
        e.preventDefault();
        if (selectedId) {
          duplicateAboveSelected();
          flashToast('Peça duplicada exatamente no topo (Shift+D)');
        }
      } else if (key === 'o') {
        if (selectedId) {
          offsetSelectedElement(80);
          flashToast('Offset 80 mm criado (O)');
        }
      } else if (toolMap[key]) {
        setTool(toolMap[key]);
      } else if (key === 'b') {
        addFreeformElement('beam');
        flashToast('Perfil estrutural adicionado');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelectedElement();
        flashToast('Seleção removida · Ctrl+Z desfaz');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cinemaMode,
    clientPresentationMode,
    activeTool,
    drawStartPointMm,
    selectedId,
    toggleCinemaMode,
    setClientPresentationMode,
    setTool,
    setDrawStartPoint,
    setActiveBuilderSlot,
    rotateBuilderGhost90,
    selectAllElements,
    copySelectedElements,
    pasteClipboardElements,
    setSelectedId,
    undo,
    redo,
    duplicateSelectedElement,
    deleteSelectedElement,
    addFreeformElement,
    groupSelectedElements,
    ungroupSelectedElements,
    focusSelectedElement,
    zoomExtents,
    hideElement,
    unhideAllElements,
    offsetSelectedElement,
    duplicateAboveSelected,
  ]);

  const getVisibleElements = () =>
    [...parametricElements, ...customElements].filter(
      (el) => el.visible && !hiddenLayers[el.layer],
    );

  const captureThumbnail = (): string | undefined => {
    const canvas = viewportContainerRef.current?.querySelector('canvas');
    if (!canvas) return undefined;
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return undefined;
    }
  };

  const handleExportForge = () => {
    triggerDownload(
      exportForgeJson(),
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.forge`,
      'application/json',
    );
    setExportMenuOpen(false);
    flashToast('Projeto salvo (.forge)');
  };

  const handleExportStl = () => {
    triggerDownload(
      exportElementsToStl(getVisibleElements(), config.modelCode),
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.stl`,
      'model/stl',
    );
    setExportMenuOpen(false);
    flashToast('Malha 3D exportada (.stl em mm)');
  };

  const handleExportGlb = async () => {
    setExportMenuOpen(false);
    if (!sceneGroupRef.current) return;
    try {
      const blob = await exportObject3DToGlb(sceneGroupRef.current);
      triggerDownload(
        blob,
        `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.glb`,
      );
      flashToast('Modelo 3D binário exportado (.glb para AR/Blender)');
    } catch {
      flashToast('Não foi possível exportar o .GLB');
    }
  };

  const handleExportDxf = () => {
    triggerDownload(
      exportElementsToDxf(getVisibleElements()),
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.dxf`,
      'application/dxf',
    );
    setExportMenuOpen(false);
    flashToast('Desenho AutoCAD exportado (.dxf)');
  };

  const handleExportCsv = () => {
    triggerDownload(
      exportCutListCsv(getVisibleElements()),
      `forgeos-lista-corte-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.csv`,
      'text/csv;charset=utf-8',
    );
    setExportMenuOpen(false);
    flashToast('Lista de Corte exportada (.csv)');
  };

  const handleExportObj = () => {
    triggerDownload(
      exportElementsToObj(getVisibleElements(), config.modelCode),
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.obj`,
      'text/plain',
    );
    setExportMenuOpen(false);
    flashToast('Modelo Wavefront exportado (.obj)');
  };

  const handleExportBimCsv = () => {
    triggerDownload(
      exportBimReportCsv(getVisibleElements()),
      `forgeos-bim-ifc4-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.csv`,
      'text/csv;charset=utf-8',
    );
    setExportMenuOpen(false);
    flashToast('Relatório BIM IFC 4 exportado (.csv)');
  };

  const handleCopyShareLink = async (asClientPresentation = false) => {
    setExportMenuOpen(false);
    try {
      const hash = encodeSceneToHash(config, customElements);
      const query = asClientPresentation ? '?mode=client' : '';
      const shareUrl = `${window.location.origin}${window.location.pathname}${query}${hash}`;
      if (!asClientPresentation) {
        window.history.replaceState(null, '', hash);
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        flashToast(
          asClientPresentation
            ? 'Link de Apresentação (Cliente) copiado! Envie no WhatsApp.'
            : 'Link 3D copiado! Cole no WhatsApp ou navegador.',
        );
      } else {
        flashToast('URL atualizada com a cena 3D!');
      }
    } catch {
      flashToast('Não foi possível gerar o link compartilhável.');
    }
  };

  const handleApproveViaWhatsApp = () => {
    const visible = getVisibleElements();
    const summary = computeEngineeringSummary3D(visible);
    const msg = [
      `Olá! Acabei de revisar o projeto 3D *${config.modelCode}* no ForgeOS e gostaria de aprovar o orçamento.`,
      `• Dimensões: ${formatLength(config.widthMm, displayUnit)} × ${formatLength(config.heightMm, displayUnit)}`,
      `• Peças: ${summary.elementCount} · Massa: ${summary.estimatedMassKg.toFixed(1)} kg`,
      `• Estimativa: ${formatCurrencyBRL(summary.totalEstimateBRL)}`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleSnapshotPng = () => {
    setExportMenuOpen(false);
    const dataUrl = captureThumbnail();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `forgeos-render-${Date.now()}.png`;
    link.click();
    flashToast('Render PNG salvo!');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importForgeJson(String(reader.result ?? ''));
      flashToast(ok ? 'Projeto .forge carregado!' : 'Arquivo .forge inválido');
    };
    reader.readAsText(file);
    e.target.value = '';
    setExportMenuOpen(false);
  };

  const handleImport3DModel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    const url = URL.createObjectURL(file);
    if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      addImportedModel(file.name, 'glb', url);
      flashToast(`Modelo 3D "${file.name}" importado!`);
    } else if (lower.endsWith('.stl')) {
      addImportedModel(file.name, 'stl', url);
      flashToast(`Malha STL "${file.name}" importada!`);
    }
    e.target.value = '';
    setExportMenuOpen(false);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F8FAFC] text-slate-900">
      {/* Ultra-Clean Linear / Figma Top Bar (54px) */}
      {!cinemaMode && !clientPresentationMode && (
        <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-md">
          {/* Left: Brand + Model Switcher (opens Showroom) + Projects Hub */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 pr-1">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F3D3E] font-mono text-xs font-bold text-white shadow-xs">
                F
              </div>
              <span className="hidden font-display text-base font-extrabold tracking-tight text-slate-900 sm:inline">
                ForgeOS
              </span>
            </div>

            <span className="hidden h-5 w-px bg-slate-200 sm:block" />

            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              aria-label="Nome do projeto"
              title="Clique para renomear seu projeto"
              className="hidden w-36 rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs font-bold text-slate-800 outline-none transition-colors hover:border-slate-200 focus:border-[#0F3D3E] focus:bg-white xl:block"
            />

            <button
              type="button"
              onClick={() => setShowroomOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-all hover:border-slate-300 hover:bg-white hover:shadow-2xs"
            >
              <span className="max-w-[130px] truncate">{currentTemplateName}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => setProjectsHubOpen(true)}
              title="Salvar ou abrir Meus Projetos (IndexedDB)"
              className="flex items-center gap-1.5 rounded-xl border border-[#0F3D3E]/25 bg-[#E6F0F0]/70 px-2.5 py-1.5 text-xs font-semibold text-[#0F3D3E] transition-all hover:bg-[#0F3D3E] hover:text-white"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Salvar</span>
            </button>
          </div>

          {/* Center: Clean Figma/Linear Command Search Bar */}
          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="hidden max-w-md flex-1 items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-2 text-xs text-slate-500 transition-all hover:border-slate-300 hover:bg-white hover:shadow-2xs md:flex"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span>Comandos rápidos ou criar peça (ex: &quot;escada 3m&quot;)...</span>
            </span>
            <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
              Ctrl K
            </kbd>
          </button>

          {/* Right: Undo/Redo + Export Popover + ERP Switch */}
          <div className="flex items-center gap-1.5">
            <div className="hidden items-center rounded-xl border border-slate-200/80 bg-slate-50/60 p-0.5 sm:flex">
              <button
                type="button"
                onClick={undo}
                disabled={past.length === 0}
                title="Desfazer (Ctrl+Z)"
                className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={future.length === 0}
                title="Refazer (Ctrl+Y)"
                className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-30"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Clean Export Dropdown Popover (replaces 7 noisy buttons!) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#0F3D3E]" />
                <span>Exportar</span>
                <ChevronDown className="h-3 w-3 text-slate-400" />
              </button>

              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-11 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <p className="px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      CAD & 3D
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleExportGlb()}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span>Modelo 3D / AR</span>
                      <span className="font-mono text-[10px] font-bold text-[#0F3D3E]">.GLB</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportStl}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span>Impressão 3D / SketchUp</span>
                      <span className="font-mono text-[10px] text-slate-500">.STL</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportObj}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span>Wavefront 3D (Blender/CAD)</span>
                      <span className="font-mono text-[10px] text-slate-500">.OBJ</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportDxf}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span>AutoCAD 2D (mm)</span>
                      <span className="font-mono text-[10px] text-slate-500">.DXF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportBimCsv}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span>Relatório BIM (IFC 4)</span>
                      <span className="font-mono text-[10px] text-slate-500">.CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span className="flex items-center gap-1.5">
                        <FileSpreadsheet className="h-3.5 w-3.5 text-slate-400" />
                        Lista de Corte Excel
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">.CSV</span>
                    </button>

                    <div className="my-1 h-px bg-slate-100" />
                    <p className="px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Imagem & Projeto
                    </p>
                    <button
                      type="button"
                      onClick={handleSnapshotPng}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Camera className="h-3.5 w-3.5 text-slate-400" />
                      Capturar Render PNG
                    </button>
                    <button
                      type="button"
                      onClick={handleExportForge}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5 text-slate-400" />
                      Salvar arquivo .forge
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Upload className="h-3.5 w-3.5 text-slate-400" />
                      Importar arquivo .forge
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Link2 className="h-3.5 w-3.5 text-slate-400" />
                      Copiar Link 3D (Editor)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(true)}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#0F3D3E] hover:bg-[#E6F0F0]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#0F3D3E]" />
                      Link de Apresentação (Cliente)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        setClientPresentationMode(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                      Pré-visualizar Modo Cliente
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        setScriptModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Code2 className="h-3.5 w-3.5 text-slate-400" />
                      ForgeScript API (Plugins JS)
                    </button>
                    <button
                      type="button"
                      onClick={() => model3DInputRef.current?.click()}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Box className="h-3.5 w-3.5 text-slate-400" />
                      Importar 3D (.GLB / .STL)
                    </button>
                  </div>
                </>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".forge,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <input
              ref={model3DInputRef}
              type="file"
              accept=".glb,.gltf,.stl"
              onChange={handleImport3DModel}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Atalhos de Teclado (?)"
              className="hidden h-8 w-8 items-center justify-center rounded-xl border border-transparent text-slate-500 transition-all hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900 sm:flex"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleProEngineeringMode}
              title="Alternar Modo Estúdio Limpo ↔ Modo Engenharia / Orçamento (Pro)"
              className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all lg:flex ${
                proEngineeringMode
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-slate-200/80 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{proEngineeringMode ? 'Pro Ativo' : 'Modo Pro'}</span>
            </button>

            {proEngineeringMode && (
              <button
                type="button"
                onClick={() => setSurfaceMode('erp')}
                title="Abrir Modo Oficina (ERP Opcional)"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-all hover:border-slate-300 hover:bg-white hover:text-slate-900 lg:flex"
              >
                <Briefcase className="h-3.5 w-3.5" />
                <span>Oficina</span>
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Studio Area: Full-Bleed 3D Canvas + Floating Left Tool Rail + Clean Right Inspector */}
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Center 3D Viewport */}
        <main className="relative min-h-[420px] flex-1">
          {/* Sleek Floating Toast Notification */}
          {toast && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-full bg-slate-900/92 px-4 py-1.5 text-xs font-medium text-white shadow-xl backdrop-blur-md">
              {toast}
            </div>
          )}

          {/* Compact 7-Group Left Tool Rail with Figma/Shapr3D Flyouts (Fits 13" laptops effortlessly) */}
          {!cinemaMode && !clientPresentationMode && (
            <nav
              aria-label="Ferramentas CAD"
              onMouseLeave={() => setOpenFlyout(null)}
              className="absolute left-4 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md lg:flex"
            >
              {/* 1. Select */}
              <FloatingToolButton
                active={activeTool === 'select'}
                label="Selecionar"
                shortcut="V"
                onClick={() => {
                  setTool('select');
                  setOpenFlyout(null);
                }}
              >
                <MousePointer2 className="h-4 w-4" />
              </FloatingToolButton>

              {/* 1b. Minecraft-Style Free Block Builder (Face-Snap + Hotbar 1-9) */}
              <FloatingToolButton
                active={activeTool === 'place'}
                label="Construir Blocos (Face-Snap)"
                shortcut="E"
                onClick={() => {
                  setTool(activeTool === 'place' ? 'select' : 'place');
                  setOpenFlyout(null);
                }}
              >
                <Boxes className="h-4 w-4" />
              </FloatingToolButton>

              {/* 2. Draw Group Flyout (Wall, Profile, Rect, Circle, Arc, Sweep, Polygon) */}
              <div
                className="relative"
                onMouseEnter={() => setOpenFlyout('draw')}
              >
                <button
                  type="button"
                  onClick={() => setOpenFlyout((v) => (v === 'draw' ? null : 'draw'))}
                  title="Ferramentas de Desenho (W / L / R / C / A / U / G)"
                  className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                    ['wall', 'draw', 'rect', 'circle', 'arc', 'sweep', 'polygon'].includes(activeTool)
                      ? 'bg-[#0F3D3E] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {activeTool === 'wall' ? (
                    <BrickWall className="h-4 w-4" />
                  ) : activeTool === 'rect' ? (
                    <Square className="h-4 w-4" />
                  ) : activeTool === 'circle' ? (
                    <Circle className="h-4 w-4" />
                  ) : activeTool === 'arc' ? (
                    <Waves className="h-4 w-4" />
                  ) : activeTool === 'sweep' ? (
                    <Spline className="h-4 w-4" />
                  ) : activeTool === 'polygon' ? (
                    <Pentagon className="h-4 w-4" />
                  ) : (
                    <Pencil className="h-4 w-4" />
                  )}
                  <span className="absolute bottom-1 right-1 h-1 w-1 rounded-full bg-current opacity-60" />
                </button>
                {openFlyout === 'draw' && (
                  <div className="absolute left-11 top-0 z-30 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <p className="px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Desenhar no 3D
                    </p>
                    {(
                      [
                        { id: 'wall', label: 'Parede 3D', key: 'W', icon: <BrickWall className="h-3.5 w-3.5" /> },
                        { id: 'draw', label: 'Perfil Metálico', key: 'L', icon: <Pencil className="h-3.5 w-3.5" /> },
                        { id: 'rect', label: 'Retângulo / Laje', key: 'R', icon: <Square className="h-3.5 w-3.5" /> },
                        { id: 'circle', label: 'Círculo / Cilindro', key: 'C', icon: <Circle className="h-3.5 w-3.5" /> },
                        { id: 'arc', label: 'Parede Curva / Arco', key: 'A', icon: <Waves className="h-3.5 w-3.5" /> },
                        { id: 'sweep', label: 'Follow Me / Tubo', key: 'U', icon: <Spline className="h-3.5 w-3.5" /> },
                        { id: 'polygon', label: 'Polígono 2D → 3D', key: 'G', icon: <Pentagon className="h-3.5 w-3.5" /> },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTool(item.id);
                          setOpenFlyout(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          activeTool === item.id
                            ? 'bg-[#0F3D3E] text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {item.icon}
                          {item.label}
                        </span>
                        <kbd className="font-mono text-[10px] opacity-70">{item.key}</kbd>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Transform Group Flyout (Move, Push/Pull, Rotate) */}
              <div
                className="relative"
                onMouseEnter={() => setOpenFlyout('transform')}
              >
                <button
                  type="button"
                  onClick={() => setOpenFlyout((v) => (v === 'transform' ? null : 'transform'))}
                  title="Transformar (M / P / Q)"
                  className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                    ['move', 'extrude', 'rotate'].includes(activeTool)
                      ? 'bg-[#0F3D3E] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {activeTool === 'extrude' ? (
                    <Maximize2 className="h-4 w-4" />
                  ) : activeTool === 'rotate' ? (
                    <RotateCw className="h-4 w-4" />
                  ) : (
                    <Move className="h-4 w-4" />
                  )}
                  <span className="absolute bottom-1 right-1 h-1 w-1 rounded-full bg-current opacity-60" />
                </button>
                {openFlyout === 'transform' && (
                  <div className="absolute left-11 top-0 z-30 w-48 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <p className="px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Transformar
                    </p>
                    {(
                      [
                        { id: 'move', label: 'Mover (Gizmo)', key: 'M', icon: <Move className="h-3.5 w-3.5" /> },
                        { id: 'extrude', label: 'Push / Pull', key: 'P', icon: <Maximize2 className="h-3.5 w-3.5" /> },
                        { id: 'rotate', label: 'Rotacionar', key: 'Q', icon: <RotateCw className="h-3.5 w-3.5" /> },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTool(item.id);
                          setOpenFlyout(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          activeTool === item.id
                            ? 'bg-[#0F3D3E] text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {item.icon}
                          {item.label}
                        </span>
                        <kbd className="font-mono text-[10px] opacity-70">{item.key}</kbd>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Paint & Eyedropper Flyout */}
              <div
                className="relative"
                onMouseEnter={() => setOpenFlyout('paint')}
              >
                <button
                  type="button"
                  onClick={() => setOpenFlyout((v) => (v === 'paint' ? null : 'paint'))}
                  title="Pintura & Conta-Gotas (K / I)"
                  className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                    ['paint', 'eyedropper'].includes(activeTool)
                      ? 'bg-[#0F3D3E] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {activeTool === 'eyedropper' ? (
                    <Pipette className="h-4 w-4" />
                  ) : (
                    <PaintBucket className="h-4 w-4" />
                  )}
                  <span className="absolute bottom-1 right-1 h-1 w-1 rounded-full bg-current opacity-60" />
                </button>
                {openFlyout === 'paint' && (
                  <div className="absolute left-11 top-0 z-30 w-44 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setTool('paint');
                        setOpenFlyout(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                        activeTool === 'paint' ? 'bg-[#0F3D3E] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <PaintBucket className="h-3.5 w-3.5" />
                        Balde de Tinta
                      </span>
                      <kbd className="font-mono text-[10px] opacity-70">K</kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTool('eyedropper');
                        setOpenFlyout(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                        activeTool === 'eyedropper' ? 'bg-[#0F3D3E] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Pipette className="h-3.5 w-3.5" />
                        Conta-Gotas
                      </span>
                      <kbd className="font-mono text-[10px] opacity-70">I</kbd>
                    </button>
                  </div>
                )}
              </div>

              {/* 5. Tape Measure */}
              <FloatingToolButton
                active={activeTool === 'measure'}
                label="Trena 3D"
                shortcut="T"
                onClick={() => {
                  setTool('measure');
                  setOpenFlyout(null);
                }}
              >
                <ScanLine className="h-4 w-4" />
              </FloatingToolButton>

              <div className="my-1 h-px w-6 bg-slate-200" />

              {/* 6. Quick Add Structural Beam */}
              <FloatingToolButton
                label="Adicionar Perfil Metálico"
                shortcut="B"
                onClick={() => {
                  addFreeformElement('beam');
                  flashToast('Perfil estrutural adicionado');
                }}
              >
                <Columns3 className="h-4 w-4" />
              </FloatingToolButton>

              {/* 7. Profile, Snap & Reset */}
              <select
                value={activeProfileType}
                onChange={(e) => setActiveProfileType(e.target.value as MetalProfileType)}
                title="Perfil padrão ao desenhar"
                className="w-10 cursor-pointer rounded-lg bg-slate-100 py-1 text-center font-mono text-[9px] font-bold text-slate-700 outline-none"
              >
                {METAL_PROFILE_LIST.filter((p) => p.id !== 'solid-box').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>

              <select
                value={snapMm}
                onChange={(e) => setSnapMm(Number(e.target.value))}
                title="Snapping em milímetros"
                className="w-10 cursor-pointer rounded-lg bg-slate-100 py-1 text-center font-mono text-[9px] font-bold text-slate-600 outline-none"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>

              <FloatingToolButton
                label="Resetar Cena"
                onClick={() => {
                  resetScene();
                  flashToast('Cena restaurada');
                }}
              >
                <RotateCcw className="h-4 w-4 text-slate-400 hover:text-red-500" />
              </FloatingToolButton>
            </nav>
          )}

          {/* Compact Mobile Horizontal Tool Strip (visible on tablets/phones < lg) */}
          {!cinemaMode && (
            <nav
              aria-label="Ferramentas CAD Mobile"
              className="absolute bottom-3 left-1/2 z-20 flex max-w-[94%] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-xl backdrop-blur-md lg:hidden"
            >
              {(
                [
                  { id: 'select', icon: <MousePointer2 className="h-4 w-4" />, label: 'Selecionar' },
                  { id: 'wall', icon: <BrickWall className="h-4 w-4" />, label: 'Parede' },
                  { id: 'draw', icon: <Pencil className="h-4 w-4" />, label: 'Perfil' },
                  { id: 'rect', icon: <Square className="h-4 w-4" />, label: 'Retângulo' },
                  { id: 'circle', icon: <Circle className="h-4 w-4" />, label: 'Círculo' },
                  { id: 'arc', icon: <Waves className="h-4 w-4" />, label: 'Arco Curvo' },
                  { id: 'sweep', icon: <Spline className="h-4 w-4" />, label: 'Follow Me' },
                  { id: 'polygon', icon: <Pentagon className="h-4 w-4" />, label: 'Polígono' },
                  { id: 'paint', icon: <PaintBucket className="h-4 w-4" />, label: 'Pintar' },
                  { id: 'move', icon: <Move className="h-4 w-4" />, label: 'Mover' },
                  { id: 'extrude', icon: <Maximize2 className="h-4 w-4" />, label: 'Push/Pull' },
                  { id: 'rotate', icon: <RotateCw className="h-4 w-4" />, label: 'Girar' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  title={item.label}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all ${
                    activeTool === item.id
                      ? 'bg-[#0F3D3E] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.icon}
                </button>
              ))}
            </nav>
          )}

          <Viewport3D
            canvasContainerRef={viewportContainerRef}
            sceneGroupRef={sceneGroupRef}
          />

          {/* Clean Client Presentation Overlay (?mode=client) */}
          {clientPresentationMode && (
            <>
              <div className="pointer-events-none absolute inset-x-4 top-4 z-20 flex flex-wrap items-center justify-between gap-2">
                <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-2 shadow-xl backdrop-blur-md">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F3D3E] font-mono text-xs font-bold text-white">
                    F
                  </div>
                  <div>
                    <p className="font-display text-sm font-extrabold text-slate-900">
                      {currentTemplateName}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500">
                      Apresentação 3D Interativa · Arraste para girar · Scroll para zoom
                    </p>
                  </div>
                </div>

                <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
                  {(
                    [
                      { id: 'day', label: 'Dia', icon: <Sun className="h-3.5 w-3.5" /> },
                      { id: 'sunset', label: 'Pôr do Sol', icon: <Sunset className="h-3.5 w-3.5" /> },
                      { id: 'night', label: 'Noite', icon: <Moon className="h-3.5 w-3.5" /> },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLightingMood(m.id)}
                      className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                        lightingMood === m.id
                          ? 'bg-[#0F3D3E] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {m.icon}
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  ))}
                  <span className="mx-1 h-4 w-px bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => setClientPresentationMode(false)}
                    className="rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Abrir no Editor CAD
                  </button>
                </div>
              </div>

              <div className="pointer-events-none absolute inset-x-4 bottom-5 z-20 flex justify-center">
                <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 p-2 shadow-2xl backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => {
                      setQuoteThumbnail(captureThumbnail());
                      setQuoteModalOpen(true);
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
                  >
                    Ver Orçamento Detalhado
                  </button>
                  <button
                    type="button"
                    onClick={handleApproveViaWhatsApp}
                    className="flex items-center gap-1.5 rounded-xl bg-[#0F3D3E] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0B2F30]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Aprovar via WhatsApp
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Reopen Right Inspector Pill (Desktop when collapsed) */}
          {!cinemaMode && !clientPresentationMode && !inspectorOpen && (
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              title="Mostrar Painel Direito (Tab)"
              className="absolute right-4 top-4 z-20 hidden items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur-md transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E] lg:flex"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>Painel</span>
            </button>
          )}

          {/* Mobile Floating Drawer Trigger (keeps 3D canvas full-screen on phones/tablets) */}
          {!cinemaMode && !clientPresentationMode && (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((v) => !v)}
              className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-lg backdrop-blur-md lg:hidden"
            >
              <PanelRightOpen className="h-3.5 w-3.5 text-[#0F3D3E]" />
              <span>{mobileDrawerOpen ? 'Fechar' : 'Painel'}</span>
            </button>
          )}

          {!cinemaMode && !clientPresentationMode && (
            <WelcomeQuickStart
              onStartBlank={() => {
                setTemplate('blank-canvas');
                flashToast('Terreno Livre pronto para construir do zero!');
              }}
              onOpenShowroom={() => setShowroomOpen(true)}
              onOpenShortcuts={() => setShortcutsOpen(true)}
            />
          )}
        </main>

        {/* Right Figma-Style Collapsible Inspector (Desktop) */}
        {!cinemaMode && !clientPresentationMode && inspectorOpen && (
          <div className="hidden h-full lg:block">
            <StudioInspector
              onOpenCutOptimizer={() => setCutOptimizerOpen(true)}
              onOpenSheetNesting={() => setSheetNestingOpen(true)}
              onOpenBlueprint={() => setBlueprintOpen(true)}
              onOpenEngineeringReport={() => setEngineeringReportOpen(true)}
              onOpenForgeQuote={() => {
                setQuoteThumbnail(captureThumbnail());
                setQuoteModalOpen(true);
              }}
              onCollapse={() => setInspectorOpen(false)}
            />
          </div>
        )}

        {/* Mobile Slide-Up Bottom Sheet Inspector Drawer */}
        {!cinemaMode && !clientPresentationMode && mobileDrawerOpen && (
          <div className="fixed inset-x-0 bottom-0 z-30 h-[62vh] overflow-hidden rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl lg:hidden">
            <StudioInspector
              onOpenCutOptimizer={() => setCutOptimizerOpen(true)}
              onOpenSheetNesting={() => setSheetNestingOpen(true)}
              onOpenBlueprint={() => setBlueprintOpen(true)}
              onOpenEngineeringReport={() => setEngineeringReportOpen(true)}
              onOpenForgeQuote={() => {
                setQuoteThumbnail(captureThumbnail());
                setQuoteModalOpen(true);
              }}
              onCollapse={() => setMobileDrawerOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Subtle SketchUp Pro Dynamic Status Hint Bar + Universal Unit Switcher (mm | cm | m) */}
      {!cinemaMode && !clientPresentationMode && (
        <footer className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-slate-200/90 bg-white px-3 font-mono text-[10px] text-slate-500 sm:px-4">
          <span className="hidden truncate sm:inline">
            {activeTool === 'select' &&
              'Selecionar (V) · Ctrl+A: tudo · Ctrl+C/V: copiar/colar · Shift+Arrastar: caixa · E: blocos · Delete: apagar'}
            {activeTool === 'place' &&
              'Construtor Livre (E) · Clique em qualquer face para empilhar/encaixar · Teclas 1–9 trocam bloco · Espaço gira 90° · Alt+Clique remove'}
            {(activeTool === 'draw' || activeTool === 'wall') &&
              'Paredes Encadeadas (W) · Clique contínuo fecha cômodos em 4 cliques · Setas →/← travam eixo · Esc solta'}
            {activeTool === 'rect' &&
              'Retângulo 3D (R) · 2 cliques no piso para criar laje/bloco · Snap magnético em vértices · Esc cancela'}
            {activeTool === 'circle' &&
              'Círculo 3D (C) · 1º clique: centro · 2º clique: raio (ou digite ex: 1.5m no VCB + Enter) · Esc cancela'}
            {activeTool === 'arc' &&
              'Parede Curva / Arco (A) · 1º clique início · 2º clique fim · 3º clique curvatura ao vivo · Esc cancela'}
            {activeTool === 'sweep' &&
              'Follow Me / Tubo (U) · Clique nos pontos do caminho e clique em "Gerar Tubo / Corrimão" · Esc cancela'}
            {activeTool === 'polygon' &&
              'Polígono 2D → 3D (G) · Clique nos vértices e feche no ponto inicial para extrudar em 3D'}
            {activeTool === 'paint' &&
              'Balde de Tinta (K) · Clique em qualquer peça 3D para aplicar a cor/acabamento selecionado'}
            {activeTool === 'eyedropper' &&
              'Conta-Gotas (I) · Clique em qualquer peça 3D para capturar a cor e ativar o Balde de Tinta'}
            {activeTool === 'move' &&
              'Mover (M) · Arraste as setas do Gizmo 3D (grupos se movem juntos!) · O: offset · H: ocultar'}
            {activeTool === 'extrude' &&
              'Push / Pull por Face (P) · Arraste qualquer face · Duplo clique em outra face repete a última medida'}
            {activeTool === 'rotate' &&
              'Rotacionar (Q) · Arraste os anéis do Gizmo 3D (snap 15°) · Botão Direito para +90° rápido'}
            {activeTool === 'measure' &&
              'Trena 3D (T) · Clique em 2 pontos com snap magnético para medir distância exata'}
          </span>

          <div className="ml-auto flex shrink-0 items-center gap-2.5">
            <span className="hidden items-center gap-1 text-slate-400 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Salvo
            </span>
            <span className="hidden text-slate-400 md:inline">
              Grid {formatLength(snapMm, displayUnit)}
            </span>
            {/* Universal Unit Toggle (mm | cm | m) */}
            <div
              role="group"
              aria-label="Unidade de Medida"
              className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5"
            >
              {DISPLAY_UNITS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setDisplayUnit(u.id);
                    flashToast(`Unidade alterada para ${u.name} (${u.label})`);
                  }}
                  title={`Exibir e digitar medidas em ${u.name}`}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition-all ${
                    displayUnit === u.id
                      ? 'bg-[#0F3D3E] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
            <span className="hidden text-slate-400 sm:inline">? Atalhos</span>
          </div>
        </footer>
      )}

      {/* Modals */}
      <CutOptimizerModal
        isOpen={cutOptimizerOpen}
        onClose={() => setCutOptimizerOpen(false)}
        elements={getVisibleElements()}
        modelCode={config.modelCode}
      />

      <SheetNestingModal
        isOpen={sheetNestingOpen}
        onClose={() => setSheetNestingOpen(false)}
        elements={getVisibleElements()}
        modelCode={config.modelCode}
      />

      <TechnicalBlueprintModal
        isOpen={blueprintOpen}
        onClose={() => setBlueprintOpen(false)}
        config={config}
        elements={getVisibleElements()}
        displayUnit={displayUnit}
      />

      <ShowroomModal
        isOpen={showroomOpen}
        onClose={() => setShowroomOpen(false)}
        activeTemplate={config.template}
        onSelectTemplate={(id) => {
          if (
            customElements.length > 0 &&
            typeof window !== 'undefined' &&
            !window.confirm(
              `Você tem ${customElements.length} peça(s) editadas na cena atual. Deseja carregar o novo modelo mesmo assim? (Ctrl+Z ainda permite desfazer)`,
            )
          ) {
            return;
          }
          setTemplate(id);
          const tpl = SHOWROOM_TEMPLATES.find((t) => t.id === id);
          if (tpl) setProjectTitle(tpl.name);
          flashToast('Modelo carregado do Showroom');
        }}
      />

      <ProjectsHubModal
        isOpen={projectsHubOpen}
        onClose={() => setProjectsHubOpen(false)}
        captureThumbnail={captureThumbnail}
        onNotify={flashToast}
      />

      <ForgeQuoteModal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        config={config}
        elements={getVisibleElements()}
        thumbnailDataUrl={quoteThumbnail}
      />

      <CommandPalette
        isOpen={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        onExecutePrompt={(prompt) => {
          const summary = runCopilotPrompt(prompt);
          flashToast(summary);
        }}
      />

      <ShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <ForgeScriptModal
        isOpen={scriptModalOpen}
        onClose={() => setScriptModalOpen(false)}
      />

      <EngineeringReportModal
        isOpen={engineeringReportOpen}
        onClose={() => setEngineeringReportOpen(false)}
        config={config}
        elements={getVisibleElements()}
        loadConfig={structuralLoads}
        displayUnit={displayUnit}
      />
    </div>
  );
};
