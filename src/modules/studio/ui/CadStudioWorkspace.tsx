import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Briefcase,
  Columns3,
  Download,
  Grid3x3,
  MousePointer2,
  Redo2,
  RotateCcw,
  Ruler,
  Undo2,
  Upload,
} from 'lucide-react';
import { useStudioStore, type CameraPreset } from '@/core/store/useStudioStore';
import { Viewport3D } from './Viewport3D';
import { StudioInspector } from './StudioInspector';

const CAMERA_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'iso', label: 'Iso' },
  { id: 'front', label: 'Frente' },
  { id: 'top', label: 'Topo' },
  { id: 'right', label: 'Lateral' },
];

export const CadStudioWorkspace: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const {
    activeTool,
    cameraPreset,
    snapMm,
    showDimensions,
    showGrid,
    wireframeMode,
    past,
    future,
    setTool,
    setCameraPreset,
    setSnapMm,
    toggleDimensions,
    toggleGrid,
    toggleWireframe,
    addFreeformElement,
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

  // Global CAD Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelectedElement();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, deleteSelectedElement]);

  const handleExportForge = () => {
    const json = exportForgeJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `forgeos-project-${Date.now()}.forge`;
    link.click();
    URL.revokeObjectURL(url);
    flashBanner('Projeto exportado (.forge)');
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
      {/* Top ForgeFlow Architectural Header */}
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
        <div className="flex items-center gap-4">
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
        <div className="flex items-center gap-2">
          {statusBanner && (
            <span className="hidden border border-[#0F3D3E]/25 bg-[#E6F0F0] px-2.5 py-1 font-mono text-[11px] font-medium text-[#0F3D3E] sm:inline">
              {statusBanner}
            </span>
          )}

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
            <span>Modo Oficina (ERP)</span>
          </button>
        </div>
      </header>

      {/* Main Studio Body: Left SketchUp Dock + 3D Viewport + Right ForgeFlow Inspector */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left SketchUp-Style Tool Dock */}
        <nav
          aria-label="Ferramentas CAD"
          className="flex shrink-0 items-center justify-between gap-1 border-b border-slate-200 bg-white px-2 py-1.5 lg:w-14 lg:flex-col lg:justify-start lg:border-b-0 lg:border-r lg:py-3"
        >
          <div className="flex items-center gap-1 lg:flex-col">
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
              onClick={() => {
                addFreeformElement('beam');
                flashBanner('Perfil Metalon adicionado à cena');
              }}
              title="Adicionar Perfil / Barra Metalon"
              className="flex h-9 w-9 items-center justify-center border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-[#0F3D3E]"
            >
              <Columns3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                addFreeformElement('box');
                flashBanner('Bloco estrutural adicionado à cena');
              }}
              title="Adicionar Bloco 3D (Extrudável)"
              className="flex h-9 w-9 items-center justify-center border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-[#0F3D3E]"
            >
              <Box className="h-4 w-4" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-200 lg:mx-0 lg:my-1.5 lg:h-px lg:w-6" />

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
              flashBanner('Cena restaurada para o padrão G-750');
            }}
            title="Resetar Cena"
            className="flex h-9 w-9 items-center justify-center border border-transparent text-slate-500 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-red-600 lg:mt-auto"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </nav>

        {/* Center 3D CAD Viewport */}
        <main className="relative min-h-[380px] flex-1">
          <Viewport3D />
        </main>

        {/* Right ForgeFlow Inspector */}
        <StudioInspector
          onExportForge={handleExportForge}
          onOpenErpQuote={() => setSurfaceMode('erp')}
        />
      </div>
    </div>
  );
};
