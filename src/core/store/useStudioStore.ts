/**
 * ForgeOS — CAD Studio State Store (Zustand)
 * Manages the 3D scene graph, parametric configuration, SketchUp-style tools
 * (Select, Move, Push/Pull Scale, Rotate, Tape Measure), camera presets,
 * millimeter snapping, layer visibility, per-element materials, and Undo/Redo history.
 */

import { create } from 'zustand';
import {
  BUILDER_HOTBAR_BLOCKS,
  CAD_MATERIALS,
  DEFAULT_LOAD_CONFIG,
  DEFAULT_MODEL_CONFIG,
  METAL_PROFILES,
  SHOWROOM_TEMPLATES,
  booleanIntersect3D,
  booleanUnion3D,
  buildParametricScene,
  computeFacePushPullPatch,
  computePointToPointPosition,
  createCatalogElement,
  cutOpeningInWall,
  decodeSceneFromHash,
  parseCopilotPrompt,
  snapElementPositionToNeighbors,
  type CadElement3D,
  type CadShapeType,
  type CadTemplateId,
  type CatalogPresetId,
  type ConstructionGuide3D,
  type CsgBooleanOp,
  type DisplayUnit,
  type IfcClassType,
  type LathePreset,
  type MetalProfileType,
  type ParametricModelConfig,
  type SceneLayerId,
  type StructuralLoadConfig,
  type SurfaceFinish,
} from '@/engine';
import type { BaseMaterial } from '@/core/types';
import { localStorageRepository } from '@/data/repositories/localStorageRepository';

export type StudioTool =
  | 'select'
  | 'place'
  | 'draw'
  | 'wall'
  | 'rect'
  | 'circle'
  | 'arc'
  | 'sweep'
  | 'polygon'
  | 'paint'
  | 'eyedropper'
  | 'move'
  | 'extrude'
  | 'rotate'
  | 'measure';
export type RenderMode = 'pbr' | 'clay' | 'stress' | 'xray' | 'wireframe';
export type LightingMood = 'day' | 'sunset' | 'night';
export type CameraPreset = 'iso' | 'front' | 'top' | 'right';
export type AppSurfaceMode = 'studio' | 'erp';

export interface CameraScene {
  id: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface ImportedModel3D {
  id: string;
  name: string;
  format: 'glb' | 'stl';
  url: string;
  positionMm: [number, number, number];
  scale: number;
}

export interface FloorplanUnderlay {
  dataUrl: string;
  widthMm: number;
  depthMm: number;
  opacity: number;
}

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
  hiddenElementIds: string[];

  // Interactive CAD tools & viewport state
  activeTool: StudioTool;
  activeBuilderSlot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  pendingCatalogPresetId: CatalogPresetId | null;
  builderRotationYRad: number;
  clipboardElements: CadElement3D[];
  activeProfileType: MetalProfileType;
  activePaintColorHex: string;
  activePaintFinish: SurfaceFinish;
  renderMode: RenderMode;
  lightingMood: LightingMood;
  cameraPreset: CameraPreset;
  cameraProjection: 'perspective' | 'orthographic';
  cameraFov: number;
  cameraRevision: number;
  selectedId: string | null;
  selectedIds: string[];
  snapMm: number;
  workplaneYmm: number;
  magneticSnapEnabled: boolean;
  projectTitle: string;
  displayUnit: DisplayUnit;
  proEngineeringMode: boolean;
  showDimensions: boolean;
  showGrid: boolean;
  showScaleFigure: boolean;
  showCenterOfGravity: boolean;
  structuralLoads: StructuralLoadConfig;
  wireframeMode: boolean;

  // 3D Tape Measure, Draw Start & Free Polygon Draft Points (millimeters)
  measurePoints: [number, number, number][];
  constructionGuides: ConstructionGuide3D[];
  showGuides: boolean;
  lastPushPullDeltaMm: number | null;
  pointMoveDraft: { elementId: string; fromPtMm: [number, number, number] } | null;
  drawStartPointMm: [number, number, number] | null;
  polygonDraftPointsMm: [number, number][];
  arcDraftPointsMm: [number, number, number][];
  sweepDraftPointsMm: [number, number, number][];

  // Saved Camera Scenes (SketchUp Scenes) & Imported External 3D Models (.GLB/.STL)
  savedScenes: CameraScene[];
  pendingCameraTarget: { pos: [number, number, number]; target: [number, number, number] } | null;
  importedModels: ImportedModel3D[];
  floorplanUnderlay: FloorplanUnderlay | null;

  // Real-Time Architectural Sun Study, Live 3D Section Cut, Exploded View, Cinema & Walkthrough
  sunStudyEnabled: boolean;
  sunHour: number; // 6 to 18
  sectionCutEnabled: boolean;
  sectionCutHeightMm: number;
  explodeFactor: number; // 0 to 1
  cinemaMode: boolean;
  walkMode: boolean;
  clientPresentationMode: boolean;

  // Undo / Redo history
  past: StudioSnapshot[];
  future: StudioSnapshot[];

  // Tool & Viewport Actions
  setTool: (tool: StudioTool) => void;
  setActiveBuilderSlot: (slot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9) => void;
  startCatalogPlacement: (presetId: CatalogPresetId) => void;
  clearCatalogPlacement: () => void;
  rotateBuilderGhost90: () => void;
  placeBuilderBlockAt: (positionMm: [number, number, number]) => void;
  removeElementById: (id: string) => void;
  selectAllElements: () => number;
  clearAllElements: () => void;
  copySelectedElements: () => number;
  pasteClipboardElements: () => number;
  setActiveProfileType: (profile: MetalProfileType) => void;
  setActivePaint: (hex: string, finish?: SurfaceFinish) => void;
  setRenderMode: (mode: RenderMode) => void;
  setLightingMood: (mood: LightingMood) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  toggleCameraProjection: () => void;
  setCameraFov: (fov: number) => void;
  setSelectedId: (id: string | null) => void;
  setSelectedIds: (ids: string[]) => void;
  toggleSelectId: (id: string, multi: boolean) => void;
  groupSelectedElements: () => void;
  ungroupSelectedElements: () => void;
  setSnapMm: (mm: number) => void;
  setWorkplaneYmm: (mm: number) => void;
  setWorkplaneFromSelectedTop: () => number | null;
  toggleMagneticSnap: () => void;
  setProjectTitle: (title: string) => void;
  setDisplayUnit: (unit: DisplayUnit) => void;
  toggleDimensions: () => void;
  toggleProEngineeringMode: () => void;
  toggleGrid: () => void;
  toggleScaleFigure: () => void;
  toggleCenterOfGravity: () => void;
  updateStructuralLoads: (patch: Partial<StructuralLoadConfig>) => void;
  toggleWireframe: () => void;
  toggleLayerVisibility: (layer: SceneLayerId) => void;
  hideElement: (id: string) => void;
  toggleElementHidden: (id: string) => void;
  isolateElement: (id: string) => void;
  unhideAllElements: () => void;
  focusSelectedElement: () => void;
  zoomExtents: () => void;
  addMeasurePoint: (pointMm: [number, number, number]) => void;
  clearMeasure: () => void;
  addConstructionGuide: (
    startMm: [number, number, number],
    endMm: [number, number, number],
    kind?: 'line' | 'angle',
    label?: string,
  ) => void;
  addProtractorGuide: (
    originMm: [number, number, number],
    angleDeg: number,
    lengthMm?: number,
  ) => void;
  clearConstructionGuides: () => void;
  toggleGuidesVisibility: () => void;
  pushPullElementFace: (
    id: string,
    faceAxis: 0 | 1 | 2,
    faceSign: 1 | -1,
    deltaMm: number,
  ) => void;
  setDrawStartPoint: (pt: [number, number, number] | null) => void;
  addPolygonVertex: (ptMm: [number, number]) => void;
  clearPolygonDraft: () => void;
  commitPolygonExtrude: (heightMm?: number) => void;
  addArcDraftPoint: (ptMm: [number, number, number]) => void;
  clearArcDraft: () => void;
  commitArcWall: (bulgePtMm: [number, number, number], heightMm?: number, thicknessMm?: number) => void;
  addSweepPoint: (ptMm: [number, number, number]) => void;
  clearSweepDraft: () => void;
  commitSweepTube: (radiusMm?: number) => void;
  setElementBevel: (id: string, bevelMm: number) => void;
  runBooleanOp: (op: 'subtract' | 'intersect' | 'union') => boolean;
  duplicateAboveSelected: () => void;
  toggleSunStudy: () => void;
  setSunHour: (hour: number) => void;
  toggleSectionCut: () => void;
  setSectionCutHeightMm: (mm: number) => void;
  setExplodeFactor: (factor: number) => void;
  toggleCinemaMode: () => void;
  toggleWalkMode: () => void;
  setClientPresentationMode: (enabled: boolean) => void;
  saveCameraScene: (name: string, pos: [number, number, number], target: [number, number, number]) => void;
  goToCameraScene: (id: string) => void;
  deleteCameraScene: (id: string) => void;
  clearPendingCamera: () => void;
  addImportedModel: (name: string, format: 'glb' | 'stl', url: string) => void;
  removeImportedModel: (id: string) => void;
  setFloorplanUnderlay: (underlay: FloorplanUnderlay) => void;
  updateFloorplanUnderlay: (patch: Partial<FloorplanUnderlay>) => void;
  clearFloorplanUnderlay: () => void;
  addLatheShape: (preset: LathePreset) => void;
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
  addDrawnRectangle: (
    cornerAMm: [number, number, number],
    cornerBMm: [number, number, number],
    heightMm?: number,
    planeNormal?: [number, number, number],
  ) => void;
  startPointMove: (elementId: string, fromPtMm: [number, number, number]) => void;
  commitPointMove: (toPtMm: [number, number, number]) => void;
  cancelPointMove: () => void;
  updatePolygonVertex: (id: string, vertexIndex: number, nextXZ: [number, number]) => void;
  addDrawnCircle: (
    centerMm: [number, number, number],
    radiusMm: number,
    heightMm?: number,
  ) => void;
  addArchitecturalLight: () => void;
  paintElement: (id: string, hex?: string, finish?: SurfaceFinish) => void;
  setElementCustomTexture: (
    id: string,
    dataUrl: string | undefined,
    repeat?: number,
  ) => void;
  sampleColorFromElement: (id: string) => string | null;
  clearElementCustomColor: (id: string) => void;
  alignSelectedToFloor: () => void;
  alignSelectedElements: (mode: 'center-x' | 'center-z' | 'floor' | 'stack-y') => void;
  cutOpeningWithSelected: () => boolean;
  unlockAllParametricElements: () => void;
  duplicateSelectedElement: () => void;
  duplicateElementAt: (
    id: string,
    patch: {
      positionMm: [number, number, number];
      sizeMm: [number, number, number];
      rotationRad: [number, number, number];
    },
  ) => void;
  makeComponentFromSelected: () => void;
  instantiateComponent: () => void;
  offsetSelectedElement: (insetMm?: number) => void;
  arraySelectedElement: (count: number, axis: 0 | 1 | 2, spacingMm: number) => void;
  radialArraySelectedElement: (
    count: number,
    radiusMm: number,
    totalAngleDeg?: number,
  ) => void;
  mirrorSelectedElement: (axis: 'x' | 'z') => void;
  setElementIfcClass: (id: string, ifcClass: IfcClassType) => void;
  setElementCallout: (id: string, note: string) => void;
  addText3DElement: (text: string) => void;
  addTerrainSandbox: () => void;
  sculptTerrain: (
    id: string,
    mode: 'hill' | 'valley' | 'flatten' | 'random',
    strengthMm?: number,
  ) => void;
  addCustomElementDirect: (el: CadElement3D) => void;
  transformElement: (
    id: string,
    patch: {
      positionMm?: [number, number, number];
      sizeMm?: [number, number, number];
      rotationRad?: [number, number, number];
    },
    useMagneticSnap?: boolean,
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
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#scene=')) {
    const shared = decodeSceneFromHash(window.location.hash);
    if (shared) return shared;
  }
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
const UNIT_STORAGE_KEY = 'forgeos:display-unit';
const initialDisplayUnit = localStorageRepository.load<DisplayUnit>(UNIT_STORAGE_KEY, 'mm');
const initialClientMode =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('mode') === 'client';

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
    hiddenElementIds: [],

    activeTool: 'select',
    activeBuilderSlot: 1,
    pendingCatalogPresetId: null,
    builderRotationYRad: 0,
    clipboardElements: [],
    activeProfileType: 'metalon-square',
    activePaintColorHex: '#89CFF0',
    activePaintFinish: 'satin',
    renderMode: 'pbr',
    lightingMood: 'day',
    cameraPreset: 'iso',
    cameraProjection: 'perspective',
    cameraFov: 38,
    cameraRevision: 0,
    selectedId: null,
    selectedIds: [],
    snapMm: 50,
    workplaneYmm: 0,
    magneticSnapEnabled: true,
    projectTitle:
      SHOWROOM_TEMPLATES.find((t) => t.id === initial.config.template)?.name ??
      initial.config.modelCode,
    displayUnit: initialDisplayUnit,
    proEngineeringMode: false,
    showDimensions: false,
    showGrid: true,
    showScaleFigure: true,
    showCenterOfGravity: false,
    structuralLoads: DEFAULT_LOAD_CONFIG,
    wireframeMode: false,

    measurePoints: [],
    constructionGuides: [],
    showGuides: true,
    lastPushPullDeltaMm: null,
    pointMoveDraft: null,
    drawStartPointMm: null,
    polygonDraftPointsMm: [],
    arcDraftPointsMm: [],
    sweepDraftPointsMm: [],

    savedScenes: [],
    pendingCameraTarget: null,
    importedModels: [],
    floorplanUnderlay: null,

    sunStudyEnabled: false,
    sunHour: 10.5,
    sectionCutEnabled: false,
    sectionCutHeightMm: 1600,
    explodeFactor: 0,
    cinemaMode: false,
    walkMode: false,
    clientPresentationMode: initialClientMode,

    past: [],
    future: [],

    setTool: (activeTool) =>
      set((s) => ({
        activeTool,
        pendingCatalogPresetId: activeTool === 'place' ? s.pendingCatalogPresetId : null,
        pointMoveDraft: activeTool === 'move' ? s.pointMoveDraft : null,
        measurePoints: activeTool === 'measure' ? s.measurePoints : [],
        drawStartPointMm:
          activeTool === 'draw' || activeTool === 'wall' || activeTool === 'rect'
            ? s.drawStartPointMm
            : null,
        polygonDraftPointsMm: activeTool === 'polygon' ? s.polygonDraftPointsMm : [],
      })),
    setActiveBuilderSlot: (activeBuilderSlot) =>
      set({ activeBuilderSlot, pendingCatalogPresetId: null, activeTool: 'place' }),
    startCatalogPlacement: (pendingCatalogPresetId) =>
      set({ pendingCatalogPresetId, builderRotationYRad: 0, activeTool: 'place' }),
    clearCatalogPlacement: () => set({ pendingCatalogPresetId: null }),
    rotateBuilderGhost90: () =>
      set((s) => ({
        builderRotationYRad: (s.builderRotationYRad + Math.PI / 2) % (Math.PI * 2),
      })),
    placeBuilderBlockAt: (positionMm) => {
      const {
        activeBuilderSlot,
        pendingCatalogPresetId,
        builderRotationYRad,
        config,
        customElements,
      } = get();
      const history = pushHistory();

      if (pendingCatalogPresetId) {
        const created = createCatalogElement(
          pendingCatalogPresetId,
          customElements.length + 1,
          positionMm,
          builderRotationYRad,
        );
        const nextCustom = [...customElements, created];
        persistSnapshot({ config, customElements: nextCustom });
        set({
          ...history,
          customElements: nextCustom,
          selectedId: created.id,
          selectedIds: [created.id],
        });
        return;
      }

      const preset =
        BUILDER_HOTBAR_BLOCKS.find((b) => b.slot === activeBuilderSlot) ??
        BUILDER_HOTBAR_BLOCKS[0];
      const id = `blk-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const safePos: [number, number, number] = [
        Number.isFinite(positionMm[0]) ? Math.round(positionMm[0]) : 0,
        Number.isFinite(positionMm[1])
          ? Math.max(Math.round(preset.sizeMm[1] / 2), Math.round(positionMm[1]))
          : Math.round(preset.sizeMm[1] / 2),
        Number.isFinite(positionMm[2]) ? Math.round(positionMm[2]) : 0,
      ];
      const created: CadElement3D = {
        id,
        name: `${preset.shortLabel} #${customElements.length + 1}`,
        shapeType: preset.shapeType,
        layer: 'custom',
        positionMm: safePos,
        sizeMm: [...preset.sizeMm] as [number, number, number],
        rotationRad: [0, builderRotationYRad, 0],
        material: preset.material,
        bevelMm: preset.bevelMm,
        isLightSource: preset.isLightSource,
        lightColorHex: preset.lightColorHex,
        lightIntensity: preset.lightIntensity,
        hollowProfile: false,
        wallThicknessMm: Math.min(200, preset.sizeMm[2]),
        visible: true,
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...customElements, created];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
      });
    },
    selectAllElements: () => {
      const { parametricElements, customElements, hiddenLayers, hiddenElementIds } = get();
      const visibleIds = [...parametricElements, ...customElements]
        .filter((e) => e.visible && !hiddenLayers[e.layer] && !hiddenElementIds.includes(e.id))
        .map((e) => e.id);
      set({
        selectedId: visibleIds[visibleIds.length - 1] ?? null,
        selectedIds: visibleIds,
      });
      return visibleIds.length;
    },
    clearAllElements: () => {
      const { config, parametricElements, customElements } = get();
      if (parametricElements.length === 0 && customElements.length === 0) return;
      const history = pushHistory();
      const nextConfig: ParametricModelConfig = {
        ...config,
        template: 'blank-canvas',
      };
      persistSnapshot({ config: nextConfig, customElements: [] });
      set({
        ...history,
        config: nextConfig,
        parametricElements: [],
        customElements: [],
        selectedId: null,
        selectedIds: [],
        hiddenElementIds: [],
      });
    },
    copySelectedElements: () => {
      const { selectedId, selectedIds, parametricElements, customElements } = get();
      const targetIds = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
      if (targetIds.length === 0) return 0;
      const all = [...parametricElements, ...customElements];
      const copied = all
        .filter((e) => targetIds.includes(e.id))
        .map((e) => ({
          ...e,
          positionMm: [...e.positionMm] as [number, number, number],
          sizeMm: [...e.sizeMm] as [number, number, number],
          rotationRad: [...e.rotationRad] as [number, number, number],
        }));
      set({ clipboardElements: copied });
      return copied.length;
    },
    pasteClipboardElements: () => {
      const { clipboardElements, config, customElements } = get();
      if (clipboardElements.length === 0) return 0;
      const history = pushHistory();
      const stamp = Date.now();
      const pasted = clipboardElements.map((el, idx) => ({
        ...el,
        id: `paste-${stamp}-${idx}-${Math.floor(Math.random() * 1000)}`,
        name: `${el.name.replace(/ \(Cópia\)$/, '')} (Cópia)`,
        layer: 'custom' as SceneLayerId,
        isParametric: false,
        locked: false,
        positionMm: [
          Math.round(el.positionMm[0] + 300),
          Math.round(el.positionMm[1]),
          Math.round(el.positionMm[2] + 300),
        ] as [number, number, number],
        sizeMm: [...el.sizeMm] as [number, number, number],
        rotationRad: [...el.rotationRad] as [number, number, number],
      }));
      const nextCustom = [...customElements, ...pasted];
      const pastedIds = pasted.map((p) => p.id);
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: pastedIds[pastedIds.length - 1] ?? null,
        selectedIds: pastedIds,
      });
      return pasted.length;
    },
    removeElementById: (id) => {
      const pool = resolveEditablePool(id);
      if (!pool.customElements.some((e) => e.id === id)) return;
      const history = pushHistory();
      const nextCustom = pool.customElements.filter((e) => e.id !== id);
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set((s) => {
        const nextSelectedIds = s.selectedIds.filter((x) => x !== id);
        return {
          ...history,
          config: pool.config,
          parametricElements: pool.parametricElements,
          customElements: nextCustom,
          selectedId: s.selectedId === id ? (nextSelectedIds[0] ?? null) : s.selectedId,
          selectedIds: nextSelectedIds,
        };
      });
    },
    setActiveProfileType: (activeProfileType) => set({ activeProfileType }),
    setActivePaint: (hex, finish) =>
      set((s) => ({
        activePaintColorHex: hex,
        activePaintFinish: finish ?? s.activePaintFinish,
      })),
    setRenderMode: (renderMode) =>
      set({ renderMode, wireframeMode: renderMode === 'wireframe' }),
    setLightingMood: (lightingMood) => set({ lightingMood }),
    setCameraPreset: (cameraPreset) =>
      set((s) => ({
        cameraPreset,
        cameraRevision: s.cameraRevision + 1,
        pendingCameraTarget: null,
      })),
    toggleCameraProjection: () =>
      set((s) => ({
        cameraProjection:
          s.cameraProjection === 'perspective' ? 'orthographic' : 'perspective',
      })),
    setCameraFov: (fov) =>
      set({
        cameraFov: Math.max(20, Math.min(85, Math.round(fov))),
      }),
    setSelectedId: (selectedId) =>
      set({ selectedId, selectedIds: selectedId ? [selectedId] : [] }),
    setSelectedIds: (ids) => {
      const unique = Array.from(new Set(ids));
      set({
        selectedId: unique[unique.length - 1] ?? null,
        selectedIds: unique,
      });
    },
    toggleSelectId: (id, multi) => {
      const { parametricElements, customElements, selectedIds } = get();
      const all = [...parametricElements, ...customElements];
      const clicked = all.find((e) => e.id === id);
      const groupMembers = clicked?.groupId
        ? all.filter((e) => e.groupId === clicked.groupId).map((e) => e.id)
        : [id];

      if (!multi) {
        set({ selectedId: id, selectedIds: groupMembers });
        return;
      }

      const exists = selectedIds.includes(id);
      const next = exists
        ? selectedIds.filter((x) => !groupMembers.includes(x))
        : Array.from(new Set([...selectedIds, ...groupMembers]));
      set({ selectedId: next[next.length - 1] ?? null, selectedIds: next });
    },
    groupSelectedElements: () => {
      const { selectedIds } = get();
      if (selectedIds.length < 2) return;
      const pool = resolveEditablePool(selectedIds[0]);
      const history = pushHistory();
      const groupId = `grp-${Date.now()}`;
      const nextCustom = pool.customElements.map((el) =>
        selectedIds.includes(el.id) ? { ...el, groupId } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },
    ungroupSelectedElements: () => {
      const { selectedIds } = get();
      if (selectedIds.length === 0) return;
      const pool = resolveEditablePool(selectedIds[0]);
      const history = pushHistory();
      const nextCustom = pool.customElements.map((el) =>
        selectedIds.includes(el.id) ? { ...el, groupId: undefined } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },
    setSnapMm: (snapMm) => set({ snapMm }),
    setWorkplaneYmm: (mm) =>
      set({ workplaneYmm: Math.max(0, Math.min(20000, Math.round(mm))) }),
    setWorkplaneFromSelectedTop: () => {
      const { selectedId, parametricElements, customElements } = get();
      if (!selectedId) return null;
      const el =
        customElements.find((e) => e.id === selectedId) ??
        parametricElements.find((e) => e.id === selectedId);
      if (!el) return null;
      const topY = Math.max(0, Math.round(el.positionMm[1] + el.sizeMm[1] / 2));
      set({ workplaneYmm: topY });
      return topY;
    },
    toggleMagneticSnap: () => set((s) => ({ magneticSnapEnabled: !s.magneticSnapEnabled })),
    setProjectTitle: (title) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      set((s) => ({
        projectTitle: trimmed,
        config: { ...s.config, modelCode: trimmed.slice(0, 36) },
      }));
    },
    setDisplayUnit: (displayUnit) => {
      localStorageRepository.save(UNIT_STORAGE_KEY, displayUnit);
      set({ displayUnit });
    },
    toggleDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
    toggleProEngineeringMode: () => set((s) => ({ proEngineeringMode: !s.proEngineeringMode })),
    toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
    toggleScaleFigure: () => set((s) => ({ showScaleFigure: !s.showScaleFigure })),
    toggleCenterOfGravity: () => set((s) => ({ showCenterOfGravity: !s.showCenterOfGravity })),
    updateStructuralLoads: (patch) =>
      set((s) => ({ structuralLoads: { ...s.structuralLoads, ...patch } })),
    toggleWireframe: () =>
      set((s) => {
        const nextWf = !s.wireframeMode;
        return { wireframeMode: nextWf, renderMode: nextWf ? 'wireframe' : 'pbr' };
      }),
    toggleLayerVisibility: (layer) =>
      set((s) => ({
        hiddenLayers: { ...s.hiddenLayers, [layer]: !s.hiddenLayers[layer] },
      })),

    hideElement: (id) =>
      set((s) => ({
        hiddenElementIds: s.hiddenElementIds.includes(id)
          ? s.hiddenElementIds
          : [...s.hiddenElementIds, id],
        selectedId: s.selectedId === id ? null : s.selectedId,
        selectedIds: s.selectedIds.filter((x) => x !== id),
      })),
    toggleElementHidden: (id) =>
      set((s) => {
        const isHidden = s.hiddenElementIds.includes(id);
        return {
          hiddenElementIds: isHidden
            ? s.hiddenElementIds.filter((x) => x !== id)
            : [...s.hiddenElementIds, id],
          selectedId: !isHidden && s.selectedId === id ? null : s.selectedId,
          selectedIds: !isHidden ? s.selectedIds.filter((x) => x !== id) : s.selectedIds,
        };
      }),

    isolateElement: (id) =>
      set((s) => {
        const allIds = [...s.parametricElements, ...s.customElements].map((e) => e.id);
        return {
          hiddenElementIds: allIds.filter((x) => x !== id),
          selectedId: id,
          selectedIds: [id],
        };
      }),

    unhideAllElements: () => set({ hiddenElementIds: [] }),

    focusSelectedElement: () => {
      const { selectedId, parametricElements, customElements } = get();
      if (!selectedId) {
        get().zoomExtents();
        return;
      }
      const el =
        customElements.find((e) => e.id === selectedId) ??
        parametricElements.find((e) => e.id === selectedId);
      if (!el) return;

      const cx = el.positionMm[0] * 0.001;
      const cy = el.positionMm[1] * 0.001;
      const cz = el.positionMm[2] * 0.001;
      const radius = Math.max(el.sizeMm[0], el.sizeMm[1], el.sizeMm[2]) * 0.001;
      const dist = Math.max(1.8, radius * 2.1);

      set({
        pendingCameraTarget: {
          pos: [cx + dist * 0.72, cy + dist * 0.55, cz + dist * 0.82],
          target: [cx, cy, cz],
        },
      });
    },

    zoomExtents: () => {
      const { parametricElements, customElements, hiddenLayers, hiddenElementIds } = get();
      const visible = [...parametricElements, ...customElements].filter(
        (e) => e.visible && !hiddenLayers[e.layer] && !hiddenElementIds.includes(e.id),
      );
      if (visible.length === 0) {
        set({ pendingCameraTarget: { pos: [5.5, 3.6, 6.8], target: [0, 1.3, 0] } });
        return;
      }

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;

      for (const el of visible) {
        minX = Math.min(minX, el.positionMm[0] - el.sizeMm[0] / 2);
        maxX = Math.max(maxX, el.positionMm[0] + el.sizeMm[0] / 2);
        minY = Math.min(minY, el.positionMm[1] - el.sizeMm[1] / 2);
        maxY = Math.max(maxY, el.positionMm[1] + el.sizeMm[1] / 2);
        minZ = Math.min(minZ, el.positionMm[2] - el.sizeMm[2] / 2);
        maxZ = Math.max(maxZ, el.positionMm[2] + el.sizeMm[2] / 2);
      }

      const cx = ((minX + maxX) / 2) * 0.001;
      const cy = ((minY + maxY) / 2) * 0.001;
      const cz = ((minZ + maxZ) / 2) * 0.001;
      const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ) * 0.001;
      const dist = Math.max(3.2, span * 1.15);

      set({
        pendingCameraTarget: {
          pos: [cx + dist * 0.75, cy + dist * 0.55, cz + dist * 0.88],
          target: [cx, cy, cz],
        },
      });
    },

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
    addConstructionGuide: (startMm, endMm, kind = 'line', label) =>
      set((s) => ({
        showGuides: true,
        constructionGuides: [
          ...s.constructionGuides,
          {
            id: `guide-${Date.now()}-${s.constructionGuides.length + 1}`,
            startMm: [...startMm] as [number, number, number],
            endMm: [...endMm] as [number, number, number],
            kind,
            label,
          },
        ],
      })),
    addProtractorGuide: (originMm, angleDeg, lengthMm = 5000) => {
      const rad = (angleDeg * Math.PI) / 180;
      const endMm: [number, number, number] = [
        Math.round(originMm[0] + Math.cos(rad) * lengthMm),
        originMm[1],
        Math.round(originMm[2] - Math.sin(rad) * lengthMm),
      ];
      get().addConstructionGuide(originMm, endMm, 'angle', `${angleDeg}°`);
    },
    clearConstructionGuides: () => set({ constructionGuides: [] }),
    toggleGuidesVisibility: () => set((s) => ({ showGuides: !s.showGuides })),
    pushPullElementFace: (id, faceAxis, faceSign, deltaMm) => {
      if (Math.abs(deltaMm) < 1) return;
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1 || pool.customElements[idx].locked) return;

      const src = pool.customElements[idx];
      const patch = computeFacePushPullPatch(src, faceAxis, faceSign, deltaMm);
      if (patch.appliedDeltaMm === 0) return;

      const compId = src.componentId;
      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) => {
        if (i === idx) {
          return { ...el, sizeMm: patch.sizeMm, positionMm: patch.positionMm };
        }
        if (compId && el.componentId === compId) {
          return { ...el, sizeMm: [...patch.sizeMm] as [number, number, number] };
        }
        return el;
      });
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        lastPushPullDeltaMm: patch.appliedDeltaMm,
      });
    },
    setDrawStartPoint: (drawStartPointMm) => set({ drawStartPointMm }),
    addPolygonVertex: (ptMm) =>
      set((s) => ({ polygonDraftPointsMm: [...s.polygonDraftPointsMm, ptMm] })),
    clearPolygonDraft: () => set({ polygonDraftPointsMm: [] }),
    commitPolygonExtrude: (heightMm = 200) => {
      const { polygonDraftPointsMm, customElements, config } = get();
      if (polygonDraftPointsMm.length < 3) return;

      const history = pushHistory();
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const [x, z] of polygonDraftPointsMm) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const localPts: [number, number][] = polygonDraftPointsMm.map(([x, z]) => [
        Math.round(x - cx),
        Math.round(z - cz),
      ]);

      const h = Math.max(40, Math.round(heightMm));
      const newPoly: CadElement3D = {
        id: `custom-poly-${Date.now()}`,
        name: `Polígono 3D (${polygonDraftPointsMm.length} vértices)`,
        layer: 'custom',
        positionMm: [Math.round(cx), Math.round(h / 2), Math.round(cz)],
        sizeMm: [Math.max(100, Math.round(maxX - minX)), h, Math.max(100, Math.round(maxZ - minZ))],
        rotationRad: [0, 0, 0],
        material: config.material,
        shapeType: 'polygon',
        polygonPointsMm: localPts,
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: h,
        visible: true,
        locked: false,
        isParametric: false,
      };

      const nextCustom = [...customElements, newPoly];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newPoly.id,
        selectedIds: [newPoly.id],
        polygonDraftPointsMm: [],
        activeTool: 'move',
      });
    },

    toggleSunStudy: () => set((s) => ({ sunStudyEnabled: !s.sunStudyEnabled })),
    setSunHour: (sunHour) => set({ sunHour: Math.max(6, Math.min(18, sunHour)) }),
    toggleSectionCut: () => set((s) => ({ sectionCutEnabled: !s.sectionCutEnabled })),
    setSectionCutHeightMm: (sectionCutHeightMm) =>
      set({ sectionCutHeightMm: Math.max(200, Math.min(5000, sectionCutHeightMm)) }),
    setExplodeFactor: (explodeFactor) =>
      set({ explodeFactor: Math.max(0, Math.min(1, explodeFactor)) }),
    toggleCinemaMode: () => set((s) => ({ cinemaMode: !s.cinemaMode, walkMode: false })),
    toggleWalkMode: () => set((s) => ({ walkMode: !s.walkMode, cinemaMode: false })),
    setClientPresentationMode: (clientPresentationMode) => set({ clientPresentationMode }),

    saveCameraScene: (name, position, target) =>
      set((s) => ({
        savedScenes: [
          ...s.savedScenes,
          { id: `scene-${Date.now()}`, name: name.trim() || `Cena ${s.savedScenes.length + 1}`, position, target },
        ],
      })),
    goToCameraScene: (id) => {
      const scene = get().savedScenes.find((sc) => sc.id === id);
      if (!scene) return;
      set({ pendingCameraTarget: { pos: scene.position, target: scene.target } });
    },
    deleteCameraScene: (id) =>
      set((s) => ({ savedScenes: s.savedScenes.filter((sc) => sc.id !== id) })),
    clearPendingCamera: () => set({ pendingCameraTarget: null }),

    addImportedModel: (name, format, url) =>
      set((s) => ({
        importedModels: [
          ...s.importedModels,
          {
            id: `imp-${Date.now()}`,
            name,
            format,
            url,
            positionMm: [0, 0, 1200],
            scale: 1,
          },
        ],
      })),
    removeImportedModel: (id) =>
      set((s) => ({ importedModels: s.importedModels.filter((m) => m.id !== id) })),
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
        polygon: {
          name: `Polígono #${idx}`,
          size: [1500, 200, 1500],
          y: 100,
          mat: config.material,
        },
        arch: {
          name: `Arco Arquitetônico #${idx}`,
          size: [2200, 2600, 280],
          y: 1300,
          mat: 'travertine-marble',
        },
        torus: {
          name: `Anel / Aro 3D #${idx}`,
          size: [1200, 1200, 220],
          y: 600,
          mat: 'brushed-brass',
        },
        cone: {
          name: `Cone / Cúpula #${idx}`,
          size: [1400, 1800, 1400],
          y: 900,
          mat: 'terracotta-brick',
        },
        stairs: {
          name: `Escada Reta #${idx}`,
          size: [1100, 2800, 3200],
          y: 1400,
          mat: 'concrete',
        },
        capsule: {
          name: `Cápsula Orgânica #${idx}`,
          size: [600, 1400, 600],
          y: 700,
          mat: 'plaster-white',
        },
        terrain: {
          name: `Terreno Sandbox #${idx}`,
          size: [8000, 600, 8000],
          y: 0,
          mat: 'plaster-white',
        },
        text3d: {
          name: `Letreiro 3D #${idx}`,
          size: [2200, 480, 90],
          y: 1600,
          mat: 'brushed-brass',
        },
        lathe: {
          name: `Peça Torneada 3D #${idx}`,
          size: [600, 900, 600],
          y: 450,
          mat: 'travertine-marble',
        },
        'arc-wall': {
          name: `Parede Curva #${idx}`,
          size: [3000, 2800, 180],
          y: 1400,
          mat: 'plaster-white',
        },
        'tube-sweep': {
          name: `Tubo / Corrimão 3D #${idx}`,
          size: [2000, 900, 600],
          y: 450,
          mat: 'brushed-brass',
        },
        'csg-mesh': {
          name: `Sólido Booleano #${idx}`,
          size: [1000, 1000, 1000],
          y: 500,
          mat: config.material,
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

      const targetCompId = pool.customElements[idx].componentId;
      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx || (targetCompId && el.componentId === targetCompId)
          ? { ...el, customColorHex: colorHex, surfaceFinish: surfFinish }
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

    setElementCustomTexture: (id, dataUrl, repeat) => {
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1) return;

      const targetCompId = pool.customElements[idx].componentId;
      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx || (targetCompId && el.componentId === targetCompId)
          ? {
              ...el,
              customTextureUrl: dataUrl,
              textureRepeat: repeat ?? el.textureRepeat ?? 1,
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

    addDrawnCircle: (centerMm, radiusMm, heightMm = 200) => {
      const safeRadius = Math.max(50, Math.round(radiusMm));
      const diameter = safeRadius * 2;
      const h = Math.max(20, Math.round(heightMm));
      const history = pushHistory();
      const { customElements, config, workplaneYmm } = get();
      const idx = customElements.length + 1;

      const newEl: CadElement3D = {
        id: `custom-circle-${Date.now()}-${idx}`,
        name: `Círculo / Cilindro 3D #${idx}`,
        layer: 'custom',
        positionMm: [Math.round(centerMm[0]), Math.round(workplaneYmm + h / 2), Math.round(centerMm[2])],
        sizeMm: [diameter, h, diameter],
        rotationRad: [0, 0, 0],
        material: config.material,
        shapeType: 'cylinder',
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: h,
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
        selectedIds: [newEl.id],
        drawStartPointMm: null,
      });
    },

    radialArraySelectedElement: (count, radiusMm, totalAngleDeg = 360) => {
      const { selectedId } = get();
      if (!selectedId || count < 2) return;
      const pool = resolveEditablePool(selectedId);
      const src = pool.customElements.find((e) => e.id === selectedId);
      if (!src) return;

      const history = pushHistory();
      const safeCount = Math.min(36, Math.max(2, Math.round(count)));
      const rad = Math.max(200, Math.round(radiusMm));
      const totalRad = (totalAngleDeg * Math.PI) / 180;
      const stepRad = totalAngleDeg >= 360 ? totalRad / safeCount : totalRad / (safeCount - 1);
      const [cx, cy, cz] = src.positionMm;

      const clones: CadElement3D[] = [];
      for (let i = 1; i < safeCount; i++) {
        const angle = i * stepRad;
        const nx = Math.round(cx + Math.cos(angle) * rad - rad);
        const nz = Math.round(cz + Math.sin(angle) * rad);
        clones.push({
          ...src,
          id: `radial-${Date.now()}-${i}`,
          name: `${src.name} (R${i + 1})`,
          positionMm: [nx, cy, nz],
          sizeMm: [...src.sizeMm] as [number, number, number],
          rotationRad: [src.rotationRad[0], src.rotationRad[1] - angle, src.rotationRad[2]],
          locked: false,
          isParametric: false,
        });
      }

      const nextCustom = [...pool.customElements, ...clones];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    setElementIfcClass: (id, ifcClass) => {
      const pool = resolveEditablePool(id);
      const nextCustom = pool.customElements.map((el) =>
        el.id === id ? { ...el, ifcClass } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    setElementCallout: (id, note) => {
      const pool = resolveEditablePool(id);
      const trimmed = note.trim();
      const nextCustom = pool.customElements.map((el) =>
        el.id === id ? { ...el, calloutNote: trimmed || undefined } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    addText3DElement: (text) => {
      const clean = text.trim() || 'FORGEOS';
      const history = pushHistory();
      const { customElements } = get();
      const idx = customElements.length + 1;
      const widthMm = Math.max(1200, Math.min(5000, clean.length * 240));

      const newEl: CadElement3D = {
        id: `text3d-${Date.now()}-${idx}`,
        name: `Texto 3D "${clean}"`,
        layer: 'custom',
        positionMm: [0, 1800, 900],
        sizeMm: [widthMm, 480, 90],
        rotationRad: [0, 0, 0],
        material: 'brushed-brass',
        shapeType: 'text3d',
        textContent: clean,
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: 90,
        visible: true,
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...customElements, newEl];
      persistSnapshot({ config: get().config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newEl.id,
        selectedIds: [newEl.id],
        activeTool: 'move',
      });
    },

    addTerrainSandbox: () => {
      const history = pushHistory();
      const { customElements } = get();
      const idx = customElements.length + 1;
      const heights = Array.from({ length: 81 }, (_, i) => {
        const gx = (i % 9) - 4;
        const gz = Math.floor(i / 9) - 4;
        const dist = Math.hypot(gx, gz);
        return Math.round(Math.max(0, 420 - dist * 90));
      });
      const newEl: CadElement3D = {
        id: `terrain-${Date.now()}-${idx}`,
        name: `Terreno Sandbox #${idx}`,
        layer: 'custom',
        positionMm: [0, 0, 0],
        sizeMm: [9000, 600, 9000],
        rotationRad: [0, 0, 0],
        material: 'plaster-white',
        customColorHex: '#5B8A57',
        shapeType: 'terrain',
        ifcClass: 'IfcSite',
        terrainHeightsMm: heights,
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: 100,
        visible: true,
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...customElements, newEl];
      persistSnapshot({ config: get().config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newEl.id,
        selectedIds: [newEl.id],
      });
    },

    sculptTerrain: (id, mode, strengthMm = 280) => {
      const pool = resolveEditablePool(id);
      const target = pool.customElements.find((e) => e.id === id);
      if (!target || target.shapeType !== 'terrain') return;

      const prev =
        target.terrainHeightsMm && target.terrainHeightsMm.length === 81
          ? target.terrainHeightsMm
          : new Array<number>(81).fill(0);

      const nextHeights = prev.map((h, i) => {
        const gx = (i % 9) - 4;
        const gz = Math.floor(i / 9) - 4;
        const falloff = Math.max(0, 1 - Math.hypot(gx, gz) / 4.6);
        if (mode === 'hill') return Math.round(h + falloff * strengthMm);
        if (mode === 'valley') return Math.round(h - falloff * strengthMm);
        if (mode === 'flatten') return Math.round(h * 0.25);
        return Math.round(
          Math.sin(gx * 0.9 + h * 0.01) * strengthMm + Math.cos(gz * 0.8) * (strengthMm * 0.7),
        );
      });

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el) =>
        el.id === id ? { ...el, terrainHeightsMm: nextHeights } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    addCustomElementDirect: (el) => {
      const history = pushHistory();
      const { customElements, config } = get();
      const nextCustom = [...customElements, el];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: el.id,
        selectedIds: [el.id],
      });
    },

    setFloorplanUnderlay: (floorplanUnderlay) => set({ floorplanUnderlay }),
    updateFloorplanUnderlay: (patch) =>
      set((s) => ({
        floorplanUnderlay: s.floorplanUnderlay ? { ...s.floorplanUnderlay, ...patch } : null,
      })),
    clearFloorplanUnderlay: () => set({ floorplanUnderlay: null }),

    addArcDraftPoint: (ptMm) =>
      set((s) => ({ arcDraftPointsMm: [...s.arcDraftPointsMm.slice(0, 1), ptMm] })),
    clearArcDraft: () => set({ arcDraftPointsMm: [] }),
    commitArcWall: (bulgePtMm, heightMm = 2800, thicknessMm = 180) => {
      const { arcDraftPointsMm, customElements, config } = get();
      if (arcDraftPointsMm.length < 2) return;
      const [start, end] = arcDraftPointsMm;
      const history = pushHistory();
      const idx = customElements.length + 1;

      // Quadratic Bezier control point passing near bulgePtMm at t=0.5: C = 2*B - 0.5*(P0 + P2)
      const cx = 2 * bulgePtMm[0] - 0.5 * (start[0] + end[0]);
      const cz = 2 * bulgePtMm[2] - 0.5 * (start[2] + end[2]);
      const span = Math.max(400, Math.round(Math.hypot(end[0] - start[0], end[2] - start[2])));

      const newEl: CadElement3D = {
        id: `arc-wall-${Date.now()}-${idx}`,
        name: `Parede Curva #${idx}`,
        layer: 'custom',
        positionMm: [Math.round(start[0]), Math.round(heightMm / 2), Math.round(start[2])],
        sizeMm: [span, heightMm, thicknessMm],
        rotationRad: [0, 0, 0],
        material: 'plaster-white',
        shapeType: 'arc-wall',
        ifcClass: 'IfcWall',
        arcControlPointMm: [Math.round(cx - start[0]), Math.round(cz - start[2])],
        arcEndPointMm: [Math.round(end[0] - start[0]), Math.round(end[2] - start[2])],
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: thicknessMm,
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
        selectedIds: [newEl.id],
        arcDraftPointsMm: [],
      });
    },

    addSweepPoint: (ptMm) =>
      set((s) => ({ sweepDraftPointsMm: [...s.sweepDraftPointsMm, ptMm] })),
    clearSweepDraft: () => set({ sweepDraftPointsMm: [] }),
    commitSweepTube: (radiusMm = 45) => {
      const { sweepDraftPointsMm, customElements, config } = get();
      if (sweepDraftPointsMm.length < 2) return;
      const history = pushHistory();
      const idx = customElements.length + 1;

      const origin = sweepDraftPointsMm[0];
      const relPath: [number, number, number][] = sweepDraftPointsMm.map(([x, y, z]) => [
        Math.round(x - origin[0]),
        Math.round(y - origin[1]),
        Math.round(z - origin[2]),
      ]);

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, y, z] of sweepDraftPointsMm) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }

      const newEl: CadElement3D = {
        id: `sweep-${Date.now()}-${idx}`,
        name: `Follow Me Tubo #${idx}`,
        layer: 'custom',
        positionMm: [Math.round(origin[0]), Math.round(origin[1] + radiusMm), Math.round(origin[2])],
        sizeMm: [
          Math.max(200, Math.round(maxX - minX + radiusMm * 2)),
          Math.max(radiusMm * 2, Math.round(maxY - minY + radiusMm * 2)),
          Math.max(200, Math.round(maxZ - minZ + radiusMm * 2)),
        ],
        rotationRad: [0, 0, 0],
        material: config.material,
        shapeType: 'tube-sweep',
        sweepPathMm: relPath,
        tubeRadiusMm: Math.max(15, Math.round(radiusMm)),
        profileType: 'round-tube',
        hollowProfile: true,
        wallThicknessMm: 3,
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
        selectedIds: [newEl.id],
        sweepDraftPointsMm: [],
      });
    },

    setElementBevel: (id, bevelMm) => {
      const clamped = Math.max(0, Math.min(120, Math.round(bevelMm)));
      const pool = resolveEditablePool(id);
      const target = pool.customElements.find((e) => e.id === id);
      if (!target) return;
      const compId = target.componentId;
      const nextCustom = pool.customElements.map((el) =>
        el.id === id || (compId && el.componentId === compId)
          ? { ...el, bevelMm: clamped }
          : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    runBooleanOp: (op: CsgBooleanOp) => {
      const { selectedIds } = get();
      if (selectedIds.length < 2) return false;
      const pool = resolveEditablePool(selectedIds[0]);
      const a = pool.customElements.find((e) => e.id === selectedIds[0]);
      const b = pool.customElements.find((e) => e.id === selectedIds[1]);
      if (!a || !b) return false;

      // True non-destructive BVH-CSG Mesh Boolean (supports cylinders, spheres, curved walls, arches & recursive CSG!)
      const opLabel = op === 'subtract' ? 'Subtração' : op === 'intersect' ? 'Interseção' : 'União';
      const csgElement: CadElement3D = {
        ...a,
        id: `csg-${op}-${Date.now()}`,
        name: `${a.name} (${opLabel} 3D)`,
        positionMm: [...a.positionMm] as [number, number, number],
        sizeMm:
          op === 'union'
            ? booleanUnion3D(a, b).sizeMm
            : op === 'intersect'
              ? (booleanIntersect3D(a, b)?.sizeMm ?? ([...a.sizeMm] as [number, number, number]))
              : ([...a.sizeMm] as [number, number, number]),
        rotationRad: [0, 0, 0],
        shapeType: 'csg-mesh',
        csgRecipe: {
          op,
          base: {
            ...a,
            positionMm: [...a.positionMm] as [number, number, number],
            sizeMm: [...a.sizeMm] as [number, number, number],
            rotationRad: [...a.rotationRad] as [number, number, number],
          },
          tool: {
            ...b,
            positionMm: [...b.positionMm] as [number, number, number],
            sizeMm: [...b.sizeMm] as [number, number, number],
            rotationRad: [...b.rotationRad] as [number, number, number],
          },
        },
        profileType: 'solid-box',
        hollowProfile: false,
        locked: false,
        isParametric: false,
      };

      const history = pushHistory();
      const remaining = pool.customElements.filter((e) => e.id !== a.id && e.id !== b.id);
      const nextCustom = [...remaining, csgElement];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: csgElement.id,
        selectedIds: [csgElement.id],
      });
      return true;
    },

    duplicateAboveSelected: () => {
      const { selectedId } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const src = pool.customElements.find((e) => e.id === selectedId);
      if (!src) return;

      const history = pushHistory();
      const clone: CadElement3D = {
        ...src,
        id: `stack-${Date.now()}`,
        name: `${src.name} (Acima)`,
        positionMm: [
          src.positionMm[0],
          Math.round(src.positionMm[1] + src.sizeMm[1]),
          src.positionMm[2],
        ],
        sizeMm: [...src.sizeMm] as [number, number, number],
        rotationRad: [...src.rotationRad] as [number, number, number],
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...pool.customElements, clone];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: clone.id,
        selectedIds: [clone.id],
      });
    },

    duplicateElementAt: (id, patch) => {
      const pool = resolveEditablePool(id);
      const src = pool.customElements.find((e) => e.id === id);
      if (!src) return;
      const history = pushHistory();
      const clone: CadElement3D = {
        ...src,
        id: `altclone-${Date.now()}`,
        name: `${src.name} (Cópia)`,
        positionMm: [
          Math.round(patch.positionMm[0]),
          Math.max(Math.round(patch.sizeMm[1] / 2), Math.round(patch.positionMm[1])),
          Math.round(patch.positionMm[2]),
        ],
        sizeMm: [
          Math.max(20, Math.round(patch.sizeMm[0])),
          Math.max(20, Math.round(patch.sizeMm[1])),
          Math.max(20, Math.round(patch.sizeMm[2])),
        ],
        rotationRad: [...patch.rotationRad] as [number, number, number],
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...pool.customElements, clone];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: clone.id,
        selectedIds: [clone.id],
      });
    },

    addLatheShape: (preset) => {
      const history = pushHistory();
      const { customElements, config } = get();
      const idx = customElements.length + 1;

      const presets: Record<
        LathePreset,
        { name: string; size: [number, number, number]; mat: BaseMaterial }
      > = {
        vase: { name: `Vaso Torneado #${idx}`, size: [480, 720, 480], mat: 'terracotta-brick' },
        column: { name: `Coluna Clássica #${idx}`, size: [520, 2800, 520], mat: 'travertine-marble' },
        dome: { name: `Cúpula / Lustre #${idx}`, size: [1800, 900, 1800], mat: 'brushed-brass' },
        pedestal: { name: `Mesa Pedestal #${idx}`, size: [1100, 780, 1100], mat: 'oak-wood' },
      };

      const spec = presets[preset];
      const newEl: CadElement3D = {
        id: `lathe-${preset}-${Date.now()}-${idx}`,
        name: spec.name,
        layer: 'custom',
        positionMm: [((idx % 3) - 1) * 700, Math.round(spec.size[1] / 2), 900],
        sizeMm: spec.size,
        rotationRad: [0, 0, 0],
        material: spec.mat,
        shapeType: 'lathe',
        lathePreset: preset,
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: 80,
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
        selectedIds: [newEl.id],
        activeTool: 'move',
      });
    },

    sampleColorFromElement: (id) => {
      const { parametricElements, customElements } = get();
      const target =
        customElements.find((e) => e.id === id) ??
        parametricElements.find((e) => e.id === id);
      if (!target) return null;
      const sampledHex = target.customColorHex ?? CAD_MATERIALS[target.material].colorHex;
      const sampledFinish = target.surfaceFinish ?? 'satin';
      set({
        activePaintColorHex: sampledHex,
        activePaintFinish: sampledFinish,
        activeTool: 'paint',
      });
      return sampledHex;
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

    alignSelectedElements: (mode) => {
      const { selectedIds } = get();
      if (selectedIds.length === 0) return;
      const pool = resolveEditablePool(selectedIds[0]);
      const targets = pool.customElements.filter((e) => selectedIds.includes(e.id));
      if (targets.length === 0) return;

      const history = pushHistory();
      const avgX = Math.round(
        targets.reduce((acc, el) => acc + el.positionMm[0], 0) / targets.length,
      );
      const avgZ = Math.round(
        targets.reduce((acc, el) => acc + el.positionMm[2], 0) / targets.length,
      );

      let stackCursorY = 0;
      const updatedMap = new Map<string, [number, number, number]>();

      for (const el of targets) {
        const [x, y, z] = el.positionMm;
        if (mode === 'center-x') {
          updatedMap.set(el.id, [avgX, y, z]);
        } else if (mode === 'center-z') {
          updatedMap.set(el.id, [x, y, avgZ]);
        } else if (mode === 'floor') {
          updatedMap.set(el.id, [x, Math.round(el.sizeMm[1] / 2), z]);
        } else if (mode === 'stack-y') {
          const nextY = Math.round(stackCursorY + el.sizeMm[1] / 2);
          stackCursorY += el.sizeMm[1];
          updatedMap.set(el.id, [avgX, nextY, avgZ]);
        }
      }

      const nextCustom = pool.customElements.map((el) => {
        const nextPos = updatedMap.get(el.id);
        return nextPos ? { ...el, positionMm: nextPos } : el;
      });

      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    cutOpeningWithSelected: () => {
      const { selectedId } = get();
      if (!selectedId) return false;
      const pool = resolveEditablePool(selectedId);
      const cutter = pool.customElements.find((e) => e.id === selectedId);
      if (!cutter) return false;

      // Find the first intersecting wall-like element (excluding the cutter itself)
      const targetWall = pool.customElements.find(
        (el) =>
          el.id !== cutter.id &&
          el.visible &&
          !el.isLightSource &&
          el.sizeMm[1] >= 1200 &&
          cutOpeningInWall(el, cutter) !== null,
      );
      if (!targetWall) return false;

      const splitPieces = cutOpeningInWall(targetWall, cutter);
      if (!splitPieces) return false;

      const history = pushHistory();
      const nextCustom = [
        ...pool.customElements.filter((e) => e.id !== targetWall.id),
        ...splitPieces,
      ];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
      return true;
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
      const { customElements, config, workplaneYmm } = get();
      const wallH = 2800;
      const wallT = 150;
      const yaw = Math.atan2(-dz, dx);

      const newWall: CadElement3D = {
        id: `custom-wall-${Date.now()}`,
        name: `Parede (${Math.round(lengthMm)}mm)`,
        layer: 'custom',
        positionMm: [
          Math.round((startMm[0] + endMm[0]) / 2),
          Math.round(workplaneYmm + wallH / 2),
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
        selectedIds: [newWall.id],
        drawStartPointMm: null,
      });
    },

    addDrawnRectangle: (cornerAMm, cornerBMm, heightMm = 200, planeNormal = [0, 1, 0]) => {
      const ax = Math.abs(planeNormal[0]);
      const ay = Math.abs(planeNormal[1]);
      const az = Math.abs(planeNormal[2]);
      const { customElements, config, workplaneYmm } = get();
      const h = Math.max(30, Math.round(heightMm));

      let sizeMm: [number, number, number];
      let positionMm: [number, number, number];
      let labelPrefix = 'Laje / Bloco';

      if (ay >= ax && ay >= az) {
        // Horizontal plane (Floor / Roof / Workplane)
        const w = Math.abs(cornerBMm[0] - cornerAMm[0]);
        const d = Math.abs(cornerBMm[2] - cornerAMm[2]);
        if (w < 60 || d < 60) return;
        const baseY = Math.max(workplaneYmm, Math.round((cornerAMm[1] + cornerBMm[1]) / 2));
        sizeMm = [Math.round(w), h, Math.round(d)];
        positionMm = [
          Math.round((cornerAMm[0] + cornerBMm[0]) / 2),
          Math.round(baseY + (planeNormal[1] >= 0 ? h / 2 : -h / 2)),
          Math.round((cornerAMm[2] + cornerBMm[2]) / 2),
        ];
      } else if (ax >= ay && ax >= az) {
        // Vertical ±X wall face -> extrudes outward along X!
        const dy = Math.abs(cornerBMm[1] - cornerAMm[1]);
        const dz = Math.abs(cornerBMm[2] - cornerAMm[2]);
        if (dy < 60 || dz < 60) return;
        const signX = planeNormal[0] >= 0 ? 1 : -1;
        sizeMm = [h, Math.round(dy), Math.round(dz)];
        positionMm = [
          Math.round((cornerAMm[0] + cornerBMm[0]) / 2 + signX * (h / 2)),
          Math.round((cornerAMm[1] + cornerBMm[1]) / 2),
          Math.round((cornerAMm[2] + cornerBMm[2]) / 2),
        ];
        labelPrefix = 'Painel na Face X';
      } else {
        // Vertical ±Z wall face -> extrudes outward along Z!
        const dx = Math.abs(cornerBMm[0] - cornerAMm[0]);
        const dy = Math.abs(cornerBMm[1] - cornerAMm[1]);
        if (dx < 60 || dy < 60) return;
        const signZ = planeNormal[2] >= 0 ? 1 : -1;
        sizeMm = [Math.round(dx), Math.round(dy), h];
        positionMm = [
          Math.round((cornerAMm[0] + cornerBMm[0]) / 2),
          Math.round((cornerAMm[1] + cornerBMm[1]) / 2),
          Math.round((cornerAMm[2] + cornerBMm[2]) / 2 + signZ * (h / 2)),
        ];
        labelPrefix = 'Painel na Face Z';
      }

      const history = pushHistory();
      const newRect: CadElement3D = {
        id: `custom-rect-${Date.now()}-${customElements.length + 1}`,
        name: `${labelPrefix} (${sizeMm[0]}×${sizeMm[1]}×${sizeMm[2]}mm)`,
        layer: 'custom',
        positionMm,
        sizeMm,
        rotationRad: [0, 0, 0],
        material: config.material,
        shapeType: 'box',
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: h,
        visible: true,
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...customElements, newRect];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newRect.id,
        selectedIds: [newRect.id],
        drawStartPointMm: null,
      });
    },

    startPointMove: (elementId, fromPtMm) =>
      set({
        pointMoveDraft: { elementId, fromPtMm },
        selectedId: elementId,
        selectedIds: [elementId],
      }),

    cancelPointMove: () => set({ pointMoveDraft: null }),

    commitPointMove: (toPtMm) => {
      const { pointMoveDraft } = get();
      if (!pointMoveDraft) return;
      const pool = resolveEditablePool(pointMoveDraft.elementId);
      const target = pool.customElements.find((e) => e.id === pointMoveDraft.elementId);
      if (!target || target.locked) {
        set({ pointMoveDraft: null });
        return;
      }
      const nextPos = computePointToPointPosition(
        target.positionMm,
        pointMoveDraft.fromPtMm,
        toPtMm,
      );
      set({ pointMoveDraft: null });
      get().transformElement(target.id, { positionMm: nextPos }, false);
    },

    updatePolygonVertex: (id, vertexIndex, nextXZ) => {
      const pool = resolveEditablePool(id);
      const target = pool.customElements.find((e) => e.id === id);
      if (!target || target.shapeType !== 'polygon' || !target.polygonPointsMm) return;
      if (vertexIndex < 0 || vertexIndex >= target.polygonPointsMm.length) return;
      const history = pushHistory();
      const nextPts = target.polygonPointsMm.map((p, idx) =>
        idx === vertexIndex ? [Math.round(nextXZ[0]), Math.round(nextXZ[1])] as [number, number] : p,
      );
      const nextCustom = pool.customElements.map((el) =>
        el.id === id ? { ...el, polygonPointsMm: nextPts } : el,
      );
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
      });
    },

    addArchitecturalLight: () => {
      const history = pushHistory();
      const { customElements, config } = get();
      const idx = customElements.length + 1;
      const newLight: CadElement3D = {
        id: `custom-light-${Date.now()}`,
        name: `Spot Quente 2700K #${idx}`,
        layer: 'custom',
        positionMm: [0, 2600, 600],
        sizeMm: [160, 60, 160],
        rotationRad: [0, 0, 0],
        material: 'brushed-brass',
        shapeType: 'cylinder',
        profileType: 'solid-box',
        hollowProfile: false,
        wallThicknessMm: 60,
        isLightSource: true,
        lightColorHex: '#FDE68A',
        lightIntensity: 24,
        visible: true,
        locked: false,
        isParametric: false,
      };
      const nextCustom = [...customElements, newLight];
      persistSnapshot({ config, customElements: nextCustom });
      set({
        ...history,
        customElements: nextCustom,
        selectedId: newLight.id,
        selectedIds: [newLight.id],
        activeTool: 'move',
      });
    },

    addDrawnBeam: (startMm, endMm) => {
      const dx = endMm[0] - startMm[0];
      const dy = endMm[1] - startMm[1];
      const dz = endMm[2] - startMm[2];
      const lengthMm = Math.hypot(dx, dy, dz);
      if (lengthMm < 40) return;

      const history = pushHistory();
      const { customElements, config, activeProfileType, workplaneYmm } = get();
      const spec = METAL_PROFILES[activeProfileType];
      const idx = customElements.length + 1;

      const horizLen = Math.hypot(dx, dz);
      const isPureVertical = horizLen < 30 && Math.abs(dy) >= 40;
      const midX = (startMm[0] + endMm[0]) / 2;
      const midY = isPureVertical
        ? Math.max(lengthMm / 2, (startMm[1] + endMm[1]) / 2)
        : Math.max(workplaneYmm + spec.defaultSectionMm[1] / 2, (startMm[1] + endMm[1]) / 2);
      const midZ = (startMm[2] + endMm[2]) / 2;

      const yaw = isPureVertical ? 0 : Math.atan2(-dz, dx);
      const pitchZ = isPureVertical ? 0 : Math.atan2(dy, Math.max(1, horizLen));

      const newBeam: CadElement3D = {
        id: `custom-drawn-${Date.now()}-${idx}`,
        name: `${isPureVertical ? 'Pilar ' : Math.abs(dy) > 40 ? 'Diagonal ' : ''}${spec.shortLabel} (${Math.round(lengthMm)}mm)`,
        layer: 'custom',
        positionMm: [Math.round(midX), Math.round(midY), Math.round(midZ)],
        sizeMm: isPureVertical
          ? [spec.defaultSectionMm[0], Math.round(lengthMm), spec.defaultSectionMm[1]]
          : [Math.round(lengthMm), spec.defaultSectionMm[0], spec.defaultSectionMm[1]],
        rotationRad: [0, yaw, pitchZ],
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
        selectedIds: [clone.id],
        activeTool: 'move',
      });
    },

    makeComponentFromSelected: () => {
      const { selectedId } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const target = pool.customElements.find((e) => e.id === selectedId);
      if (!target || target.componentId) return;

      const history = pushHistory();
      const compId = `comp-${Date.now()}`;
      const nextCustom = pool.customElements.map((el) =>
        el.id === selectedId
          ? { ...el, componentId: compId, name: `${el.name} [Comp.]` }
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

    instantiateComponent: () => {
      const { selectedId, snapMm } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const source = pool.customElements.find((e) => e.id === selectedId);
      if (!source) return;

      const history = pushHistory();
      const compId = source.componentId ?? `comp-${Date.now()}`;
      const step = Math.max(200, snapMm * 4);
      const updatedExisting = pool.customElements.map((el) =>
        el.id === source.id && !el.componentId ? { ...el, componentId: compId } : el,
      );
      const instance: CadElement3D = {
        ...source,
        id: `inst-${Date.now()}`,
        componentId: compId,
        groupId: undefined,
        name: `${source.name.replace(' [Comp.]', '')} (Inst.)`,
        positionMm: [source.positionMm[0] + step, source.positionMm[1], source.positionMm[2]],
        sizeMm: [...source.sizeMm],
        rotationRad: [...source.rotationRad],
        isParametric: false,
        locked: false,
      };
      const nextCustom = [...updatedExisting, instance];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: instance.id,
        selectedIds: [instance.id],
        activeTool: 'move',
      });
    },

    offsetSelectedElement: (insetMm = 80) => {
      const { selectedId } = get();
      if (!selectedId) return;
      const pool = resolveEditablePool(selectedId);
      const source = pool.customElements.find((e) => e.id === selectedId);
      if (!source) return;

      const inset = Math.max(20, insetMm);
      const [w, h, d] = source.sizeMm;
      const newW = Math.max(40, w - inset * 2);
      const newD = Math.max(40, d - inset * 2);
      const newH = Math.max(30, h + 20);

      const history = pushHistory();
      const offsetEl: CadElement3D = {
        ...source,
        id: `offset-${Date.now()}`,
        name: `${source.name} (Offset ${inset}mm)`,
        groupId: undefined,
        componentId: undefined,
        positionMm: [source.positionMm[0], source.positionMm[1] + 15, source.positionMm[2]],
        sizeMm: [Math.round(newW), Math.round(newH), Math.round(newD)],
        rotationRad: [...source.rotationRad],
        isParametric: false,
        locked: false,
      };
      const nextCustom = [...pool.customElements, offsetEl];
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: offsetEl.id,
        selectedIds: [offsetEl.id],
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

    transformElement: (id, patch, useMagneticSnap = false) => {
      const pool = resolveEditablePool(id);
      const idx = pool.customElements.findIndex((e) => e.id === id);
      if (idx === -1 || pool.customElements[idx].locked) return;

      const target = pool.customElements[idx];
      const targetGroupId = target.groupId;
      const targetCompId = target.componentId;
      const { magneticSnapEnabled, workplaneYmm } = get();

      const nextSize: [number, number, number] = patch.sizeMm
        ? [
            Math.max(10, Math.round(patch.sizeMm[0])),
            Math.max(10, Math.round(patch.sizeMm[1])),
            Math.max(10, Math.round(patch.sizeMm[2])),
          ]
        : target.sizeMm;

      let nextPos: [number, number, number] = patch.positionMm
        ? [
            Math.round(patch.positionMm[0]),
            Math.max(nextSize[1] / 2, Math.round(patch.positionMm[1])),
            Math.round(patch.positionMm[2]),
          ]
        : target.positionMm;

      if (useMagneticSnap && magneticSnapEnabled && patch.positionMm) {
        const snapped = snapElementPositionToNeighbors(
          { ...target, sizeMm: nextSize },
          nextPos,
          [...pool.parametricElements, ...pool.customElements],
          120,
          workplaneYmm,
        );
        nextPos = snapped.positionMm;
      }

      const dx = nextPos[0] - target.positionMm[0];
      const dy = nextPos[1] - target.positionMm[1];
      const dz = nextPos[2] - target.positionMm[2];
      const hasMove = dx !== 0 || dy !== 0 || dz !== 0;

      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) => {
        if (i === idx) {
          return {
            ...el,
            positionMm: nextPos,
            sizeMm: nextSize,
            rotationRad: patch.rotationRad
              ? ([...patch.rotationRad] as [number, number, number])
              : el.rotationRad,
          };
        }
        // Move all siblings in the same Group together!
        if (targetGroupId && el.groupId === targetGroupId && hasMove && !el.locked) {
          return {
            ...el,
            positionMm: [
              Math.round(el.positionMm[0] + dx),
              Math.max(el.sizeMm[1] / 2, Math.round(el.positionMm[1] + dy)),
              Math.round(el.positionMm[2] + dz),
            ] as [number, number, number],
          };
        }
        // Sync size live across all SketchUp Component instances!
        if (targetCompId && el.componentId === targetCompId && patch.sizeMm) {
          return {
            ...el,
            sizeMm: [...nextSize] as [number, number, number],
          };
        }
        return el;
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

      const targetCompId = pool.customElements[idx].componentId;
      const history = pushHistory();
      const nextCustom = pool.customElements.map((el, i) =>
        i === idx || (targetCompId && el.componentId === targetCompId)
          ? { ...el, material, customColorHex: undefined, surfaceFinish: undefined }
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
      const { selectedId, selectedIds } = get();
      const targetIds = selectedIds.length > 0 ? selectedIds : selectedId ? [selectedId] : [];
      if (targetIds.length === 0) return;

      // Resolve editable pool if any target belongs to the parametric template
      const firstParamId = targetIds.find((id) =>
        get().parametricElements.some((e) => e.id === id),
      );
      const pool = resolveEditablePool(firstParamId ?? targetIds[0]);
      const idSet = new Set(targetIds);
      const anyExists = pool.customElements.some((e) => idSet.has(e.id));
      if (!anyExists) return;

      const history = pushHistory();
      const nextCustom = pool.customElements.filter((e) => !idSet.has(e.id));
      persistSnapshot({ config: pool.config, customElements: nextCustom });
      set({
        ...history,
        config: pool.config,
        parametricElements: pool.parametricElements,
        customElements: nextCustom,
        selectedId: null,
        selectedIds: [],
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
      const { past, future, config, customElements, selectedId, selectedIds } = get();
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      const nextPast = past.slice(0, -1);
      const nextFuture = [{ config, customElements }, ...future];
      const nextParam = buildParametricScene(previous.config);
      const validIds = new Set([
        ...nextParam.map((e) => e.id),
        ...previous.customElements.map((e) => e.id),
      ]);
      const prunedIds = selectedIds.filter((id) => validIds.has(id));
      persistSnapshot(previous);
      set({
        config: previous.config,
        parametricElements: nextParam,
        customElements: previous.customElements,
        selectedId: selectedId && validIds.has(selectedId) ? selectedId : (prunedIds[0] ?? null),
        selectedIds: prunedIds,
        past: nextPast,
        future: nextFuture,
      });
    },

    redo: () => {
      const { past, future, config, customElements, selectedId, selectedIds } = get();
      if (future.length === 0) return;
      const next = future[0];
      const nextFuture = future.slice(1);
      const nextPast = [...past, { config, customElements }];
      const nextParam = buildParametricScene(next.config);
      const validIds = new Set([
        ...nextParam.map((e) => e.id),
        ...next.customElements.map((e) => e.id),
      ]);
      const prunedIds = selectedIds.filter((id) => validIds.has(id));
      persistSnapshot(next);
      set({
        config: next.config,
        parametricElements: nextParam,
        customElements: next.customElements,
        selectedId: selectedId && validIds.has(selectedId) ? selectedId : (prunedIds[0] ?? null),
        selectedIds: prunedIds,
        past: nextPast,
        future: nextFuture,
      });
    },

    exportForgeJson: () => {
      const { config, customElements } = get();
      return JSON.stringify(
        {
          format: 'forgeos-cad',
          version: '2.8.0',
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
          selectedIds: [],
        });
        return true;
      } catch {
        return false;
      }
    },
  };
});
