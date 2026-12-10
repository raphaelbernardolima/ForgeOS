import React, { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import {
  Box,
  Briefcase,
  Camera,
  Columns3,
  Download,
  Film,
  FolderKanban,
  Grid3x3,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Move,
  Pencil,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  ScanLine,
  Scissors,
  Sparkles,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  METAL_PROFILE_LIST,
  exportCutListCsv,
  exportElementsToDxf,
  exportElementsToStl,
  exportObject3DToGlb,
  type MetalProfileType,
} from '@/engine';
import { useStudioStore, type CameraPreset } from '@/core/store/useStudioStore';
import { Viewport3D } from './Viewport3D';
import { StudioInspector } from './StudioInspector';
import { CutOptimizerModal } from './CutOptimizerModal';
import { SheetNestingModal } from './SheetNestingModal';
import { TechnicalBlueprintModal } from './TechnicalBlueprintModal';
import { ShowroomModal } from './ShowroomModal';
import { CommandPalette } from './CommandPalette';
import { ProjectsHubModal } from './ProjectsHubModal';
import { ForgeQuoteModal } from './ForgeQuoteModal';

const CAMERA_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'iso', label: 'Iso' },
  { id: 'front', label: 'Frente' },
  { id: 'top', label: 'Topo' },
  { id: 'right', label: 'Lateral' },
];

function triggerDownload(content: string | Blob, filename: string, mime = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const CadStudioWorkspace: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const sceneGroupRef = useRef<THREE.Group | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [cutOptimizerOpen, setCutOptimizerOpen] = useState(false);
  const [sheetNestingOpen, setSheetNestingOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [showroomOpen, setShowroomOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [projectsHubOpen, setProjectsHubOpen] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteThumbnail, setQuoteThumbnail] = useState<string | undefined>(undefined);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    activeTool,
    activeProfileType,
    cameraPreset,
    snapMm,
    showDimensions,
    showGrid,
    wireframeMode,
    sunStudyEnabled,
    sunHour,
    sectionCutEnabled,
    sectionCutHeightMm,
    cinemaMode,
    past,
    future,
    setTool,
    setActiveProfileType,
    setTemplate,
    toggleSunStudy,
    setSunHour,
    toggleSectionCut,
    setSectionCutHeightMm,
    toggleCinemaMode,
    runCopilotPrompt,
    setCameraPreset,
    setSnapMm,
    toggleDimensions,
    toggleGrid,
    toggleWireframe,
    addFreeformElement,
    duplicateSelectedElement,
    deleteSelectedElement,
    resetScene,
    undo,
    redo,
    exportForgeJson,
    importForgeJson,
    setSurfaceMode,
  } = useStudioStore();

  const flashBanner = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(null), 2600);
  };

  // Global SketchUp-Style Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();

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
      if ((e.ctrlKey || e.metaKey) && key === 'd') {
        e.preventDefault();
        duplicateSelectedElement();
        flashBanner('Peça duplicada como elemento livre');
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (key === 'v') setTool('select');
      else if (key === 'l') setTool('draw');
      else if (key === 'm') setTool('move');
      else if (key === 'p' || key === 's') setTool('extrude');
      else if (key === 'q') setTool('rotate');
      else if (key === 't') setTool('measure');
      else if (key === 'b') {
        addFreeformElement('beam');
        flashBanner('Perfil Metalon adicionado (M para mover)');
      } else if (key === 'r') {
        addFreeformElement('box');
        flashBanner('Bloco 3D adicionado (P para Push/Pull)');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelectedElement();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, duplicateSelectedElement, deleteSelectedElement, setTool, addFreeformElement]);

  const getVisibleElements = () =>
    [...parametricElements, ...customElements].filter(
      (el) => el.visible && !hiddenLayers[el.layer],
    );

  const handleExportForge = () => {
    triggerDownload(
      exportForgeJson(),
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.forge`,
      'application/json',
    );
    flashBanner('Projeto salvo (.forge)');
  };

  const handleExportStl = () => {
    const stl = exportElementsToStl(getVisibleElements(), config.modelCode);
    triggerDownload(
      stl,
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.stl`,
      'model/stl',
    );
    flashBanner('Malha 3D exportada (.stl em mm)');
  };

  const captureThumbnail = (): string | undefined => {
    const canvas = viewportContainerRef.current?.querySelector('canvas');
    if (!canvas) return undefined;
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return undefined;
    }
  };

  const handleExportGlb = async () => {
    if (!sceneGroupRef.current) return;
    try {
      const blob = await exportObject3DToGlb(sceneGroupRef.current);
      triggerDownload(
        blob,
        `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.glb`,
      );
      flashBanner('Modelo 3D binário exportado (.glb para AR/Blender)');
    } catch {
      flashBanner('Não foi possível exportar o .GLB');
    }
  };

  const handleExportDxf = () => {
    const dxf = exportElementsToDxf(getVisibleElements());
    triggerDownload(
      dxf,
      `forgeos-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.dxf`,
      'application/dxf',
    );
    flashBanner('Desenho AutoCAD exportado (.dxf em mm)');
  };

  const handleExportCsv = () => {
    const csv = exportCutListCsv(getVisibleElements());
    triggerDownload(
      csv,
      `forgeos-lista-corte-${config.modelCode.toLowerCase().replace(/\s+/g, '-')}.csv`,
      'text/csv;charset=utf-8',
    );
    flashBanner('Lista de Corte exportada (.csv Excel)');
  };

  const handleSnapshotPng = () => {
    const canvas = viewportContainerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `forgeos-render-${Date.now()}.png`;
    link.click();
    flashBanner('Render PNG capturado!');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importForgeJson(String(reader.result ?? ''));
      flashBanner(ok ? 'Projeto .forge carregado com sucesso' : 'Arquivo .forge inválido');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F8FAFC] text-slate-900">
      {/* Top ForgeFlow Architectural Header (hidden in Cinema 360° Mode) */}
      {!cinemaMode && (
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
        <div className="flex items-center gap-3.5">
          {/* Brand Mark */}
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center bg-[#0F3D3E] font-mono text-xs font-bold text-white">
              F
            </div>
            <span className="font-display text-base font-extrabold tracking-tight text-[#0F3D3E]">
              ForgeOS
            </span>
            <span className="hidden border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 sm:inline">
              CAD STUDIO 3D
            </span>
          </div>

          {/* Showroom, Projects Hub & Forge Copilot (Ctrl+K) */}
          <button
            type="button"
            onClick={() => setShowroomOpen(true)}
            className="flex items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-[#0F3D3E]" />
            <span className="hidden sm:inline">Showroom</span>
          </button>

          <button
            type="button"
            onClick={() => setProjectsHubOpen(true)}
            title="Meus Projetos Salvos (IndexedDB)"
            className="flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            <FolderKanban className="h-3.5 w-3.5 text-[#0F3D3E]" />
            <span className="hidden md:inline">Projetos</span>
          </button>

          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            title="Forge Copilot Text-to-3D (Ctrl+K)"
            className="flex items-center gap-1.5 border border-[#0F3D3E]/30 bg-[#E6F0F0] px-2.5 py-1.5 text-xs font-semibold text-[#0F3D3E] transition-colors hover:bg-[#0F3D3E] hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Copilot</span>
            <span className="hidden font-mono text-[10px] opacity-75 lg:inline">Ctrl+K</span>
          </button>

          <div className="hidden h-5 w-px bg-slate-200 md:block" />

          {/* Undo / Redo */}
          <div className="hidden items-center gap-1 md:flex">
            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              title="Desfazer (Ctrl+Z)"
              className="border border-transparent p-1.5 text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              title="Refazer (Ctrl+Y)"
              className="border border-transparent p-1.5 text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          {/* Camera View Presets */}
          <div className="hidden items-center border border-slate-200 bg-slate-50 p-0.5 lg:flex">
            {CAMERA_BUTTONS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => setCameraPreset(cam.id)}
                className={`px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  cameraPreset === cam.id
                    ? 'bg-[#0F3D3E] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          {/* Sun Study & Section Cut Quick Controls */}
          <div className="hidden items-center gap-1.5 xl:flex">
            <button
              type="button"
              onClick={toggleSunStudy}
              title="Estudo Solar Físico (Sky + Sombras)"
              className={`flex items-center gap-1 border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                sunStudyEnabled
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{sunStudyEnabled ? `${Math.floor(sunHour)}h` : 'Sol'}</span>
            </button>
            {sunStudyEnabled && (
              <input
                type="range"
                min={6}
                max={18}
                step={0.5}
                value={sunHour}
                onChange={(e) => setSunHour(Number(e.target.value))}
                className="w-16 accent-[#0F3D3E]"
                title="Hora do dia (6h–18h)"
              />
            )}

            <button
              type="button"
              onClick={toggleSectionCut}
              title="Corte Arquitetônico 3D (Section Plane)"
              className={`flex items-center gap-1 border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                sectionCutEnabled
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Corte</span>
            </button>
            {sectionCutEnabled && (
              <input
                type="range"
                min={300}
                max={3500}
                step={50}
                value={sectionCutHeightMm}
                onChange={(e) => setSectionCutHeightMm(Number(e.target.value))}
                className="w-16 accent-[#0F3D3E]"
                title={`Altura do Corte: ${sectionCutHeightMm} mm`}
              />
            )}
          </div>

          {/* Active Structural Profile Selector */}
          <label className="hidden items-center gap-1.5 font-mono text-[11px] text-slate-600 xl:flex">
            <span>Perfil:</span>
            <select
              value={activeProfileType}
              onChange={(e) => setActiveProfileType(e.target.value as MetalProfileType)}
              className="border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-[#0F3D3E] outline-none focus:border-[#0F3D3E]"
            >
              {METAL_PROFILE_LIST.filter((p) => p.id !== 'solid-box').map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortLabel}
                </option>
              ))}
            </select>
          </label>

          {/* Snap Selector */}
          <label className="hidden items-center gap-1.5 font-mono text-[11px] text-slate-600 xl:flex">
            <span>Snap:</span>
            <select
              value={snapMm}
              onChange={(e) => setSnapMm(Number(e.target.value))}
              className="border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-slate-800 outline-none focus:border-[#0F3D3E]"
            >
              <option value={10}>10 mm</option>
              <option value={25}>25 mm</option>
              <option value={50}>50 mm</option>
              <option value={100}>100 mm</option>
            </select>
          </label>
        </div>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-1.5">
          {statusBanner && (
            <span className="hidden border border-[#0F3D3E]/25 bg-[#E6F0F0] px-2.5 py-1 font-mono text-[11px] font-medium text-[#0F3D3E] sm:inline">
              {statusBanner}
            </span>
          )}

          <button
            type="button"
            onClick={toggleCinemaMode}
            title="Modo Cinema Turntable 360° (Apresentação sem UI)"
            className="hidden items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0F3D3E] hover:text-[#0F3D3E] lg:flex"
          >
            <Film className="h-3.5 w-3.5" />
            360°
          </button>

          <button
            type="button"
            onClick={handleSnapshotPng}
            title="Capturar Render PNG da Viewport 3D"
            className="hidden items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 md:flex"
          >
            <Camera className="h-3.5 w-3.5" />
            PNG
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".forge,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Abrir arquivo .forge"
            className="hidden items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 sm:flex"
          >
            <Upload className="h-3.5 w-3.5" />
            Abrir
          </button>
          <button
            type="button"
            onClick={handleExportForge}
            title="Salvar arquivo .forge"
            className="hidden items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 sm:flex"
          >
            <Download className="h-3.5 w-3.5" />
            .forge
          </button>

          {/* Optional ERP Toggle */}
          <button
            type="button"
            onClick={() => setSurfaceMode('erp')}
            className="flex items-center gap-1.5 border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Modo Oficina</span>
          </button>
        </div>
      </header>
      )}

      {/* Main Studio Body: Left SketchUp Dock + 3D Viewport + Right ForgeFlow Inspector */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left SketchUp-Style Tool Dock (hidden in Cinema Mode) */}
        {!cinemaMode && (
        <nav
          aria-label="Ferramentas CAD"
          className="flex shrink-0 items-center justify-between gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 py-1.5 lg:w-14 lg:flex-col lg:justify-start lg:overflow-x-visible lg:border-b-0 lg:border-r lg:py-3"
        >
          <div className="flex items-center gap-1 lg:flex-col">
            {/* Transform & Selection Tools */}
            <button
              type="button"
              onClick={() => setTool('select')}
              title="Selecionar (V)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                activeTool === 'select'
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <MousePointer2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTool('draw')}
              title="Desenhar Perfil no 3D — SketchUp Line (L)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                activeTool === 'draw'
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Pencil className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTool('move')}
              title="Mover no 3D — Gizmo (M)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                activeTool === 'move'
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Move className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTool('extrude')}
              title="Push / Pull — Extrudar 3D (P)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                activeTool === 'extrude'
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTool('rotate')}
              title="Rotacionar no 3D (Q)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                activeTool === 'rotate'
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setTool('measure')}
              title="Trena 3D — Medir Distância (T)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                activeTool === 'measure'
                  ? 'border-[#0F3D3E] bg-[#0F3D3E] text-white'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ScanLine className="h-4 w-4" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-200 lg:mx-0 lg:my-1.5 lg:h-px lg:w-6" />

            {/* Creation Primitives */}
            <button
              type="button"
              onClick={() => {
                addFreeformElement('beam');
                flashBanner('Perfil Metalon adicionado (arraste no gizmo 3D!)');
              }}
              title="Adicionar Perfil / Barra Metalon (B)"
              className="flex h-9 w-9 items-center justify-center border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-[#0F3D3E]"
            >
              <Columns3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                addFreeformElement('box');
                flashBanner('Bloco 3D adicionado (use P para Push/Pull!)');
              }}
              title="Adicionar Bloco 3D Extrudável (R)"
              className="flex h-9 w-9 items-center justify-center border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-[#0F3D3E]"
            >
              <Box className="h-4 w-4" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-200 lg:mx-0 lg:my-1.5 lg:h-px lg:w-6" />

            {/* Viewport Helpers */}
            <button
              type="button"
              onClick={toggleDimensions}
              title="Alternar Cotas 3D (mm)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                showDimensions
                  ? 'border-[#0F3D3E]/30 bg-[#E6F0F0] text-[#0F3D3E]'
                  : 'border-transparent text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Ruler className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleGrid}
              title="Alternar Grid Milimétrico"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                showGrid
                  ? 'border-[#0F3D3E]/30 bg-[#E6F0F0] text-[#0F3D3E]'
                  : 'border-transparent text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Grid3x3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleWireframe}
              title="Modo Wireframe (Raio-X)"
              className={`flex h-9 w-9 items-center justify-center border transition-colors ${
                wireframeMode
                  ? 'border-[#0F3D3E]/30 bg-[#E6F0F0] text-[#0F3D3E]'
                  : 'border-transparent text-slate-500 hover:bg-slate-50'
              }`}
            >
              <span className="font-mono text-[10px] font-bold">WF</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              resetScene();
              flashBanner('Cena restaurada para o padrão');
            }}
            title="Resetar Cena"
            className="flex h-9 w-9 items-center justify-center border border-transparent text-slate-500 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-red-600 lg:mt-auto"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </nav>
        )}

        {/* Center 3D CAD Viewport */}
        <main className="relative min-h-[380px] flex-1">
          <Viewport3D
            canvasContainerRef={viewportContainerRef}
            sceneGroupRef={sceneGroupRef}
          />
        </main>

        {/* Right ForgeFlow Inspector (hidden in Cinema Mode) */}
        {!cinemaMode && (
        <StudioInspector
          onExportStl={handleExportStl}
          onExportGlb={() => void handleExportGlb()}
          onExportDxf={handleExportDxf}
          onExportCsv={handleExportCsv}
          onOpenCutOptimizer={() => setCutOptimizerOpen(true)}
          onOpenSheetNesting={() => setSheetNestingOpen(true)}
          onOpenBlueprint={() => setBlueprintOpen(true)}
          onOpenForgeQuote={() => {
            setQuoteThumbnail(captureThumbnail());
            setQuoteModalOpen(true);
          }}
        />
        )}
      </div>

      {/* Engineering & Presentation Modals */}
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
      />

      <ShowroomModal
        isOpen={showroomOpen}
        onClose={() => setShowroomOpen(false)}
        activeTemplate={config.template}
        onSelectTemplate={(id) => {
          setTemplate(id);
          flashBanner('Modelo 3D carregado do Showroom');
        }}
      />

      <ProjectsHubModal
        isOpen={projectsHubOpen}
        onClose={() => setProjectsHubOpen(false)}
        captureThumbnail={captureThumbnail}
        onNotify={flashBanner}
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
          flashBanner(summary);
        }}
      />
    </div>
  );
};
