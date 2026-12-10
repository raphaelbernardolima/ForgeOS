/**
 * ForgeOS — CAD Studio State Store (Zustand)
 * Manages the 3D scene graph, parametric configuration, SketchUp-style tools
 * (Select, Move, Push/Pull Scale, Rotate, Tape Measure), camera presets,
 * millimeter snapping, layer visibility, per-element materials, and Undo/Redo history.
 */

import { create } from 'zustand';
import {
  DEFAULT_MODEL_CONFIG,
  METAL_PROFILES,
  SHOWROOM_TEMPLATES,
  buildParametricScene,
  createCatalogElement,
  parseCopilotPrompt,
  type CadElement3D,
  type CadShapeType,
  type CadTemplateId,
  type CatalogPresetId,
  type MetalProfileType,
  type ParametricModelConfig,
  type SceneLayerId,
  type SurfaceFinish,
} from '@/engine';
import type { BaseMaterial } from '@/core/types';
import { localStorageRepository } from '@/data/repositories/localStorageRepository';

export type StudioTool =
  | 'select'
  | 'draw'
  | 'wall'
  | 'paint'
  | 'move'
  | 'extrude'
  | 'rotate'
  | 'measure';
export type RenderMode = 'pbr' | 'clay' | 'stress' | 'xray' | 'wireframe';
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
  activeProfileType: MetalProfileType;
  activePaintColorHex: string;
  activePaintFinish: SurfaceFinish;
  renderMode: RenderMode;
  cameraPreset: CameraPreset;
  cameraRevision: number;
  selectedId: string | null;
  snapMm: number;
  showDimensions: boolean;
  showGrid: boolean;
  wireframeMode: boolean;

  // 3D Tape Measure points & Draw Beam start point (millimeters)
  measurePoints: [number, number, number][];
  drawStartPointMm: [number, number, number] | null;

  // Real-Time Architectural Sun Study, Live 3D Section Cut, Exploded View & Cinema Mode
  sunStudyEnabled: boolean;
  sunHour: number; // 6 to 18
  sectionCutEnabled: boolean;
  sectionCutHeightMm: number;
  explodeFactor: number; // 0 to 1
  cinemaMode: boolean;

  // Undo / Redo history
  past: StudioSnapshot[];
  future: StudioSnapshot[];

  // Tool & Viewport Actions
  setTool: (tool: StudioTool) => void;
  setActiveProfileType: (profile: MetalProfileType) => void;
  setActivePaint: (hex: string, finish?: SurfaceFinish) => void;
  setRenderMode: (mode: RenderMode) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setSelectedId: (id: string | null) => void;
  setSnapMm: (mm: number) => void;
  toggleDimensions: () => void;
  toggleGrid: () => void;
  toggleWireframe: () => void;
  toggleLayerVisibility: (layer: SceneLayerId) => void;
  addMeasurePoint: (pointMm: [number, number, number]) => void;
  clearMeasure: () => void;
  setDrawStartPoint: (pt: [number, number, number] | null) => void;
  toggleSunStudy: () => void;
  setSunHour: (hour: number) => void;
  toggleSectionCut: () => void;
  setSectionCutHeightMm: (mm: number) => void;
  setExplodeFactor: (factor: number) => void;
  toggleCinemaMode: () => void;
  loadProjectSnapshot: (config: ParametricModelConfig, customElements: CadElement3D[]) => void;
  runCopilotPrompt: (prompt: string) => string;

  // Parametric mutations (recorded in history)
  updateConfig: (patch: Partial<ParametricModelConfig>) => void;
  setTemplate: (template: CadTemplateId) => void;
  setMaterial: (material: BaseMaterial) => void;

  // SketchUp-style freeform modeling actions
  addFreeformElement: (kind: 'beam' | 'box', profileOverride?: MetalProfileType) => void;
  addPrimitiveShape: (shape: CadShapeType) => void;
  addCatalogPreset: (presetId: CatalogPresetId) => void;
  addDrawnBeam: (startMm: [number, number, number], endMm: [number, number, number]) => void;
  addDrawnWall: (startMm: [number, number, number], endMm: [number, number, number]) => void;
  paintElement: (id: string, hex?: string, finish?: SurfaceFinish) => void;
  clearElementCustomColor: (id: string) => void;
  alignSelectedToFloor: () => void;
  unlockAllParametricElements: () => void;
  duplicateSelectedElement: () => void;
  arraySelectedElement: (count: number, axis: 0 | 1 | 2, spacingMm: number) => void;
  mirrorSelectedElement: (axis: 'x' | 'z') => void;
  transformElement: (
    id: string,
    patch: {
      positionMm?: [number, number, number];
      sizeMm?: [number, number, number];
      rotationRad?: [number, number, number];
    },
  ) => void;
  setElementMaterial: (id: string, material: BaseMaterial) => void;
  setElementProfile: (id: string, profileType: MetalProfileType) => void;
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

  /**
   * Auto-promotes parametric template elements into fully editable freeform elements
   * whenever the user directly edits, paints, moves, rotates, or deletes one of them.
   */
  const resolveEditablePool = (targetId: string) => {
    const { config, parametricElements, customElements } = get();
    if (customElements.some((e) => e.id === targetId)) {
      return { config, parametricElements, customElements };
    }
    if (parametricElements.some((e) => e.id === targetId)) {
      const promoted = parametricElements.map((e) => ({
        ...e,
        isParametric: false,
        locked: false,
      }));
      return {
        config: { ...config, template: 'blank-canvas' as CadTemplateId },
        parametricElements: [] as CadElement3D[],
        customElements: [...promoted, ...customElements],
      };
    }
    return { config, parametricElements, customElements };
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
    activeProfileType: 'metalon-square',
    activePaintColorHex: '#89CFF0',
    activePaintFinish: 'satin',
    renderMode: 'pbr',
    cameraPreset: 'iso',
    cameraRevision: 0,
    selectedId: null,
    snapMm: 50,
    showDimensions: true,
    showGrid: true,
    wireframeMode: false,

    measurePoints: [],
    drawStartPointMm: null,

    sunStudyEnabled: false,
    sunHour: 10.5,
    sectionCutEnabled: false,
    sectionCutHeightMm: 1600,
    explodeFactor: 0,
    cinemaMode: false,

    past: [],
    future: [],

    setTool: (activeTool) =>
      set((s) => ({
        activeTool,
        measurePoints: activeTool === 'measure' ? s.measurePoints : [],
        drawStartPointMm:
          activeTool === 'draw' || activeTool === 'wall' ? s.drawStartPointMm : null,
      })),
    setActiveProfileType: (activeProfileType) => set({ activeProfileType }),
    setActivePaint: (hex, finish) =>
      set((s) => ({
        activePaintColorHex: hex,
        activePaintFinish: finish ?? s.activePaintFinish,
      })),
    setRenderMode: (renderMode) =>
      set({ renderMode, wireframeMode: renderMode === 'wireframe' }),
    setCameraPreset: (cameraPreset) =>
      set((s) => ({ cameraPreset, cameraRevision: s.cameraRevision + 1 })),
    setSelectedId: (selectedId) => set({ selectedId }),
    setSnapMm: (snapMm) => set({ snapMm }),
    toggleDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
    toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
    toggleWireframe: () =>
      set((s) => {
        const nextWf = !s.wireframeMode;
        return { wireframeMode: nextWf, renderMode: nextWf ? 'wireframe' : 'pbr' };
      }),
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
    setDrawStartPoint: (drawStartPointMm) => set({ drawStartPointMm }),

    toggleSunStudy: () => set((s) => ({ sunStudyEnabled: !s.sunStudyEnabled })),
    setSunHour: (sunHour) => set({ sunHour: Math.max(6, Math.min(18, sunHour)) }),
    toggleSectionCut: () => set((s) => ({ sectionCutEnabled: !s.sectionCutEnabled })),
    setSectionCutHeightMm: (sectionCutHeightMm) =>
      set({ sectionCutHeightMm: Math.max(200, Math.min(5000, sectionCutHeightMm)) }),
    setExplodeFactor: (explodeFactor) =>
      set({ explodeFactor: Math.max(0, Math.min(1, explodeFactor)) }),
    toggleCinemaMode: () => set((s) => ({ cinemaMode: !s.cinemaMode })),
    loadProjectSnapshot: (nextConfig, nextCustom) => {
      const history = pushHistory();
      persistSnapshot({ config: nextConfig, customElements: nextCustom });
      set({
        ...history,
        config: nextConfig,
        parametricElements: buildParametricScene(nextConfig),
        customElements: nextCustom,
        selectedId: null,
        explodeFactor: 0,
      });
    },

    runCopilotPrompt: (prompt) => {
      const action = parseCopilotPrompt(prompt);
      if (action.kind === 'build-assembly') {
        const spec = SHOWROOM_TEMPLATES.find((t) => t.id === action.template);
        get().updateConfig({
          template: action.template,
          modelCode: spec?.modelCode ?? 'FORGE-CUSTOM',
          widthMm: action.widthMm ?? spec?.defaultWidthMm ?? get().config.widthMm,
          heightMm: action.heightMm ?? spec?.defaultHeightMm ?? get().config.heightMm,
          depthMm: action.depthMm ?? spec?.defaultDepthMm ?? get().config.depthMm,
          material: action.material ?? get().config.material,
        });
        return action.summary;
      }

      if (action.kind === 'add-element') {
        const history = pushHistory();
        const { customElements, config } = get();
        const idx = customElements.length + 1;
        const isWall = action.elementKind === 'wall';
        const newEl: CadElement3D = {
          id: `copilot-${action.elementKind}-${Date.now()}`,
          name: action.summary,
          layer: 'custom',
          positionMm: [0, action.heightMm / 2, isWall ? -400 : 400],
          sizeMm: isWall
            ? [action.lengthMm, action.heightMm, 150]
            : [action.lengthMm, action.heightMm, action.lengthMm],
          rotationRad: [0, 0, 0],
          material: action.material ?? config.material,
          profileType: isWall ? 'solid-box' : action.profileType ?? 'metalon-square',
          hollowProfile: !isWall,
          wallThicknessMm: isWall ? 150 : 3.0,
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
        return `Adicionado: ${action.summary}`;
      }

      if (action.kind === 'set-material') {
        get().setMaterial(action.material);
        return action.summary;
      }

      return action.summary;
    },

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
      const spec = SHOWROOM_TEMPLATES.find((t) => t.id === template);
      get().updateConfig({
        template,
        modelCode: spec?.modelCode ?? 'FORGE-CUSTOM',
        widthMm: spec?.defaultWidthMm ?? get().config.widthMm,
        heightMm: spec?.defaultHeightMm ?? get().config.heightMm,
        depthMm: spec?.defaultDepthMm ?? get().config.depthMm,
      });
    },

    setMaterial: (material) => get().updateConfig({ material }),

    addFreeformElement: (kind, profileOverride) => {
      const history = pushHistory();
      const { customElements, config, snapMm, activeProfileType } = get();
      const idx = customElements.length + 1;
      const offsetX = snapValue((idx % 5) * 180 - 360, snapMm);
      const offsetZ = snapValue(420 + Math.floor((idx - 1) / 5) * 220, snapMm);
      const profile = profileOverride ?? activeProfileType;
      const spec = METAL_PROFILES[profile];

      const newEl: CadElement3D =
        kind === 'beam'
          ? {
              id: `custom-beam-${Date.now()}-${idx}`,
              name: `${spec.shortLabel} #${idx}`,
              layer: 'custom',
              positionMm: [offsetX, 1000, offsetZ],
              sizeMm: [spec.defaultSectionMm[0], 2000, spec.defaultSectionMm[1]],
              rotationRad: [0, 0, 0],
              material: config.material,
              profileType: profile,
              hollowProfile: profile !== 'solid-box',
              wallThicknessMm: spec.defaultWallMm,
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
              profileType: 'solid-box',
              hollowProfile: false,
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

    addCatalogPreset: (presetId) => {
      const history = pushHistory();
      const { customElements, config } = get();
      const newEl = createCatalogElement(presetId, customElements.length + 1);
      const nextCustom = [...customElements, newEl];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newEl.id,
        activeTool: 'move',
      });
    },

    addPrimitiveShape: (shape) => {
      const history = pushHistory();
      const { customElements, config, snapMm } = get();
      const idx = customElements.length + 1;
      const offsetX = snapValue(((idx % 4) - 1.5) * 400, snapMm);

      const defaults: Record<
        CadShapeType,
        { name: string; size: [number, number, number]; y: number; mat: BaseMaterial }
      > = {
        box: { name: `Bloco #${idx}`, size: [800, 800, 800], y: 400, mat: config.material },
        cylinder: {
          name: `Coluna / Cilindro #${idx}`,
          size: [400, 2600, 400],
          y: 1300,
          mat: 'concrete',
        },
        wedge: {
          name: `Telhado / Rampa #${idx}`,
          size: [3000, 900, 2200],
          y: 450,
          mat: 'terracotta-brick',
        },
        sphere: {
          name: `Esfera / Luminária #${idx}`,
          size: [500, 500, 500],
          y: 2200,
          mat: 'brushed-brass',
        },
      };

      const d = defaults[shape];
      const newEl: CadElement3D = {
        id: `custom-${shape}-${Date.now()}-${idx}`,
        name: d.name,
        layer: 'custom',
        positionMm: [offsetX, d.y, 700],
        sizeMm: d.size,
        rotationRad: [0, 0, 0],
        material: d.mat,
        shapeType: shape,
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: 100,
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

    paintElement: (id, hex, finish) => {
      const { activePaintColorHex, activePaintFinish } = get();
      const colorHex = hex ?? activePaintColorHex;
      const surfFinish = finish ?? activePaintFinish;
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx ? { ...el, customColorHex: colorHex, surfaceFinish: surfFinish } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    clearElementCustomColor: (id) => {
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx ? { ...el, customColorHex: undefined, surfaceFinish: undefined } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    alignSelectedToFloor: () => {
      const { selectedId } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const idx = pool.customElements.findIndex((e) => e.id === selectedId);
      if (idx === -1) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx
          ? {
              ...el,
              positionMm: [el.positionMm[0], Math.round(el.sizeMm[1] / 2), el.positionMm[2]] as [
                number,
                number,
                number,
              ],
            }
          : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    unlockAllParametricElements: () => {
      const { parametricElements, customElements, config } = get();
      if (parametricElements.length === 0) return;
      const history = pushHistory();
      const promoted = parametricElements.map((e) => ({
        ...e,
        isParametric: false,
        locked: false,
      }));
      const nextConfig: ParametricModelConfig = { ...config, template: 'blank-canvas' };
      const nextCustom = [...promoted, ...customElements];
      persistSnapshot({ config: nextConfig, customElements: nextCustom });
      set({
        ...history,
        config: nextConfig,
        parametricElements: [],
        customElements: nextCustom,
      });
    },

    addDrawnWall: (startMm, endMm) => {
      const dx = endMm[0] - startMm[0];
      const dz = endMm[2] - startMm[2];
      const lengthMm = Math.hypot(dx, dz);
      if (lengthMm < 100) return;

      const history = pushHistory();
      const { customElements, config } = get();
      const wallH = 2800;
      const wallT = 150;
      const yaw = Math.atan2(-dz, dx);

      const newWall: CadElement3D = {
        id: `custom-wall-${Date.now()}`,
        name: `Parede (${Math.round(lengthMm)}mm)`,
        layer: 'custom',
        positionMm: [
          Math.round((startMm[0] + endMm[0]) / 2),
          wallH / 2,
          Math.round((startMm[2] + endMm[2]) / 2),
        ],
        sizeMm: [Math.round(lengthMm), wallH, wallT],
        rotationRad: [0, yaw, 0],
        material: 'plaster-white',
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: wallT,
        visible: true,
        locked: false,
        isParametric: false,
      };

      const nextCustom = [...customElements, newWall];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newWall.id,
        drawStartPointMm: null,
      });
    },

    addDrawnBeam: (startMm, endMm) => {
      const dx = endMm[0] - startMm[0];
      const dy = endMm[1] - startMm[1];
      const dz = endMm[2] - startMm[2];
      const lengthMm = Math.hypot(dx, dy, dz);
      if (lengthMm < 40) return;

      const history = pushHistory();
      const { customElements, config, activeProfileType } = get();
      const spec = METAL_PROFILES[activeProfileType];
      const idx = customElements.length + 1;

      const midX = (startMm[0] + endMm[0]) / 2;
      const midY = Math.max(spec.defaultSectionMm[1] / 2, (startMm[1] + endMm[1]) / 2);
      const midZ = (startMm[2] + endMm[2]) / 2;

      // Orient along XZ horizontal plane (yaw around Y)
      const yaw = Math.atan2(-dz, dx);

      const newBeam: CadElement3D = {
        id: `custom-drawn-${Date.now()}-${idx}`,
        name: `${spec.shortLabel} (${Math.round(lengthMm)}mm)`,
        layer: 'custom',
        positionMm: [Math.round(midX), Math.round(midY), Math.round(midZ)],
        sizeMm: [Math.round(lengthMm), spec.defaultSectionMm[0], spec.defaultSectionMm[1]],
        rotationRad: [0, yaw, 0],
        material: config.material,
        profileType: activeProfileType,
        hollowProfile: activeProfileType !== 'solid-box',
        wallThicknessMm: spec.defaultWallMm,
        visible: true,
        locked: false,
        isParametric: false,
      };

      const nextCustom = [...customElements, newBeam];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newBeam.id,
        drawStartPointMm: null,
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

    arraySelectedElement: (count, axis, spacingMm) => {
      const clampedCount = Math.max(1, Math.min(20, Math.floor(count)));
      const { selectedId, customElements, parametricElements, config } = get();
      if (!selectedId) return;
      const source =
        customElements.find((e) => e.id === selectedId) ??
        parametricElements.find((e) => e.id === selectedId);
      if (!source) return;

      const history = pushHistory();
      const clones: CadElement3D[] = [];
      const baseTime = Date.now();

      for (let i = 1; i <= clampedCount; i++) {
        const nextPos: [number, number, number] = [...source.positionMm];
        nextPos[axis] += spacingMm * i;
        if (axis === 1) {
          nextPos[1] = Math.max(source.sizeMm[1] / 2, nextPos[1]);
        }
        clones.push({
          ...source,
          id: `custom-arr-${baseTime}-${i}`,
          name: `${source.name} [Array #${i}]`,
          layer: 'custom',
          isParametric: false,
          locked: false,
          positionMm: nextPos,
          sizeMm: [...source.sizeMm],
          rotationRad: [...source.rotationRad],
        });
      }

      const nextCustom = [...customElements, ...clones];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: clones[clones.length - 1]?.id ?? selectedId,
      });
    },

    mirrorSelectedElement: (axis) => {
      const { selectedId, customElements, parametricElements, config } = get();
      if (!selectedId) return;
      const source =
        customElements.find((e) => e.id === selectedId) ??
        parametricElements.find((e) => e.id === selectedId);
      if (!source) return;

      const history = pushHistory();
      const nextPos: [number, number, number] = [...source.positionMm];
      const nextRot: [number, number, number] = [...source.rotationRad];

      if (axis === 'x') {
        nextPos[0] = -nextPos[0];
        nextRot[2] = -nextRot[2];
      } else {
        nextPos[2] = -nextPos[2];
        nextRot[0] = -nextRot[0];
      }

      const mirrored: CadElement3D = {
        ...source,
        id: `custom-mirror-${Date.now()}`,
        name: `${source.name} (Espelho ${axis.toUpperCase()})`,
        layer: 'custom',
        isParametric: false,
        locked: false,
        positionMm: nextPos,
        sizeMm: [...source.sizeMm],
        rotationRad: nextRot,
      };

      const nextCustom = [...customElements, mirrored];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: mirrored.id,
      });
    },

    transformElement: (id, patch) => {
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1 || pool.customElements[idx].locked) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) => {
        if (i !== idx) return el;
        const nextSize: [number, number, number] = patch.sizeMm
          ? [
              Math.max(10, Math.round(patch.sizeMm[0])),
              Math.max(10, Math.round(patch.sizeMm[1])),
              Math.max(10, Math.round(patch.sizeMm[2])),
            ]
          : el.sizeMm;

        const nextPos: [number, number, number] = patch.positionMm
          ? [
              Math.round(patch.positionMm[0]),
              Math.max(nextSize[1] / 2, Math.round(patch.positionMm[1])),
              Math.round(patch.positionMm[2]),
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

      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    setElementMaterial: (id, material) => {
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx ? { ...el, material, customColorHex: undefined, surfaceFinish: undefined } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    setElementProfile: (id, profileType) => {
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx
          ? {
              ...el,
              profileType,
              hollowProfile: profileType !== 'solid-box',
            }
          : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    toggleElementLock: (id) => {
      const pool = resolveEditablePool(id);
      const nextCustom = pool.customElements.map((el) =>
        el.id === id ? { ...el, locked: !el.locked } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    nudgeSelectedElement: (axis, deltaMm) => {
      const { selectedId, snapMm } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const idx = pool.customElements.findIndex((e) => e.id === selectedId);
      if (idx === -1 || pool.customElements[idx].locked) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) => {
        if (i !== idx) return el;
        const nextPos: [number, number, number] = [...el.positionMm];
        nextPos[axis] = snapValue(nextPos[axis] + deltaMm, snapMm);
        if (axis === 1) {
          nextPos[1] = Math.max(el.sizeMm[1] / 2, nextPos[1]);
        }
        return { ...el, positionMm: nextPos };
      });
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    extrudeSelectedElement: (axis, deltaMm) => {
      const { selectedId, snapMm } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const idx = pool.customElements.findIndex((e) => e.id === selectedId);
      if (idx === -1 || pool.customElements[idx].locked) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) => {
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
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    deleteSelectedElement: () => {
      const { selectedId } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const exists = pool.customElements.some((e) => e.id === selectedId);
      if (!exists) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.filter((e) => e.id !== selectedId);
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: null,
      });
    },

    renameElement: (id, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const pool = resolveEditablePool(id);
      const nextCustom = pool.customElements.map((el) =>
        el.id === id ? { ...el, name: trimmed } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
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
