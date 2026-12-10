/**
 * ForgeOS — CAD Studio State Store (Zustand)
 * Manages the 3D scene graph, parametric configuration, SketchUp-style tools
 * (Select, Move, Push/Pull Scale, Rotate, Tape Measure), camera presets,
 * millimeter snapping, layer visibility, per-element materials, and Undo/Redo history.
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

export type StudioTool = 'select' | 'move' | 'extrude' | 'rotate' | 'measure';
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

  // 3D Tape Measure points (millimeters)
  measurePoints: [number, number, number][];

  // Undo / Redo history
  past: StudioSnapshot[];
  future: StudioSnapshot[];

  // Tool & Viewport Actions
  setTool: (tool: StudioTool) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setSelectedId: (id: string | null) => void;
  setSnapMm: (mm: number) => void;
  toggleDimensions: () => void;
  toggleGrid: () => void;
  toggleWireframe: () => void;
  toggleLayerVisibility: (layer: SceneLayerId) => void;
  addMeasurePoint: (pointMm: [number, number, number]) => void;
  clearMeasure: () => void;

  // Parametric mutations (recorded in history)
  updateConfig: (patch: Partial<ParametricModelConfig>) => void;
  setTemplate: (template: CadTemplateId) => void;
  setMaterial: (material: BaseMaterial) => void;

  // SketchUp-style freeform modeling actions
  addFreeformElement: (kind: 'beam' | 'box') => void;
  duplicateSelectedElement: () => void;
  transformElement: (
    id: string,
    patch: {
      positionMm?: [number, number, number];
      sizeMm?: [number, number, number];
      rotationRad?: [number, number, number];
    },
  ) => void;
  setElementMaterial: (id: string, material: BaseMaterial) => void;
  toggleElementLock: (id: string) => void;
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

const MAX_HISTORY = 50;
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
    const nextPast = [
      ...past,
      {
        config: { ...config },
        customElements: customElements.map((e) => ({
          ...e,
          positionMm: [...e.positionMm] as [number, number, number],
          sizeMm: [...e.sizeMm] as [number, number, number],
          rotationRad: [...e.rotationRad] as [number, number, number],
        })),
      },
    ];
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

    measurePoints: [],

    past: [],
    future: [],

    setTool: (activeTool) =>
      set((s) => ({
        activeTool,
        measurePoints: activeTool === 'measure' ? s.measurePoints : [],
      })),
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

    addMeasurePoint: (pointMm) =>
      set((s) => {
        const snapped: [number, number, number] = [
          snapValue(pointMm[0], Math.min(10, s.snapMm)),
          Math.max(0, snapValue(pointMm[1], Math.min(10, s.snapMm))),
          snapValue(pointMm[2], Math.min(10, s.snapMm)),
        ];
        if (s.measurePoints.length >= 2) {
          return { measurePoints: [snapped] };
        }
        return { measurePoints: [...s.measurePoints, snapped] };
      }),

    clearMeasure: () => set({ measurePoints: [] }),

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
              id: `custom-beam-${Date.now()}-${idx}`,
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
              id: `custom-box-${Date.now()}-${idx}`,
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
        activeTool: 'move',
      });
    },

    duplicateSelectedElement: () => {
      const { selectedId, customElements, parametricElements, snapMm, config } = get();
      if (!selectedId) return;
      const source =
        customElements.find((e) => e.id === selectedId) ??
        parametricElements.find((e) => e.id === selectedId);
      if (!source) return;

      const history = pushHistory();
      const step = Math.max(150, snapMm * 3);
      const clone: CadElement3D = {
        ...source,
        id: `custom-copy-${Date.now()}`,
        name: `${source.name} (Cópia)`,
        layer: 'custom',
        isParametric: false,
        locked: false,
        positionMm: [
          source.positionMm[0] + step,
          source.positionMm[1],
          source.positionMm[2] + step,
        ],
        sizeMm: [...source.sizeMm],
        rotationRad: [...source.rotationRad],
      };

      const nextCustom = [...customElements, clone];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: clone.id,
        activeTool: 'move',
      });
    },

    transformElement: (id, patch) => {
      const { customElements, snapMm, config } = get();
      const idx = customElements.findIndex((e) => e.id === id);
      if (idx === -1 || customElements[idx].locked) return;

      const history = pushHistory();
      const nextCustom = customElements.map((el, i) => {
        if (i !== idx) return el;
        const nextSize: [number, number, number] = patch.sizeMm
          ? [
              Math.max(20, snapValue(patch.sizeMm[0], snapMm)),
              Math.max(20, snapValue(patch.sizeMm[1], snapMm)),
              Math.max(20, snapValue(patch.sizeMm[2], snapMm)),
            ]
          : el.sizeMm;

        const nextPos: [number, number, number] = patch.positionMm
          ? [
              snapValue(patch.positionMm[0], snapMm),
              Math.max(nextSize[1] / 2, snapValue(patch.positionMm[1], snapMm)),
              snapValue(patch.positionMm[2], snapMm),
            ]
          : el.positionMm;

        const nextRot: [number, number, number] = patch.rotationRad
          ? [...patch.rotationRad]
          : el.rotationRad;

        return {
          ...el,
          positionMm: nextPos,
          sizeMm: nextSize,
          rotationRad: nextRot,
        };
      });

      persistSnapshot({ config, customElements: nextCustom });
      set({ ...history, customElements: nextCustom });
    },

    setElementMaterial: (id, material) => {
      const { customElements, config } = get();
      const idx = customElements.findIndex((e) => e.id === id);
      if (idx === -1) return;

      const history = pushHistory();
      const nextCustom = customElements.map((el, i) =>
        i === idx ? { ...el, material } : el,
      );
      persistSnapshot({ config, customElements: nextCustom });
      set({ ...history, customElements: nextCustom });
    },

    toggleElementLock: (id) => {
      const { customElements, config } = get();
      const nextCustom = customElements.map((el) =>
        el.id === id ? { ...el, locked: !el.locked } : el,
      );
      persistSnapshot({ config, customElements: nextCustom });
      set({ customElements: nextCustom });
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
        measurePoints: [],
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
