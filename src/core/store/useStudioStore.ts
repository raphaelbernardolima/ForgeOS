/**
 * ForgeOS — CAD Studio State Store (Zustand)
 * Manages the 3D scene graph, parametric configuration, SketchUp-style tools,
 * camera presets, millimeter snapping, layer visibility, and full Undo/Redo history.
 */

import { create } from 'zustand';
import {
  DEFAULT_MODEL_CONFIG,
  buildParametricScene,
  type CadElement3D,
  type CadTemplateId,
  type ParametricModelConfig,
  type SceneLayerId,
} from '@/engine';
import type { BaseMaterial } from '@/core/types';
import { localStorageRepository } from '@/data/repositories/localStorageRepository';

export type StudioTool = 'select' | 'beam' | 'box' | 'extrude' | 'move' | 'measure';
export type CameraPreset = 'iso' | 'front' | 'top' | 'right';
export type AppSurfaceMode = 'studio' | 'erp';

interface StudioSnapshot {
  config: ParametricModelConfig;
  customElements: CadElement3D[];
}

export interface StudioState {
  // Surface mode (Studio CAD primary vs optional ERP)
  surfaceMode: AppSurfaceMode;
  setSurfaceMode: (mode: AppSurfaceMode) => void;

  // Parametric model & custom SketchUp elements
  config: ParametricModelConfig;
  parametricElements: CadElement3D[];
  customElements: CadElement3D[];
  hiddenLayers: Record<SceneLayerId, boolean>;

  // Interactive CAD tools & viewport state
  activeTool: StudioTool;
  cameraPreset: CameraPreset;
  cameraRevision: number;
  selectedId: string | null;
  snapMm: number;
  showDimensions: boolean;
  showGrid: boolean;
  wireframeMode: boolean;

  // Undo / Redo history
  past: StudioSnapshot[];
  future: StudioSnapshot[];

  // Actions
  setTool: (tool: StudioTool) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setSelectedId: (id: string | null) => void;
  setSnapMm: (mm: number) => void;
  toggleDimensions: () => void;
  toggleGrid: () => void;
  toggleWireframe: () => void;
  toggleLayerVisibility: (layer: SceneLayerId) => void;

  // Parametric mutations (recorded in history)
  updateConfig: (patch: Partial<ParametricModelConfig>) => void;
  setTemplate: (template: CadTemplateId) => void;
  setMaterial: (material: BaseMaterial) => void;

  // SketchUp-style freeform modeling actions
  addFreeformElement: (kind: 'beam' | 'box') => void;
  nudgeSelectedElement: (axis: 0 | 1 | 2, deltaMm: number) => void;
  extrudeSelectedElement: (axis: 0 | 1 | 2, deltaMm: number) => void;
  deleteSelectedElement: () => void;
  renameElement: (id: string, name: string) => void;
  resetScene: () => void;

  // History & persistence
  undo: () => void;
  redo: () => void;
  exportForgeJson: () => string;
  importForgeJson: (raw: string) => boolean;
}

const MAX_HISTORY = 40;
const STORAGE_KEY = 'studio-project';

function snapValue(val: number, step: number): number {
  if (step <= 0) return Math.round(val);
  return Math.round(val / step) * step;
}

function loadInitialSnapshot(): StudioSnapshot {
  const saved = localStorageRepository.load<StudioSnapshot | null>(STORAGE_KEY, null);
  if (saved && saved.config && Array.isArray(saved.customElements)) {
    return saved;
  }
  return {
    config: DEFAULT_MODEL_CONFIG,
    customElements: [],
  };
}

function persistSnapshot(snapshot: StudioSnapshot): void {
  localStorageRepository.save(STORAGE_KEY, snapshot);
}

const initial = loadInitialSnapshot();

export const useStudioStore = create<StudioState>((set, get) => {
  const pushHistory = (): { past: StudioSnapshot[]; future: StudioSnapshot[] } => {
    const { config, customElements, past } = get();
    const nextPast = [...past, { config: { ...config }, customElements: customElements.map((e) => ({ ...e })) }];
    if (nextPast.length > MAX_HISTORY) nextPast.shift();
    return { past: nextPast, future: [] };
  };

  return {
    surfaceMode: 'studio',
    setSurfaceMode: (surfaceMode) => set({ surfaceMode }),

    config: initial.config,
    parametricElements: buildParametricScene(initial.config),
    customElements: initial.customElements,
    hiddenLayers: {
      frame: false,
      slats: false,
      bracing: false,
      hardware: false,
      custom: false,
    },

    activeTool: 'select',
    cameraPreset: 'iso',
    cameraRevision: 0,
    selectedId: null,
    snapMm: 50,
    showDimensions: true,
    showGrid: true,
    wireframeMode: false,

    past: [],
    future: [],

    setTool: (activeTool) => set({ activeTool }),
    setCameraPreset: (cameraPreset) =>
      set((s) => ({ cameraPreset, cameraRevision: s.cameraRevision + 1 })),
    setSelectedId: (selectedId) => set({ selectedId }),
    setSnapMm: (snapMm) => set({ snapMm }),
    toggleDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
    toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
    toggleWireframe: () => set((s) => ({ wireframeMode: !s.wireframeMode })),
    toggleLayerVisibility: (layer) =>
      set((s) => ({
        hiddenLayers: { ...s.hiddenLayers, [layer]: !s.hiddenLayers[layer] },
      })),

    updateConfig: (patch) => {
      const history = pushHistory();
      const nextConfig: ParametricModelConfig = { ...get().config, ...patch };
      const nextParametric = buildParametricScene(nextConfig);
      persistSnapshot({ config: nextConfig, customElements: get().customElements });
      set({
        ...history,
        config: nextConfig,
        parametricElements: nextParametric,
      });
    },

    setTemplate: (template) => {
      const modelCodes: Record<CadTemplateId, string> = {
        'g750-vanguard': 'G-750 VANGUARD',
        'industrial-frame': 'IND-400 GRID',
        'guardrail-nbr': 'NBR-14718 GUARD',
        'blank-canvas': 'CUSTOM SKETCH',
      };
      const nextHeight = template === 'guardrail-nbr' ? 1100 : get().config.heightMm;
      get().updateConfig({
        template,
        modelCode: modelCodes[template],
        heightMm: nextHeight,
      });
    },

    setMaterial: (material) => get().updateConfig({ material }),

    addFreeformElement: (kind) => {
      const history = pushHistory();
      const { customElements, config, snapMm } = get();
      const idx = customElements.length + 1;
      const offsetX = snapValue((idx % 5) * 180 - 360, snapMm);
      const offsetZ = snapValue(420 + Math.floor((idx - 1) / 5) * 220, snapMm);

      const newEl: CadElement3D =
        kind === 'beam'
          ? {
              id: `custom-beam-${Date.now()}`,
              name: `Perfil Metalon #${idx}`,
              layer: 'custom',
              positionMm: [offsetX, 1000, offsetZ],
              sizeMm: [80, 2000, 80],
              rotationRad: [0, 0, 0],
              material: config.material,
              hollowProfile: true,
              wallThicknessMm: config.profileThicknessMm,
              visible: true,
              locked: false,
              isParametric: false,
            }
          : {
              id: `custom-box-${Date.now()}`,
              name: `Bloco Estrutural #${idx}`,
              layer: 'custom',
              positionMm: [offsetX, 300, offsetZ],
              sizeMm: [600, 600, 600],
              rotationRad: [0, 0, 0],
              material: config.material,
              hollowProfile: true,
              wallThicknessMm: config.profileThicknessMm,
              visible: true,
              locked: false,
              isParametric: false,
            };

      const nextCustom = [...customElements, newEl];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newEl.id,
        activeTool: 'select',
      });
    },

    nudgeSelectedElement: (axis, deltaMm) => {
      const { selectedId, customElements, snapMm, config } = get();
      if (!selectedId) return;
      const idx = customElements.findIndex((e) => e.id === selectedId);
      if (idx === -1 || customElements[idx].locked) return;

      const history = pushHistory();
      const nextCustom = customElements.map((el, i) => {
        if (i !== idx) return el;
        const nextPos: [number, number, number] = [...el.positionMm];
        nextPos[axis] = snapValue(nextPos[axis] + deltaMm, snapMm);
        if (axis === 1) {
          // Keep element above ground plane y >= sizeY / 2
          nextPos[1] = Math.max(el.sizeMm[1] / 2, nextPos[1]);
        }
        return { ...el, positionMm: nextPos };
      });
      persistSnapshot({ config, customElements: nextCustom });
      set({ ...history, customElements: nextCustom });
    },

    extrudeSelectedElement: (axis, deltaMm) => {
      const { selectedId, customElements, snapMm, config } = get();
      if (!selectedId) return;
      const idx = customElements.findIndex((e) => e.id === selectedId);
      if (idx === -1 || customElements[idx].locked) return;

      const history = pushHistory();
      const nextCustom = customElements.map((el, i) => {
        if (i !== idx) return el;
        const nextSize: [number, number, number] = [...el.sizeMm];
        const nextPos: [number, number, number] = [...el.positionMm];
        const prevVal = nextSize[axis];
        const updatedVal = Math.max(20, snapValue(prevVal + deltaMm, snapMm));
        nextSize[axis] = updatedVal;
        if (axis === 1) {
          // Keep bottom anchored when extruding vertically
          nextPos[1] = Math.max(updatedVal / 2, nextPos[1] + (updatedVal - prevVal) / 2);
        }
        return { ...el, sizeMm: nextSize, positionMm: nextPos };
      });
      persistSnapshot({ config, customElements: nextCustom });
      set({ ...history, customElements: nextCustom });
    },

    deleteSelectedElement: () => {
      const { selectedId, customElements, config } = get();
      if (!selectedId) return;
      const existsInCustom = customElements.some((e) => e.id === selectedId);
      if (!existsInCustom) return;

      const history = pushHistory();
      const nextCustom = customElements.filter((e) => e.id !== selectedId);
      persistSnapshot({ config, customElements: nextCustom });
      set({ ...history, customElements: nextCustom, selectedId: null });
    },

    renameElement: (id, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const { customElements, config } = get();
      const nextCustom = customElements.map((el) =>
        el.id === id ? { ...el, name: trimmed } : el,
      );
      persistSnapshot({ config, customElements: nextCustom });
      set({ customElements: nextCustom });
    },

    resetScene: () => {
      const history = pushHistory();
      const nextConfig = { ...DEFAULT_MODEL_CONFIG };
      persistSnapshot({ config: nextConfig, customElements: [] });
      set({
        ...history,
        config: nextConfig,
        parametricElements: buildParametricScene(nextConfig),
        customElements: [],
        selectedId: null,
        hiddenLayers: {
          frame: false,
          slats: false,
          bracing: false,
          hardware: false,
          custom: false,
        },
      });
    },

    undo: () => {
      const { past, future, config, customElements } = get();
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      const nextPast = past.slice(0, -1);
      const nextFuture = [{ config, customElements }, ...future];
      persistSnapshot(previous);
      set({
        config: previous.config,
        parametricElements: buildParametricScene(previous.config),
        customElements: previous.customElements,
        past: nextPast,
        future: nextFuture,
      });
    },

    redo: () => {
      const { past, future, config, customElements } = get();
      if (future.length === 0) return;
      const next = future[0];
      const nextFuture = future.slice(1);
      const nextPast = [...past, { config, customElements }];
      persistSnapshot(next);
      set({
        config: next.config,
        parametricElements: buildParametricScene(next.config),
        customElements: next.customElements,
        past: nextPast,
        future: nextFuture,
      });
    },

    exportForgeJson: () => {
      const { config, customElements } = get();
      return JSON.stringify(
        {
          format: 'forgeos-cad',
          version: '1.0.0',
          exportedAt: new Date().toISOString(),
          config,
          customElements,
        },
        null,
        2,
      );
    },

    importForgeJson: (raw) => {
      try {
        const parsed = JSON.parse(raw) as {
          format?: string;
          config?: ParametricModelConfig;
          customElements?: CadElement3D[];
        };
        if (parsed.format !== 'forgeos-cad' || !parsed.config) return false;
        const history = pushHistory();
        const nextCustom = Array.isArray(parsed.customElements) ? parsed.customElements : [];
        persistSnapshot({ config: parsed.config, customElements: nextCustom });
        set({
          ...history,
          config: parsed.config,
          parametricElements: buildParametricScene(parsed.config),
          customElements: nextCustom,
          selectedId: null,
        });
        return true;
      } catch {
        return false;
      }
    },
  };
});
