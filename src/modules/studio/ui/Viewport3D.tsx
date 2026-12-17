import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import {
  Edges,
  GizmoHelper,
  GizmoViewport,
  Html,
  Line,
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
} from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  BookmarkPlus,
  Expand,
  Film,
  Footprints,
  Grid3x3,
  Layers,
  Magnet,
  Moon,
  Pause,
  Play,
  Ruler,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Sunset,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  ARCHITECTURAL_CATALOG,
  BUILDER_HOTBAR_BLOCKS,
  CAD_MATERIALS,
  analyzeStructure,
  buildElementBufferGeometry,
  computeFaceSnapPlacement,
  computeMeasure3D,
  formatLength,
  parseMeasurementInput,
  resolveLiveCutouts,
  snapPoint3D,
  snapPointFull3D,
  type AxisLock,
  type SnapKind,
} from '@/engine';
import {
  useStudioStore,
  type CameraPreset,
  type FloorplanUnderlay,
  type LightingMood,
  type RenderMode,
  type StudioTool,
} from '@/core/store/useStudioStore';
import { SceneCameraController } from './SceneCameraController';
import { ImportedModelMesh } from './ImportedModelMesh';
import { ContextMenu3D, type ContextMenuState } from './ContextMenu3D';
import { CadMesh } from './viewport/CadMesh';
import { ArchitecturalScaleFigure, SceneEnvironment } from './viewport/SceneEnvironment';

const MM_TO_M = 0.001;
const M_TO_MM = 1000;

function toolToGizmoMode(tool: StudioTool): 'translate' | 'scale' | 'rotate' | null {
  if (tool === 'move') return 'translate';
  if (tool === 'extrude') return 'scale';
  if (tool === 'rotate') return 'rotate';
  return null;
}

/** Keeps an external ref pointing at the active R3F camera for 2D Box/Marquee projection. */
const CameraRefBridge: React.FC<{ cameraRef: React.MutableRefObject<THREE.Camera | null> }> = ({
  cameraRef,
}) => {
  const { camera } = useThree();
  cameraRef.current = camera;
  return null;
};

const FloorplanUnderlayMesh: React.FC<{ underlay: FloorplanUnderlay }> = ({ underlay }) => {
  const [tex, setTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loaded: THREE.Texture | null = null;
    new THREE.TextureLoader().load(underlay.dataUrl, (t) => {
      if (cancelled) {
        t.dispose();
        return;
      }
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      loaded = t;
      setTex(t);
    });
    return () => {
      cancelled = true;
      loaded?.dispose();
    };
  }, [underlay.dataUrl]);

  if (!tex) return null;

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.004, 0]}
      raycast={() => null}
      receiveShadow
    >
      <planeGeometry args={[underlay.widthMm * MM_TO_M, underlay.depthMm * MM_TO_M]} />
      <meshBasicMaterial map={tex} transparent opacity={underlay.opacity} depthWrite={false} />
    </mesh>
  );
};

interface Viewport3DProps {
  canvasContainerRef?: React.RefObject<HTMLDivElement | null>;
  sceneGroupRef?: React.RefObject<THREE.Group | null>;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  canvasContainerRef,
  sceneGroupRef,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const activeCameraRef = useRef<THREE.Camera | null>(null);
  const internalContainerRef = useRef<HTMLDivElement | null>(null);
  const cameraPoseRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
  }>({ pos: [5.5, 3.6, 6.8], target: [0, 1.3, 0] });
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [isAutoTouring, setIsAutoTouring] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [drawHoverPtMm, setDrawHoverPtMm] = useState<[number, number, number] | null>(null);
  const [drawPlaneNormal, setDrawPlaneNormal] = useState<[number, number, number]>([0, 1, 0]);
  const [pointMoveActive, setPointMoveActive] = useState(false);
  const [placeGhostPosMm, setPlaceGhostPosMm] = useState<[number, number, number] | null>(null);
  const [hoverSnapKind, setHoverSnapKind] = useState<SnapKind>('grid');
  const [axisLock, setAxisLock] = useState<AxisLock>('none');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [vcbInput, setVcbInput] = useState('');
  const [activePopover, setActivePopover] = useState<'sun' | 'cut' | 'explode' | 'level' | null>(null);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    hiddenElementIds,
    activeTool,
    activeBuilderSlot,
    pendingCatalogPresetId,
    builderRotationYRad,
    activePaintColorHex,
    renderMode,
    lightingMood,
    selectedId,
    selectedIds,
    snapMm,
    workplaneYmm,
    magneticSnapEnabled,
    displayUnit,
    proEngineeringMode,
    setTool,
    setWorkplaneYmm,
    setWorkplaneFromSelectedTop,
    toggleMagneticSnap,
    setActiveBuilderSlot,
    rotateBuilderGhost90,
    placeBuilderBlockAt,
    removeElementById,
    setSelectedId,
    setSelectedIds,
    toggleSelectId,
    setRenderMode,
    setLightingMood,
    paintElement,
    sampleColorFromElement,
    hideElement,
    isolateElement,
    unhideAllElements,
    focusSelectedElement,
    duplicateSelectedElement,
    duplicateElementAt,
    instantiateComponent,
    offsetSelectedElement,
    alignSelectedToFloor,
    cutOpeningWithSelected,
    deleteSelectedElement,
    cameraPreset,
    cameraProjection,
    cameraFov,
    setCameraPreset,
    toggleCameraProjection,
    setCameraFov,
    arraySelectedElement,
    showDimensions,
    showGrid,
    showScaleFigure,
    showCenterOfGravity,
    structuralLoads,
    toggleDimensions,
    toggleGrid,
    toggleScaleFigure,
    measurePoints,
    constructionGuides,
    showGuides,
    lastPushPullDeltaMm,
    drawStartPointMm,
    polygonDraftPointsMm,
    arcDraftPointsMm,
    sweepDraftPointsMm,
    savedScenes,
    importedModels,
    floorplanUnderlay,
    sunStudyEnabled,
    sunHour,
    sectionCutEnabled,
    sectionCutHeightMm,
    explodeFactor,
    cinemaMode,
    walkMode,
    clientPresentationMode,
    toggleSunStudy,
    setSunHour,
    toggleSectionCut,
    setSectionCutHeightMm,
    setExplodeFactor,
    toggleCinemaMode,
    toggleWalkMode,
    saveCameraScene,
    goToCameraScene,
    deleteCameraScene,
    addImportedModel,
    addMeasurePoint,
    clearMeasure,
    addConstructionGuide,
    addProtractorGuide,
    clearConstructionGuides,
    toggleGuidesVisibility,
    pushPullElementFace,
    setDrawStartPoint,
    addDrawnBeam,
    addDrawnWall,
    addDrawnRectangle,
    addDrawnCircle,
    addPolygonVertex,
    clearPolygonDraft,
    commitPolygonExtrude,
    addArcDraftPoint,
    clearArcDraft,
    commitArcWall,
    addSweepPoint,
    clearSweepDraft,
    commitSweepTube,
    transformElement,
    pointMoveDraft,
    startPointMove,
    commitPointMove,
    cancelPointMove,
    updatePolygonVertex,
  } = useStudioStore();

  const allElements = useMemo(
    () =>
      [...parametricElements, ...customElements].filter(
        (el) => el.visible && !hiddenLayers[el.layer] && !hiddenElementIds.includes(el.id),
      ),
    [parametricElements, customElements, hiddenLayers, hiddenElementIds],
  );

  // Non-destructive Live Cutouts ("Furo Vivo"): doors/windows punch real holes in overlapping walls!
  const renderedElements = useMemo(() => resolveLiveCutouts(allElements), [allElements]);

  const structuralReport = useMemo(() => {
    if (renderMode !== 'stress' && !showCenterOfGravity) return null;
    return analyzeStructure(allElements, structuralLoads);
  }, [renderMode, showCenterOfGravity, allElements, structuralLoads]);

  const sceneCenterMm = useMemo<[number, number, number]>(() => {
    if (allElements.length === 0) return [0, 1000, 0];
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const el of allElements) {
      sx += el.positionMm[0];
      sy += el.positionMm[1];
      sz += el.positionMm[2];
    }
    return [sx / allElements.length, sy / allElements.length, sz / allElements.length];
  }, [allElements]);

  const clippingPlanes = useMemo(() => {
    if (!sectionCutEnabled) return [];
    return [new THREE.Plane(new THREE.Vector3(0, -1, 0), sectionCutHeightMm * MM_TO_M)];
  }, [sectionCutEnabled, sectionCutHeightMm]);

  const sunPosition = useMemo<[number, number, number]>(() => {
    const t = (sunHour - 6) / 12;
    const elevation = Math.sin(t * Math.PI) * 14 + 1.5;
    const x = -Math.cos(t * Math.PI) * 14;
    return [x, elevation, 7];
  }, [sunHour]);

  const widthM = config.widthMm * MM_TO_M;
  const heightM = config.heightMm * MM_TO_M;
  const gizmoMode = toolToGizmoMode(activeTool);
  const placeMode = activeTool === 'place';
  const pushPullFaceMode = activeTool === 'extrude';
  const measureMode = activeTool === 'measure';
  const activeBuilderPreset = useMemo(() => {
    if (pendingCatalogPresetId) {
      const cat =
        ARCHITECTURAL_CATALOG.find((c) => c.id === pendingCatalogPresetId) ??
        ARCHITECTURAL_CATALOG[0];
      return {
        label: cat.name,
        shapeType: cat.shapeType ?? ('box' as const),
        sizeMm: cat.sizeMm,
        material: cat.defaultMaterial,
        swatchHex: cat.customColorHex ?? CAD_MATERIALS[cat.defaultMaterial].colorHex,
        isOpeningCutter: cat.id === 'arch-window' || cat.id === 'arch-door',
        isWindow: cat.id === 'arch-window',
      };
    }
    const hotbar =
      BUILDER_HOTBAR_BLOCKS.find((b) => b.slot === activeBuilderSlot) ??
      BUILDER_HOTBAR_BLOCKS[0];
    return {
      label: hotbar.label,
      shapeType: hotbar.shapeType,
      sizeMm: hotbar.sizeMm,
      material: hotbar.material,
      swatchHex: hotbar.swatchHex,
      isOpeningCutter: false,
      isWindow: false,
    };
  }, [activeBuilderSlot, pendingCatalogPresetId]);

  const placeGhostGeometry = useMemo(() => {
    if (!placeMode) return null;
    return buildElementBufferGeometry({
      id: 'ghost-preview',
      name: activeBuilderPreset.label,
      shapeType: activeBuilderPreset.shapeType,
      layer: 'custom',
      positionMm: [0, 0, 0],
      sizeMm: activeBuilderPreset.sizeMm,
      rotationRad: [0, 0, 0],
      material: activeBuilderPreset.material,
      hollowProfile: false,
      wallThicknessMm: 100,
      visible: true,
      locked: false,
      isParametric: false,
    });
  }, [placeMode, activeBuilderPreset]);

  useEffect(() => {
    return () => {
      placeGhostGeometry?.dispose();
    };
  }, [placeGhostGeometry]);

  useEffect(() => {
    if (!placeMode) setPlaceGhostPosMm(null);
  }, [placeMode]);

  const computePlacementPos = (
    hitPtMm: [number, number, number],
    worldNormal: [number, number, number],
  ): [number, number, number] => {
    const pos = computeFaceSnapPlacement(
      hitPtMm,
      worldNormal,
      activeBuilderPreset.sizeMm,
      builderRotationYRad,
      Math.max(50, snapMm),
    );
    // For Doors & Windows placed against a vertical wall face, embed cleanly into the wall so Live Cutout punches right through!
    if (activeBuilderPreset.isOpeningCutter && Math.abs(worldNormal[1]) < 0.5) {
      const ax = Math.abs(worldNormal[0]);
      const az = Math.abs(worldNormal[2]);
      if (ax >= az) {
        pos[0] = Math.round(hitPtMm[0] - Math.sign(worldNormal[0]) * 60);
      } else {
        pos[2] = Math.round(hitPtMm[2] - Math.sign(worldNormal[2]) * 60);
      }
      if (activeBuilderPreset.isWindow) {
        pos[1] = Math.max(1200, Math.round(hitPtMm[1]));
      } else {
        pos[1] = Math.round(activeBuilderPreset.sizeMm[1] / 2);
      }
    } else if (activeBuilderPreset.isWindow && worldNormal[1] > 0.5) {
      pos[1] = Math.round(hitPtMm[1] + 1650);
    }
    return pos;
  };

  const handlePlaceHover = (
    hitPtMm: [number, number, number],
    worldNormal: [number, number, number],
  ) => {
    setPlaceGhostPosMm(computePlacementPos(hitPtMm, worldNormal));
  };

  const handlePlaceClick = (
    hitPtMm: [number, number, number],
    worldNormal: [number, number, number],
    breakElementId?: string,
  ) => {
    if (breakElementId) {
      removeElementById(breakElementId);
      return;
    }
    placeBuilderBlockAt(computePlacementPos(hitPtMm, worldNormal));
  };
  const wallMode = activeTool === 'wall';
  const rectMode = activeTool === 'rect';
  const circleMode = activeTool === 'circle';
  const arcMode = activeTool === 'arc';
  const sweepMode = activeTool === 'sweep';
  const polygonMode = activeTool === 'polygon';
  const paintMode = activeTool === 'paint';
  const eyedropperMode = activeTool === 'eyedropper';
  const drawMode =
    activeTool === 'draw' ||
    wallMode ||
    rectMode ||
    circleMode ||
    arcMode ||
    sweepMode ||
    polygonMode;

  // Auto-Tour Cinematic Playback across Saved Camera Scenes
  useEffect(() => {
    if (!isAutoTouring || savedScenes.length < 2) {
      if (isAutoTouring) setIsAutoTouring(false);
      return;
    }
    let idx = 0;
    goToCameraScene(savedScenes[0].id);
    const timer = window.setInterval(() => {
      idx = (idx + 1) % savedScenes.length;
      goToCameraScene(savedScenes[idx].id);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [isAutoTouring, savedScenes, goToCameraScene]);

  const snapPt = (xMm: number, zMm: number, yMm = workplaneYmm) =>
    snapPoint3D(
      [xMm, yMm, zMm],
      allElements,
      snapMm,
      axisLock,
      drawStartPointMm,
      180,
      showGuides ? constructionGuides : [],
    );

  const pointMoveMode = activeTool === 'move' && pointMoveActive;

  const snapSurfacePt = (
    hitPtMm: [number, number, number],
  ) =>
    snapPointFull3D(
      hitPtMm,
      allElements,
      snapMm,
      axisLock,
      pointMoveDraft ? pointMoveDraft.fromPtMm : drawStartPointMm,
      180,
      showGuides ? constructionGuides : [],
      true,
    );

  const handleSurfaceHover = (
    hitPtMm: [number, number, number],
    worldNormal: [number, number, number],
  ) => {
    const snapped = snapSurfacePt(hitPtMm);
    setDrawHoverPtMm(snapped.pointMm);
    setHoverSnapKind(snapped.snapKind);
    setDrawPlaneNormal(worldNormal);
  };

  const handleSurfaceClick = (
    hitPtMm: [number, number, number],
    worldNormal: [number, number, number],
  ) => {
    const pt = snapSurfacePt(hitPtMm).pointMm;
    if (measureMode) {
      addMeasurePoint(pt);
      return;
    }
    if (!drawMode) return;
    if (polygonMode) {
      addPolygonVertex([pt[0], pt[2]]);
    } else if (arcMode) {
      if (arcDraftPointsMm.length < 2) addArcDraftPoint(pt);
      else {
        commitArcWall(pt, 2800, 180);
        setDrawHoverPtMm(null);
      }
    } else if (sweepMode) {
      addSweepPoint(pt);
    } else if (!drawStartPointMm) {
      setDrawPlaneNormal(worldNormal);
      setDrawStartPoint(pt);
    } else {
      if (circleMode) {
        const radiusMm = Math.hypot(pt[0] - drawStartPointMm[0], pt[2] - drawStartPointMm[2]);
        addDrawnCircle(drawStartPointMm, radiusMm, 200);
        setDrawHoverPtMm(null);
      } else if (rectMode) {
        addDrawnRectangle(drawStartPointMm, pt, 200, drawPlaneNormal);
        setDrawHoverPtMm(null);
      } else if (wallMode) {
        addDrawnWall(drawStartPointMm, pt);
        setDrawStartPoint(pt);
      } else {
        addDrawnBeam(drawStartPointMm, pt);
        setDrawHoverPtMm(null);
      }
      setAxisLock('none');
    }
  };

  const handlePointMovePick = (elementId: string, hitPtMm: [number, number, number]) => {
    const snapped = snapSurfacePt(hitPtMm).pointMm;
    if (!pointMoveDraft) {
      startPointMove(elementId, snapped);
    } else {
      commitPointMove(snapped);
      setDrawHoverPtMm(null);
    }
  };

  // SketchUp Arrow-Key Axis Inference Lock while drawing (ArrowRight = X Red, ArrowUp = Y Green Vertical, ArrowLeft = Z Blue)
  useEffect(() => {
    if (!drawMode && !pointMoveMode) {
      setAxisLock('none');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAxisLock((prev) => (prev === 'x' ? 'none' : 'x'));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAxisLock((prev) => (prev === 'y' ? 'none' : 'y'));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAxisLock((prev) => (prev === 'z' ? 'none' : 'z'));
      } else if (e.key === 'Escape') {
        setAxisLock('none');
        if (pointMoveDraft) cancelPointMove();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawMode, pointMoveMode, pointMoveDraft, cancelPointMove]);

  const handleContextAction = (action: string, elementId: string) => {
    setSelectedId(elementId);
    if (action === 'move') setTool('move');
    else if (action === 'extrude') setTool('extrude');
    else if (action === 'paint') setTool('paint');
    else if (action === 'rotate90') {
      const target = allElements.find((e) => e.id === elementId);
      if (target) {
        const nextRot: [number, number, number] = [...target.rotationRad];
        nextRot[1] += Math.PI / 2;
        transformElement(elementId, { rotationRad: nextRot });
      }
    } else if (action === 'offset') offsetSelectedElement(80);
    else if (action === 'csg') cutOpeningWithSelected();
    else if (action === 'component') instantiateComponent();
    else if (action === 'duplicate') duplicateSelectedElement();
    else if (action === 'floor') alignSelectedToFloor();
    else if (action === 'focus') focusSelectedElement();
    else if (action === 'hide') hideElement(elementId);
    else if (action === 'isolate') isolateElement(elementId);
    else if (action === 'delete') deleteSelectedElement();
  };

  const handleVcbSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = vcbInput.trim();

    // SketchUp-style Array VCB syntax: "*5", "5x" (multiply copies) or "/5" (divide evenly)
    const mulMatch = raw.match(/^(?:\*(\d+)|(\d+)x)$/i);
    const divMatch = raw.match(/^\/(\d+)$/);
    if ((mulMatch || divMatch) && selectedId) {
      const count = Number(mulMatch ? (mulMatch[1] ?? mulMatch[2]) : divMatch![1]);
      if (count >= 2 && count <= 24) {
        const target = [...parametricElements, ...customElements].find((el) => el.id === selectedId);
        const baseSpan = target ? Math.max(200, target.sizeMm[0] + 150) : 600;
        const spacing = divMatch ? Math.max(80, Math.round((baseSpan * 3) / count)) : baseSpan;
        arraySelectedElement(count - 1, 0, spacing);
        setVcbInput('');
        return;
      }
    }

    const mm = parseMeasurementInput(raw, displayUnit);
    if (mm === null || mm < 40) {
      setVcbInput('');
      return;
    }

    if (circleMode && drawStartPointMm) {
      addDrawnCircle(drawStartPointMm, mm, 200);
      setDrawHoverPtMm(null);
    } else if (drawMode && drawStartPointMm && axisLock === 'y') {
      // Vertical steel post / column along Y axis (Green Axis Lock ↑)
      addDrawnBeam(drawStartPointMm, [
        drawStartPointMm[0],
        drawStartPointMm[1] + mm,
        drawStartPointMm[2],
      ]);
      setDrawHoverPtMm(null);
      setAxisLock('none');
    } else if (drawMode && drawStartPointMm && drawHoverPtMm) {
      const dx = drawHoverPtMm[0] - drawStartPointMm[0];
      const dz = drawHoverPtMm[2] - drawStartPointMm[2];
      const len = Math.hypot(dx, dz) || 1;
      const endPt: [number, number, number] = [
        drawStartPointMm[0] + (dx / len) * mm,
        drawStartPointMm[1],
        drawStartPointMm[2] + (dz / len) * mm,
      ];
      if (wallMode) addDrawnWall(drawStartPointMm, endPt);
      else addDrawnBeam(drawStartPointMm, endPt);
      setDrawHoverPtMm(null);
    } else if (selectedId) {
      const target = customElements.find((el) => el.id === selectedId);
      if (target) {
        transformElement(selectedId, {
          sizeMm: [mm, target.sizeMm[1], target.sizeMm[2]],
        });
      }
    }
    setVcbInput('');
  };

  const measureResult = useMemo(() => {
    if (measurePoints.length !== 2) return null;
    return computeMeasure3D(measurePoints[0], measurePoints[1]);
  }, [measurePoints]);

  const measureMidpointM: [number, number, number] | null = useMemo(() => {
    if (measurePoints.length !== 2) return null;
    const [a, b] = measurePoints;
    return [
      ((a[0] + b[0]) / 2) * MM_TO_M,
      ((a[1] + b[1]) / 2) * MM_TO_M + 0.14,
      ((a[2] + b[2]) / 2) * MM_TO_M,
    ];
  }, [measurePoints]);

  const drawPreviewLenMm = useMemo(() => {
    if (!drawStartPointMm || !drawHoverPtMm) return 0;
    return Math.round(
      Math.hypot(
        drawHoverPtMm[0] - drawStartPointMm[0],
        drawHoverPtMm[1] - drawStartPointMm[1],
        drawHoverPtMm[2] - drawStartPointMm[2],
      ),
    );
  }, [drawStartPointMm, drawHoverPtMm]);

  const handleDrop3DFile = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      addImportedModel(file.name, 'glb', URL.createObjectURL(file));
    } else if (lower.endsWith('.stl')) {
      addImportedModel(file.name, 'stl', URL.createObjectURL(file));
    }
  };

  const toggleVideoRecording = () => {
    if (isRecordingVideo && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecordingVideo(false);
      return;
    }
    const canvas = canvasContainerRef?.current?.querySelector('canvas');
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) return;

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    recordedChunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `forgeos-tour-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
    };
    mediaRecorderRef.current = recorder;
    recorder.start();
    setIsRecordingVideo(true);
  };

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      !e.shiftKey ||
      e.button !== 0 ||
      clientPresentationMode ||
      drawMode ||
      measureMode ||
      isDraggingGizmo
    ) {
      return;
    }
    const el = canvasContainerRef?.current ?? internalContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    let currX = startX;
    let currY = startY;
    setMarqueeBox({ startX, startY, currX, currY });

    const onMove = (ev: PointerEvent) => {
      currX = ev.clientX - rect.left;
      currY = ev.clientY - rect.top;
      setMarqueeBox({ startX, startY, currX, currY });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setMarqueeBox(null);

      const minX = Math.min(startX, currX);
      const maxX = Math.max(startX, currX);
      const minY = Math.min(startY, currY);
      const maxY = Math.max(startY, currY);
      if (maxX - minX < 8 || maxY - minY < 8) return;

      const cam = activeCameraRef.current;
      if (!cam) return;
      const hits: string[] = [];
      const proj = new THREE.Vector3();
      for (const item of allElements) {
        proj.set(
          item.positionMm[0] * MM_TO_M,
          item.positionMm[1] * MM_TO_M,
          item.positionMm[2] * MM_TO_M,
        );
        proj.project(cam);
        if (proj.z < -1 || proj.z > 1) continue;
        const sx = ((proj.x + 1) / 2) * rect.width;
        const sy = ((1 - proj.y) / 2) * rect.height;
        if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
          hits.push(item.id);
        }
      }
      if (hits.length > 0) {
        setSelectedIds(hits);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={(node) => {
        internalContainerRef.current = node;
        if (canvasContainerRef) {
          (canvasContainerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      }}
      onPointerDown={handleContainerPointerDown}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOverFile(true);
      }}
      onDragLeave={() => setIsDragOverFile(false)}
      onDrop={handleDrop3DFile}
      className={`relative h-full w-full select-none overflow-hidden transition-all ${
        lightingMood === 'night'
          ? 'bg-[#0B1120]'
          : lightingMood === 'sunset'
            ? 'bg-gradient-to-b from-[#FED7AA] to-[#CBD5E1]'
            : 'bg-gradient-to-b from-[#EDF2F7] to-[#E2E8F0]'
      } ${isDragOverFile ? 'ring-4 ring-inset ring-[#0F3D3E]' : ''}`}
    >
      {/* Box / Marquee Selection Overlay (Shift + Drag) */}
      {marqueeBox && (
        <div
          className="pointer-events-none absolute z-30 border border-[#0F3D3E] bg-[#0F3D3E]/12"
          style={{
            left: Math.min(marqueeBox.startX, marqueeBox.currX),
            top: Math.min(marqueeBox.startY, marqueeBox.currY),
            width: Math.abs(marqueeBox.currX - marqueeBox.startX),
            height: Math.abs(marqueeBox.currY - marqueeBox.startY),
          }}
        />
      )}

      {/* Top-Left Saved Camera Scenes Bar (SketchUp Scenes) */}
      {!cinemaMode && !clientPresentationMode && (
        <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-1.5 lg:left-18">
          <button
            type="button"
            onClick={() => {
              const { pos, target } = cameraPoseRef.current;
              saveCameraScene(`Cena ${savedScenes.length + 1}`, pos, target);
            }}
            title="Salvar câmera atual como Cena (SketchUp Scenes)"
            className="flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-md transition-all hover:border-[#0F3D3E] hover:text-[#0F3D3E]"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[#0F3D3E]" />
            <span>Salvar Cena</span>
          </button>

          {savedScenes.length >= 2 && (
            <button
              type="button"
              onClick={() => setIsAutoTouring((v) => !v)}
              title="Reproduzir Tour Automático entre Cenas"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm transition-all ${
                isAutoTouring
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0F3D3E] text-white hover:bg-[#0B2F30]'
              }`}
            >
              {isAutoTouring ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{isAutoTouring ? 'Parar' : 'Tour'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleVideoRecording}
            title={
              isRecordingVideo ? 'Parar e baixar vídeo .webm' : 'Gravar vídeo da câmera 3D (.webm)'
            }
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm transition-all ${
              isRecordingVideo
                ? 'animate-pulse bg-red-600 text-white'
                : 'border border-slate-200/90 bg-white/90 text-slate-700 backdrop-blur-md hover:border-red-400 hover:text-red-600'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span>{isRecordingVideo ? 'Gravando...' : 'Gravar Vídeo'}</span>
          </button>

          {hiddenElementIds.length > 0 && (
            <button
              type="button"
              onClick={unhideAllElements}
              className="rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm hover:bg-amber-600"
            >
              {hiddenElementIds.length} oculta{hiddenElementIds.length > 1 ? 's' : ''} · Mostrar (Shift+H)
            </button>
          )}

          {constructionGuides.length > 0 && (
            <div className="flex items-center overflow-hidden rounded-full border border-[#0F3D3E]/25 bg-white/95 text-[11px] font-semibold text-[#0F3D3E] shadow-sm backdrop-blur-md">
              <button
                type="button"
                onClick={toggleGuidesVisibility}
                title="Mostrar ou ocultar Linhas-Guia da Trena"
                className="px-2.5 py-1 hover:bg-[#E6F0F0]"
              >
                {showGuides ? `Guias (${constructionGuides.length})` : `Guias ocultas (${constructionGuides.length})`}
              </button>
              <button
                type="button"
                onClick={clearConstructionGuides}
                title="Limpar todas as linhas-guia"
                className="pr-2 text-slate-400 hover:text-red-500"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {savedScenes.map((sc) => (
            <div
              key={sc.id}
              className="flex items-center overflow-hidden rounded-full border border-slate-200/90 bg-white/90 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() => goToCameraScene(sc.id)}
                className="px-2.5 py-1 hover:bg-[#E6F0F0] hover:text-[#0F3D3E]"
              >
                {sc.name}
              </button>
              <button
                type="button"
                onClick={() => deleteCameraScene(sc.id)}
                className="pr-2 text-slate-400 hover:text-red-500"
                title="Remover cena"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      {/* Contextual Active Mode Pill (Top-Center — only appears when Drawing, Measuring, or Stress FEA) */}
      <div className="pointer-events-none absolute left-1/2 top-4 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
        {eyedropperMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>Conta-Gotas (I): clique em qualquer peça para capturar sua cor</span>
            <button
              type="button"
              onClick={() => setTool('select')}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {paintMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span
              className="h-3.5 w-3.5 rounded-full border border-white/40"
              style={{ backgroundColor: activePaintColorHex }}
            />
            <span>Balde de Tinta (K): clique em qualquer peça para pintar ({activePaintColorHex})</span>
            <button
              type="button"
              onClick={() => setTool('select')}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
              title="Sair (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {walkMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <Footprints className="h-3.5 w-3.5 text-emerald-400" />
            <span>Modo Caminhar (1,65m): W/A/S/D andar · Shift correr · Q/E altura</span>
            <button
              type="button"
              onClick={toggleWalkMode}
              className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] hover:bg-white/25"
            >
              Sair
            </button>
          </div>
        )}

        {polygonMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              Polígono 2D→3D (G): {polygonDraftPointsMm.length} vértices — clique no grid
            </span>
            {polygonDraftPointsMm.length >= 3 && (
              <button
                type="button"
                onClick={() => commitPolygonExtrude(220)}
                className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F3D3E] hover:bg-slate-100"
              >
                Extrudar 3D
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearPolygonDraft();
                setTool('select');
              }}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {arcMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              {arcDraftPointsMm.length === 0
                ? 'Parede Curva / Arco (A): 1º clique no início'
                : arcDraftPointsMm.length === 1
                  ? 'Parede Curva / Arco (A): 2º clique no ponto final'
                  : 'Parede Curva / Arco (A): mova o mouse para curvar e dê o 3º clique!'}
            </span>
            <button
              type="button"
              onClick={() => {
                clearArcDraft();
                setTool('select');
              }}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {sweepMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              Follow Me / Tubo (U): {sweepDraftPointsMm.length} ponto(s) no caminho
            </span>
            {sweepDraftPointsMm.length >= 2 && (
              <button
                type="button"
                onClick={() => commitSweepTube(45)}
                className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F3D3E] hover:bg-slate-100"
              >
                Gerar Tubo / Corrimão
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearSweepDraft();
                setTool('select');
              }}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTool === 'move' && !clientPresentationMode && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-lg backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                setPointMoveActive((v) => !v);
                if (pointMoveDraft) cancelPointMove();
              }}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                pointMoveActive
                  ? 'bg-[#0F3D3E] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              title="Mover pegando um canto/ponto exato (A) e encaixando em outro ponto (B)"
            >
              Ponto → Ponto (A→B)
            </button>
            {pointMoveActive && (
              <span className="text-[11px] text-slate-600">
                {pointMoveDraft
                  ? 'Clique no ponto de destino (B) para encaixar · Esc cancela'
                  : 'Clique no canto/face de origem (A) na peça'}
              </span>
            )}
          </div>
        )}

        {drawMode && !polygonMode && !arcMode && !sweepMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              {drawStartPointMm
                ? `${circleMode ? 'Círculo 3D (Raio)' : rectMode ? 'Retângulo 3D' : wallMode ? 'Parede' : 'Perfil'}: clique no fim (${formatLength(drawPreviewLenMm, displayUnit)}) ou digite no VCB`
                : circleMode
                  ? 'Círculo 3D (C): clique no centro no grid'
                  : rectMode
                    ? 'Retângulo 3D (R): clique no canto inicial no grid'
                    : wallMode
                      ? 'Erguer Parede (W): clique no ponto inicial no grid'
                      : 'Desenhar Perfil (L): clique no ponto inicial no grid'}
            </span>
            <button
              type="button"
              onClick={() => setTool('select')}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
              title="Cancelar (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {placeMode && !clientPresentationMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              Construtor Livre (E): clique em qualquer face para encaixar{' '}
              <strong>{activeBuilderPreset.label}</strong> · Espaço gira 90° · Alt+Clique remove
            </span>
            <button
              type="button"
              onClick={rotateBuilderGhost90}
              className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold hover:bg-white/25"
            >
              {Math.round(((builderRotationYRad * 180) / Math.PI) % 360)}°
            </button>
            <button
              type="button"
              onClick={() => setTool('select')}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
              title="Sair (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {pushPullFaceMode && !clientPresentationMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-slate-900/95 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              Push/Pull por Face (P): arraste qualquer face
              {lastPushPullDeltaMm
                ? ` · Duplo clique repete (${lastPushPullDeltaMm > 0 ? '+' : ''}${formatLength(lastPushPullDeltaMm, displayUnit)})`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => setTool('select')}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
              title="Sair (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {measureMode && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              {measurePoints.length === 0
                ? 'Trena & Transferidor (T): clique no Ponto A'
                : measurePoints.length === 1
                  ? 'Trena 3D: clique no Ponto B ou gere guia angular'
                  : `Distância: ${formatLength(measureResult?.distanceMm ?? 0, displayUnit)}`}
            </span>
            {measurePoints.length === 2 && measureResult && (
              <button
                type="button"
                onClick={() => {
                  addConstructionGuide(
                    measurePoints[0],
                    measurePoints[1],
                    'line',
                    formatLength(measureResult.distanceMm, displayUnit),
                  );
                  clearMeasure();
                }}
                className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F3D3E] hover:bg-slate-100"
              >
                Fixar Guia
              </button>
            )}
            {measurePoints.length >= 1 && (
              <div className="flex items-center gap-1 border-l border-white/20 pl-2">
                {([30, 45, 60] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => addProtractorGuide(measurePoints[0], deg)}
                    title={`Criar linha-guia angular de ${deg}° a partir do Ponto A (Transferidor)`}
                    className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-semibold hover:bg-white/30"
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            )}
            {measurePoints.length > 0 && (
              <button
                type="button"
                onClick={clearMeasure}
                className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] hover:bg-white/25"
              >
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={() => setTool('select')}
              className="rounded-full bg-white/15 p-0.5 hover:bg-white/25"
              title="Sair (Esc)"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {structuralReport && renderMode === 'stress' && !cinemaMode && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-2 text-xs shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-1.5">
              {structuralReport.overallStatus === 'safe' ? (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-amber-500" />
              )}
              <span className="font-semibold text-slate-900">NBR 8800</span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white ${
                  structuralReport.overallStatus === 'safe'
                    ? 'bg-emerald-600'
                    : structuralReport.overallStatus === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-red-600'
                }`}
              >
                {structuralReport.overallStatus === 'safe'
                  ? 'Seguro'
                  : structuralReport.overallStatus === 'warning'
                    ? 'Atenção'
                    : 'Crítico'}
              </span>
            </div>
            <span className="h-3.5 w-px bg-slate-200" />
            <span className="font-mono text-[11px] text-slate-600">
              Flecha Máx: <strong className="text-slate-900">{structuralReport.maxDeflectionMm} mm</strong>
            </span>
            <span className="font-mono text-[11px] text-slate-600">
              FS Mín: <strong className="text-slate-900">{structuralReport.minSafetyFactor}×</strong>
            </span>
            <button
              type="button"
              onClick={() => setRenderMode('pbr')}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Sair do modo Stress"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Cinema Mode Floating Exit Pill */}
      {cinemaMode && (
        <div className="absolute right-5 top-5 z-20">
          <button
            type="button"
            onClick={toggleCinemaMode}
            className="flex items-center gap-2 rounded-full bg-[#0F3D3E] px-4 py-2 text-xs font-semibold text-white shadow-xl transition-transform hover:scale-105"
          >
            <X className="h-3.5 w-3.5" />
            Sair do Modo Cinema 360°
          </button>
        </div>
      )}

      {/* Bottom-Center Floating Glassmorphic Control Dock (Spline / Shapr3D style) */}
      {!cinemaMode && !clientPresentationMode && (
        <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
          {/* Minecraft-Style Builder Hotbar (Slots 1-9 when Place Mode is active) */}
          {placeMode && (
            <div className="flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
              {BUILDER_HOTBAR_BLOCKS.map((blk) => (
                <button
                  key={blk.id}
                  type="button"
                  onClick={() => setActiveBuilderSlot(blk.slot)}
                  title={`${blk.slot}: ${blk.label}`}
                  className={`flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 transition-all ${
                    activeBuilderSlot === blk.slot
                      ? 'bg-[#0F3D3E] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-[9px] font-bold opacity-75">{blk.slot}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-xs border border-black/15"
                      style={{ backgroundColor: blk.swatchHex }}
                    />
                  </div>
                  <span className="whitespace-nowrap text-[9px] font-semibold">
                    {blk.shortLabel}
                  </span>
                </button>
              ))}
            </div>
          )}
          {/* Contextual Popover Slider (only shown when user opens Sun, Cut, or Explode) */}
          {activePopover && (
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur-md">
              {activePopover === 'sun' && (
                <>
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span className="text-xs font-semibold text-slate-700">Estudo Solar</span>
                  <input
                    type="range"
                    min={6}
                    max={18}
                    step={0.5}
                    value={sunHour}
                    onChange={(e) => {
                      if (!sunStudyEnabled) toggleSunStudy();
                      setSunHour(Number(e.target.value));
                    }}
                    className="w-32 accent-[#0F3D3E]"
                  />
                  <span className="w-10 font-mono text-xs font-bold text-[#0F3D3E]">
                    {Math.floor(sunHour)}:{sunHour % 1 === 0 ? '00' : '30'}
                  </span>
                  {sunStudyEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleSunStudy();
                        setActivePopover(null);
                      }}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
                    >
                      Desligar
                    </button>
                  )}
                </>
              )}

              {activePopover === 'cut' && (
                <>
                  <Scissors className="h-4 w-4 text-[#0F3D3E]" />
                  <span className="text-xs font-semibold text-slate-700">Corte 3D</span>
                  <input
                    type="range"
                    min={300}
                    max={3500}
                    step={50}
                    value={sectionCutHeightMm}
                    onChange={(e) => {
                      if (!sectionCutEnabled) toggleSectionCut();
                      setSectionCutHeightMm(Number(e.target.value));
                    }}
                    className="w-32 accent-[#0F3D3E]"
                  />
                  <span className="w-16 font-mono text-xs font-bold text-[#0F3D3E]">
                    {formatLength(sectionCutHeightMm, displayUnit)}
                  </span>
                  {sectionCutEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleSectionCut();
                        setActivePopover(null);
                      }}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
                    >
                      Desligar
                    </button>
                  )}
                </>
              )}

              {activePopover === 'explode' && (
                <>
                  <Expand className="h-4 w-4 text-[#0F3D3E]" />
                  <span className="text-xs font-semibold text-slate-700">Vista Explodida</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="w-32 accent-[#0F3D3E]"
                  />
                  <span className="w-10 font-mono text-xs font-bold text-[#0F3D3E]">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                  {explodeFactor > 0 && (
                    <button
                      type="button"
                      onClick={() => setExplodeFactor(0)}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
                    >
                      Zerar
                    </button>
                  )}
                </>
              )}

              {activePopover === 'level' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Layers className="h-4 w-4 text-[#0F3D3E]" />
                  <span className="text-xs font-semibold text-slate-700">Nível de Desenho</span>
                  {(
                    [
                      { label: 'Térreo 0m', mm: 0 },
                      { label: '2º Andar 2.8m', mm: 2800 },
                      { label: 'Cobertura 5.6m', mm: 5600 },
                    ] as const
                  ).map((lv) => (
                    <button
                      key={lv.mm}
                      type="button"
                      onClick={() => setWorkplaneYmm(lv.mm)}
                      className={`rounded-lg px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                        workplaneYmm === lv.mm
                          ? 'bg-[#0F3D3E] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {lv.label}
                    </button>
                  ))}
                  {selectedId && (
                    <button
                      type="button"
                      onClick={() => setWorkplaneFromSelectedTop()}
                      title="Colocar o plano de desenho exatamente no topo da peça selecionada"
                      className="rounded-lg border border-[#0F3D3E]/30 bg-[#E6F0F0] px-2 py-1 font-mono text-[10px] font-bold text-[#0F3D3E] hover:bg-[#0F3D3E] hover:text-white"
                    >
                      Topo da Peça
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Main Floating Glassmorphic Pill */}
          <div className="flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/92 p-1.5 shadow-xl backdrop-blur-md">
            {/* Camera Views */}
            <div className="hidden items-center gap-0.5 sm:flex">
              {(
                [
                  { id: 'iso', label: 'Iso' },
                  { id: 'front', label: 'Frente' },
                  { id: 'top', label: 'Topo' },
                  { id: 'right', label: 'Lateral' },
                ] as { id: CameraPreset; label: string }[]
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCameraPreset(cam.id)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                    cameraPreset === cam.id
                      ? 'bg-[#0F3D3E] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              {proEngineeringMode && (
                <>
                  <button
                    type="button"
                    onClick={toggleCameraProjection}
                    title="Alternar Projeção Perspectiva ↔ Paralela (Ortogonal)"
                    className={`ml-0.5 rounded-xl px-2 py-1.5 font-mono text-[10px] font-bold transition-all ${
                      cameraProjection === 'orthographic'
                        ? 'bg-[#0F3D3E] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cameraProjection === 'orthographic' ? 'Orto' : 'Persp'}
                  </button>
                  {cameraProjection === 'perspective' && (
                    <input
                      type="range"
                      min={22}
                      max={80}
                      step={2}
                      value={cameraFov}
                      onChange={(e) => setCameraFov(Number(e.target.value))}
                      title={`Campo de Visão (FOV): ${cameraFov}°`}
                      className="ml-1 hidden w-12 accent-[#0F3D3E] xl:block"
                    />
                  )}
                </>
              )}
            </div>

            <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

            {/* Render Modes (Clean: Realista / Maquete; Pro adds Stress / X-Ray) */}
            <div className="flex items-center gap-0.5">
              {(
                proEngineeringMode
                  ? ([
                      { id: 'pbr', label: 'Realista' },
                      { id: 'clay', label: 'Maquete' },
                      { id: 'stress', label: 'Stress' },
                      { id: 'xray', label: 'X-Ray' },
                    ] as { id: RenderMode; label: string }[])
                  : ([
                      { id: 'pbr', label: 'Realista' },
                      { id: 'clay', label: 'Maquete' },
                    ] as { id: RenderMode; label: string }[])
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRenderMode(m.id)}
                  className={`whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                    renderMode === m.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            {/* Quick Environment & View Toggles */}
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  const next: LightingMood =
                    lightingMood === 'day'
                      ? 'sunset'
                      : lightingMood === 'sunset'
                        ? 'night'
                        : 'day';
                  setLightingMood(next);
                }}
                title={`Atmosfera: ${lightingMood === 'day' ? 'Dia' : lightingMood === 'sunset' ? 'Entardecer' : 'Noite'} (clique para alternar)`}
                className={`rounded-xl p-1.5 transition-all ${
                  lightingMood === 'night'
                    ? 'bg-slate-900 text-amber-300'
                    : lightingMood === 'sunset'
                      ? 'bg-orange-100 text-orange-600'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {lightingMood === 'night' ? (
                  <Moon className="h-4 w-4" />
                ) : lightingMood === 'sunset' ? (
                  <Sunset className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleWalkMode}
                title="Caminhar em 1ª Pessoa (WASD)"
                className={`rounded-xl p-1.5 transition-all ${
                  walkMode
                    ? 'bg-[#0F3D3E] text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Footprints className="h-4 w-4" />
              </button>

              {proEngineeringMode && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!sunStudyEnabled) toggleSunStudy();
                      setActivePopover(activePopover === 'sun' ? null : 'sun');
                    }}
                    title="Estudo Solar (6h–18h)"
                    className={`rounded-xl p-1.5 transition-all ${
                      sunStudyEnabled || activePopover === 'sun'
                        ? 'bg-amber-100 text-amber-700'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!sectionCutEnabled) toggleSectionCut();
                      setActivePopover(activePopover === 'cut' ? null : 'cut');
                    }}
                    title="Corte Arquitetônico 3D"
                    className={`rounded-xl p-1.5 transition-all ${
                      sectionCutEnabled || activePopover === 'cut'
                        ? 'bg-[#E6F0F0] text-[#0F3D3E]'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Scissors className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePopover(activePopover === 'explode' ? null : 'explode')}
                    title="Vista Explodida (0–100%)"
                    className={`rounded-xl p-1.5 transition-all ${
                      explodeFactor > 0 || activePopover === 'explode'
                        ? 'bg-[#E6F0F0] text-[#0F3D3E]'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Expand className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleCinemaMode}
                    title="Modo Cinema 360° (sem UI)"
                    className="rounded-xl p-1.5 text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Film className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleDimensions}
                    title="Mostrar/ocultar Cotas 3D"
                    className={`hidden rounded-xl p-1.5 transition-all md:inline-flex ${
                      showDimensions
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    <Ruler className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleScaleFigure}
                    title="Boneco de Referência Humana (1,75m — estilo SketchUp)"
                    className={`hidden rounded-xl p-1.5 transition-all md:inline-flex ${
                      showScaleFigure
                        ? 'bg-slate-100 text-[#0F3D3E]'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    <User className="h-4 w-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setActivePopover(activePopover === 'level' ? null : 'level')}
                title={`Nível / Andar de Desenho: ${formatLength(workplaneYmm, displayUnit)}`}
                className={`flex items-center gap-1 rounded-xl px-2 py-1.5 font-mono text-[10px] font-bold transition-all ${
                  workplaneYmm > 0 || activePopover === 'level'
                    ? 'bg-[#0F3D3E] text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">
                  {workplaneYmm === 0 ? '0m' : formatLength(workplaneYmm, displayUnit)}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleMagneticSnap}
                title={
                  magneticSnapEnabled
                    ? 'Ímã Face-a-Face ATIVO ao mover (M) — clique para desativar'
                    : 'Ímã Face-a-Face DESLIGADO — clique para ativar'
                }
                className={`rounded-xl p-1.5 transition-all ${
                  magneticSnapEnabled
                    ? 'bg-[#E6F0F0] text-[#0F3D3E]'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <Magnet className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={toggleGrid}
                title="Mostrar/ocultar Grid"
                className={`hidden rounded-xl p-1.5 transition-all md:inline-flex ${
                  showGrid
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <Grid3x3 className="h-4 w-4" />
              </button>
            </div>

            {/* Minimal VCB (only visible when drawing or a freeform part is selected) */}
            {(drawMode || selectedId) && (
              <>
                <div className="mx-1 h-5 w-px bg-slate-200" />
                <form onSubmit={handleVcbSubmit} className="flex items-center px-1.5">
                  <input
                    type="text"
                    value={vcbInput}
                    onChange={(e) => setVcbInput(e.target.value)}
                    placeholder={
                      drawMode && drawStartPointMm
                        ? formatLength(drawPreviewLenMm, displayUnit)
                        : `${displayUnit} ↵`
                    }
                    title={`Digite uma medida em ${displayUnit} ou com sufixo (ex: 3.5m, 80cm, 450mm) + Enter`}
                    className="w-20 bg-transparent font-mono text-xs font-semibold text-[#0F3D3E] outline-none placeholder:text-slate-400"
                  />
                </form>
              </>
            )}
          </div>
        </div>
      )}

      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          preserveDrawingBuffer: true,
          antialias: true,
          localClippingEnabled: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
        }}
        camera={{ position: [5.5, 3.6, 6.8], fov: 38, near: 0.05, far: 160 }}
        onPointerMissed={() => {
          if (!measureMode && !drawMode) setSelectedId(null);
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          dom.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglLost(true);
          });
          dom.addEventListener('webglcontextrestored', () => {
            setWebglLost(false);
          });
        }}
      >
        {/* Dynamic Camera: Perspective (with live FOV) or True Parallel Orthographic */}
        {cameraProjection === 'orthographic' ? (
          <OrthographicCamera
            makeDefault
            position={[5.5, 3.6, 6.8]}
            zoom={85}
            near={-50}
            far={160}
          />
        ) : (
          <PerspectiveCamera
            makeDefault
            position={[5.5, 3.6, 6.8]}
            fov={cameraFov}
            near={0.05}
            far={160}
          />
        )}

        <CameraRefBridge cameraRef={activeCameraRef} />
        <SceneEnvironment
          lightingMood={lightingMood}
          renderMode={renderMode}
          sunStudyEnabled={sunStudyEnabled}
          sunPosition={sunPosition}
          showGrid={showGrid && !clientPresentationMode}
        />

        {/* Elevated Active Workplane Reference Grid (2º Andar / Cobertura / Topo da Peça) */}
        {workplaneYmm > 0 && !cinemaMode && !clientPresentationMode && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, workplaneYmm * MM_TO_M, 0]}
            raycast={() => null}
          >
            <planeGeometry args={[14, 14]} />
            <meshBasicMaterial color="#0F3D3E" transparent opacity={0.07} side={THREE.DoubleSide} />
            <Edges color="#0F3D3E" />
          </mesh>
        )}

        {(measureMode || drawMode || placeMode || pointMoveMode) && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, workplaneYmm * MM_TO_M + 0.003, 0]}
            onPointerMove={(e) => {
              if (placeMode) {
                handlePlaceHover(
                  [e.point.x * M_TO_MM, workplaneYmm, e.point.z * M_TO_MM],
                  [0, 1, 0],
                );
                return;
              }
              if (!drawMode && !pointMoveMode) return;
              const snapped = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM, workplaneYmm);
              setDrawHoverPtMm(snapped.pointMm);
              setHoverSnapKind(snapped.snapKind);
              setDrawPlaneNormal([0, 1, 0]);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (pointMoveMode && pointMoveDraft) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM, workplaneYmm).pointMm;
                commitPointMove(pt);
                setDrawHoverPtMm(null);
              } else if (placeMode) {
                if (!e.altKey) {
                  handlePlaceClick(
                    [e.point.x * M_TO_MM, workplaneYmm, e.point.z * M_TO_MM],
                    [0, 1, 0],
                  );
                }
              } else if (measureMode) {
                addMeasurePoint([e.point.x * M_TO_MM, workplaneYmm, e.point.z * M_TO_MM]);
              } else if (polygonMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM, workplaneYmm).pointMm;
                addPolygonVertex([pt[0], pt[2]]);
              } else if (arcMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM, workplaneYmm).pointMm;
                if (arcDraftPointsMm.length < 2) {
                  addArcDraftPoint(pt);
                } else {
                  commitArcWall(pt, 2800, 180);
                  setDrawHoverPtMm(null);
                }
              } else if (sweepMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM, workplaneYmm).pointMm;
                addSweepPoint([pt[0], workplaneYmm + 900, pt[2]]);
              } else if (drawMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM, workplaneYmm).pointMm;
                if (!drawStartPointMm) {
                  setDrawStartPoint(pt);
                } else {
                  if (circleMode) {
                    const radiusMm = Math.hypot(
                      pt[0] - drawStartPointMm[0],
                      pt[2] - drawStartPointMm[2],
                    );
                    addDrawnCircle(drawStartPointMm, radiusMm, 200);
                    setDrawHoverPtMm(null);
                  } else if (rectMode) {
                    addDrawnRectangle(drawStartPointMm, pt, 200, drawPlaneNormal);
                    setDrawHoverPtMm(null);
                  } else if (wallMode) {
                    // Chain Wall Drawing: automatically keep next wall anchored at `pt` until Esc!
                    addDrawnWall(drawStartPointMm, pt);
                    setDrawStartPoint(pt);
                  } else {
                    addDrawnBeam(drawStartPointMm, pt);
                    setDrawHoverPtMm(null);
                  }
                  setAxisLock('none');
                }
              }
            }}
          >
            <planeGeometry args={[30, 30]} />
            <meshBasicMaterial transparent opacity={0} />
          </mesh>
        )}

        {/* Live Minecraft-Style 3D Face-Snap Ghost Preview */}
        {placeMode && placeGhostPosMm && placeGhostGeometry && (
          <mesh
            position={[
              placeGhostPosMm[0] * MM_TO_M,
              placeGhostPosMm[1] * MM_TO_M,
              placeGhostPosMm[2] * MM_TO_M,
            ]}
            rotation={[0, builderRotationYRad, 0]}
            raycast={() => null}
          >
            <primitive object={placeGhostGeometry} attach="geometry" />
            <meshStandardMaterial
              color={activeBuilderPreset.swatchHex}
              transparent
              opacity={0.48}
              depthWrite={false}
            />
            <Edges color="#0F3D3E" />
          </mesh>
        )}

        {/* 3D Magnetic Inference Dot & Label (Endpoint Green / Midpoint Cyan / On Face Blue) */}
        <group
          position={
            drawHoverPtMm
              ? [
                  drawHoverPtMm[0] * MM_TO_M,
                  drawHoverPtMm[1] * MM_TO_M + 0.015,
                  drawHoverPtMm[2] * MM_TO_M,
                ]
              : [0, -100, 0]
          }
          visible={
            Boolean(
              (drawMode || pointMoveMode) &&
                drawHoverPtMm &&
                (hoverSnapKind === 'vertex' ||
                  hoverSnapKind === 'midpoint' ||
                  hoverSnapKind === 'face'),
            )
          }
        >
          <mesh>
            <sphereGeometry args={[0.052, 16, 16]} />
            <meshBasicMaterial
              color={
                hoverSnapKind === 'midpoint'
                  ? '#06B6D4'
                  : hoverSnapKind === 'face'
                    ? '#2563EB'
                    : '#10B981'
              }
            />
          </mesh>
          <Html position={[0, 0.14, 0]} center distanceFactor={8}>
            <div
              className={
                (drawMode || pointMoveMode) &&
                drawHoverPtMm &&
                (hoverSnapKind === 'vertex' ||
                  hoverSnapKind === 'midpoint' ||
                  hoverSnapKind === 'face')
                  ? 'pointer-events-none whitespace-nowrap rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow'
                  : 'hidden'
              }
            >
              {hoverSnapKind === 'vertex'
                ? 'Ponto Final'
                : hoverSnapKind === 'midpoint'
                  ? 'Ponto Médio'
                  : 'Na Face'}
            </div>
          </Html>
        </group>

        {/* Axis Lock Inference Guide Line (Red = X, Green = Y Vertical, Blue = Z) */}
        {drawMode && drawStartPointMm && axisLock !== 'none' && (
          <Line
            points={
              axisLock === 'x'
                ? [
                    [-12, drawStartPointMm[1] * MM_TO_M + 0.06, drawStartPointMm[2] * MM_TO_M],
                    [12, drawStartPointMm[1] * MM_TO_M + 0.06, drawStartPointMm[2] * MM_TO_M],
                  ]
                : axisLock === 'y'
                  ? [
                      [drawStartPointMm[0] * MM_TO_M, 0, drawStartPointMm[2] * MM_TO_M],
                      [drawStartPointMm[0] * MM_TO_M, 10, drawStartPointMm[2] * MM_TO_M],
                    ]
                  : [
                      [drawStartPointMm[0] * MM_TO_M, drawStartPointMm[1] * MM_TO_M + 0.06, -12],
                      [drawStartPointMm[0] * MM_TO_M, drawStartPointMm[1] * MM_TO_M + 0.06, 12],
                    ]
            }
            color={axisLock === 'x' ? '#DC2626' : axisLock === 'y' ? '#16A34A' : '#2563EB'}
            lineWidth={2.4}
          />
        )}

        {/* Vertical Drawing Plane when ArrowUp (Y Green Axis) is locked! */}
        {drawMode && drawStartPointMm && axisLock === 'y' && (
          <mesh
            position={[drawStartPointMm[0] * MM_TO_M, 3, drawStartPointMm[2] * MM_TO_M]}
            onPointerMove={(e) => {
              const clampedY = Math.max(
                drawStartPointMm[1] + 50,
                Math.round((e.point.y * M_TO_MM) / Math.max(10, snapMm)) * Math.max(10, snapMm),
              );
              setDrawHoverPtMm([drawStartPointMm[0], clampedY, drawStartPointMm[2]]);
              setHoverSnapKind('axis');
            }}
            onClick={(e) => {
              e.stopPropagation();
              const clampedY = Math.max(
                drawStartPointMm[1] + 50,
                Math.round((e.point.y * M_TO_MM) / Math.max(10, snapMm)) * Math.max(10, snapMm),
              );
              addDrawnBeam(drawStartPointMm, [drawStartPointMm[0], clampedY, drawStartPointMm[2]]);
              setDrawHoverPtMm(null);
              setAxisLock('none');
            }}
          >
            <planeGeometry args={[8, 12]} />
            <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
          </mesh>
        )}

        {/* Live Arc / Curved Wall 3-Click Preview */}
        {arcMode && arcDraftPointsMm.length > 0 && (
          <group>
            {arcDraftPointsMm.map((p, idx) => (
              <mesh key={`arc-pt-${idx}`} position={[p[0] * MM_TO_M, 0.08, p[2] * MM_TO_M]}>
                <sphereGeometry args={[0.06, 16, 16]} />
                <meshBasicMaterial color="#0F3D3E" />
              </mesh>
            ))}
            {arcDraftPointsMm.length === 1 && drawHoverPtMm && (
              <Line
                points={[
                  [arcDraftPointsMm[0][0] * MM_TO_M, 0.08, arcDraftPointsMm[0][2] * MM_TO_M],
                  [drawHoverPtMm[0] * MM_TO_M, 0.08, drawHoverPtMm[2] * MM_TO_M],
                ]}
                color="#0F3D3E"
                lineWidth={3}
              />
            )}
            {arcDraftPointsMm.length === 2 && drawHoverPtMm && (
              <Line
                points={Array.from({ length: 21 }, (_, i) => {
                  const t = i / 20;
                  const p0 = arcDraftPointsMm[0];
                  const p2 = arcDraftPointsMm[1];
                  const cx = 2 * drawHoverPtMm[0] - 0.5 * (p0[0] + p2[0]);
                  const cz = 2 * drawHoverPtMm[2] - 0.5 * (p0[2] + p2[2]);
                  const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * cx + t * t * p2[0];
                  const z = (1 - t) * (1 - t) * p0[2] + 2 * (1 - t) * t * cz + t * t * p2[2];
                  return [x * MM_TO_M, 0.12, z * MM_TO_M] as [number, number, number];
                })}
                color="#10B981"
                lineWidth={4}
              />
            )}
          </group>
        )}

        {/* Live Follow Me / Sweep Path Preview */}
        {sweepMode && sweepDraftPointsMm.length > 0 && (
          <group>
            {sweepDraftPointsMm.map((p, idx) => (
              <mesh key={`sw-pt-${idx}`} position={[p[0] * MM_TO_M, p[1] * MM_TO_M, p[2] * MM_TO_M]}>
                <sphereGeometry args={[0.055, 16, 16]} />
                <meshBasicMaterial color="#0F3D3E" />
              </mesh>
            ))}
            {(sweepDraftPointsMm.length >= 2 || drawHoverPtMm) && (
              <Line
                points={[
                  ...sweepDraftPointsMm.map((p): [number, number, number] => [
                    p[0] * MM_TO_M,
                    p[1] * MM_TO_M,
                    p[2] * MM_TO_M,
                  ]),
                  ...(drawHoverPtMm
                    ? [[drawHoverPtMm[0] * MM_TO_M, 0.9, drawHoverPtMm[2] * MM_TO_M] as [number, number, number]]
                    : []),
                ]}
                color="#0F3D3E"
                lineWidth={3.5}
              />
            )}
          </group>
        )}

        {/* Live Polygon Draft Preview */}
        {polygonMode && polygonDraftPointsMm.length > 0 && (
          <group>
            {polygonDraftPointsMm.map(([px, pz], idx) => (
              <mesh key={idx} position={[px * MM_TO_M, 0.05, pz * MM_TO_M]}>
                <sphereGeometry args={[0.05, 16, 16]} />
                <meshBasicMaterial color="#0F3D3E" />
              </mesh>
            ))}
            {polygonDraftPointsMm.length >= 2 && (
              <Line
                points={[
                  ...polygonDraftPointsMm.map(([px, pz]): [number, number, number] => [
                    px * MM_TO_M,
                    0.05,
                    pz * MM_TO_M,
                  ]),
                  ...(drawHoverPtMm
                    ? [[drawHoverPtMm[0] * MM_TO_M, 0.05, drawHoverPtMm[2] * MM_TO_M] as [number, number, number]]
                    : []),
                ]}
                color="#0F3D3E"
                lineWidth={3}
              />
            )}
          </group>
        )}

        {/* Live Interactive Rectangle Ghost Preview (Supports Horizontal Floor & Vertical Wall Faces) */}
        {rectMode && drawStartPointMm && drawHoverPtMm && (
          <mesh
            position={[
              ((drawStartPointMm[0] + drawHoverPtMm[0]) / 2) * MM_TO_M,
              ((drawStartPointMm[1] + drawHoverPtMm[1]) / 2) * MM_TO_M +
                (Math.abs(drawPlaneNormal[1]) >= 0.5 ? 0.1 : 0),
              ((drawStartPointMm[2] + drawHoverPtMm[2]) / 2) * MM_TO_M,
            ]}
          >
            <boxGeometry
              args={
                Math.abs(drawPlaneNormal[1]) >= 0.5
                  ? [
                      Math.max(0.05, Math.abs(drawHoverPtMm[0] - drawStartPointMm[0]) * MM_TO_M),
                      0.2,
                      Math.max(0.05, Math.abs(drawHoverPtMm[2] - drawStartPointMm[2]) * MM_TO_M),
                    ]
                  : Math.abs(drawPlaneNormal[0]) >= Math.abs(drawPlaneNormal[2])
                    ? [
                        0.2,
                        Math.max(0.05, Math.abs(drawHoverPtMm[1] - drawStartPointMm[1]) * MM_TO_M),
                        Math.max(0.05, Math.abs(drawHoverPtMm[2] - drawStartPointMm[2]) * MM_TO_M),
                      ]
                    : [
                        Math.max(0.05, Math.abs(drawHoverPtMm[0] - drawStartPointMm[0]) * MM_TO_M),
                        Math.max(0.05, Math.abs(drawHoverPtMm[1] - drawStartPointMm[1]) * MM_TO_M),
                        0.2,
                      ]
              }
            />
            <meshStandardMaterial color="#0F3D3E" transparent opacity={0.3} />
            <Edges color="#0F3D3E" />
          </mesh>
        )}

        {/* Live Interactive Circle Ghost Preview */}
        {circleMode && drawStartPointMm && drawHoverPtMm && (
          <group>
            <mesh
              position={[
                drawStartPointMm[0] * MM_TO_M,
                0.1,
                drawStartPointMm[2] * MM_TO_M,
              ]}
            >
              <cylinderGeometry
                args={[
                  Math.max(0.05, drawPreviewLenMm * MM_TO_M),
                  Math.max(0.05, drawPreviewLenMm * MM_TO_M),
                  0.2,
                  32,
                ]}
              />
              <meshStandardMaterial color="#0F3D3E" transparent opacity={0.3} />
              <Edges color="#0F3D3E" />
            </mesh>
            {drawPreviewLenMm >= 40 && (
              <Html
                position={[
                  drawStartPointMm[0] * MM_TO_M,
                  0.32,
                  drawStartPointMm[2] * MM_TO_M,
                ]}
                center
              >
                <div className="whitespace-nowrap rounded-full bg-[#0F3D3E] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-md">
                  R = {formatLength(drawPreviewLenMm, displayUnit)}
                </div>
              </Html>
            )}
          </group>
        )}

        {drawMode && !rectMode && !circleMode && !arcMode && !sweepMode && !polygonMode && drawStartPointMm && drawHoverPtMm && (
          <group>
            <mesh
              position={[
                drawStartPointMm[0] * MM_TO_M,
                drawStartPointMm[1] * MM_TO_M,
                drawStartPointMm[2] * MM_TO_M,
              ]}
            >
              <sphereGeometry args={[0.045, 16, 16]} />
              <meshBasicMaterial color="#0F3D3E" />
            </mesh>
            <Line
              points={[
                [
                  drawStartPointMm[0] * MM_TO_M,
                  drawStartPointMm[1] * MM_TO_M,
                  drawStartPointMm[2] * MM_TO_M,
                ],
                [
                  drawHoverPtMm[0] * MM_TO_M,
                  drawHoverPtMm[1] * MM_TO_M,
                  drawHoverPtMm[2] * MM_TO_M,
                ],
              ]}
              color="#0F3D3E"
              lineWidth={3}
            />
            {drawPreviewLenMm >= 40 && (
              <Html
                position={[
                  ((drawStartPointMm[0] + drawHoverPtMm[0]) / 2) * MM_TO_M,
                  0.22,
                  ((drawStartPointMm[2] + drawHoverPtMm[2]) / 2) * MM_TO_M,
                ]}
                center
              >
                <div className="whitespace-nowrap rounded-full bg-[#0F3D3E] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-md">
                  {formatLength(drawPreviewLenMm, displayUnit)}
                </div>
              </Html>
            )}
          </group>
        )}

        {config.template !== 'blank-canvas' && (
          <mesh position={[0, -0.025, 0]} receiveShadow>
            <boxGeometry args={[widthM + 0.9, 0.05, Math.max(0.65, config.depthMm * MM_TO_M + 0.5)]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.9} metalness={0.05} />
          </mesh>
        )}

        {sectionCutEnabled && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, sectionCutHeightMm * MM_TO_M, 0]}>
            <planeGeometry args={[7, 7]} />
            <meshBasicMaterial color="#0F3D3E" transparent opacity={0.08} side={THREE.DoubleSide} />
            <Edges color="#0F3D3E" />
          </mesh>
        )}

        {showCenterOfGravity && structuralReport && !cinemaMode && (
          <group
            position={[
              structuralReport.centerOfGravityMm[0] * MM_TO_M,
              structuralReport.centerOfGravityMm[1] * MM_TO_M,
              structuralReport.centerOfGravityMm[2] * MM_TO_M,
            ]}
          >
            <mesh>
              <sphereGeometry args={[0.11, 20, 20]} />
              <meshStandardMaterial color="#F59E0B" emissive="#D97706" emissiveIntensity={0.6} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.16, 0.21, 32]} />
              <meshBasicMaterial color="#F59E0B" side={THREE.DoubleSide} />
            </mesh>
            <Html position={[0, 0.28, 0]} center distanceFactor={8}>
              <div className="pointer-events-none whitespace-nowrap rounded-full border border-amber-400 bg-amber-950/90 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-200 shadow-lg">
                CoG · {structuralReport.totalMassKg} kg · {structuralReport.totalVerticalLoadKn} kN
              </div>
            </Html>
          </group>
        )}

        {showScaleFigure && !cinemaMode && (
          <ArchitecturalScaleFigure
            position={[-(widthM / 2 + 0.95), 0, Math.max(0.9, config.depthMm * MM_TO_M * 0.4)]}
          />
        )}

        <group ref={sceneGroupRef}>
          {renderedElements.map((el) => {
            const explodeOffsetMm: [number, number, number] =
              explodeFactor > 0
                ? [
                    (el.positionMm[0] - sceneCenterMm[0]) * explodeFactor * 0.9,
                    Math.max(0, (el.positionMm[1] - sceneCenterMm[1]) * explodeFactor * 0.9),
                    (el.positionMm[2] - sceneCenterMm[2]) * explodeFactor * 0.9,
                  ]
                : [0, 0, 0];

            return (
              <CadMesh
                key={el.id}
                element={el}
                isSelected={selectedIds.includes(el.id)}
                isPrimarySelected={selectedId === el.id}
                renderMode={renderMode}
                lightingMood={lightingMood}
                stressColor={structuralReport?.byElementId[el.id]?.heatmapColor}
                explodeOffsetMm={explodeOffsetMm}
                gizmoMode={gizmoMode}
                snapMm={snapMm}
                displayUnit={displayUnit}
                measureMode={measureMode}
                drawMode={drawMode}
                paintMode={paintMode}
                eyedropperMode={eyedropperMode}
                pushPullFaceMode={pushPullFaceMode}
                placeMode={placeMode}
                pointMoveMode={pointMoveMode}
                lastPushPullDeltaMm={lastPushPullDeltaMm}
                readOnly={clientPresentationMode}
                clippingPlanes={clippingPlanes}
                onSelect={toggleSelectId}
                onContextMenu={(id, name, x, y) => setContextMenu({ elementId: id, elementName: name, x, y })}
                onPaint={(id) => paintElement(id)}
                onSampleColor={(id) => sampleColorFromElement(id)}
                onMeasureClick={addMeasurePoint}
                onSurfaceHover={handleSurfaceHover}
                onSurfaceClick={handleSurfaceClick}
                onPointMovePick={handlePointMovePick}
                onPlaceHover={handlePlaceHover}
                onPlaceClick={handlePlaceClick}
                onDraggingChange={setIsDraggingGizmo}
                onPushPullFace={pushPullElementFace}
                onCommitTransform={(id, patch) => transformElement(id, patch, true)}
                onAltClone={duplicateElementAt}
              />
            );
          })}

          {/* Imported External .GLB / .STL 3D Assets */}
          {importedModels.map((model) => (
            <ImportedModelMesh key={model.id} model={model} />
          ))}
        </group>

        {/* Persistent Dashed 3D Construction Guides & Protractor Lines (SketchUp Tape Measure) */}
        {showGuides &&
          constructionGuides.map((g) => {
            const aM: [number, number, number] = [
              g.startMm[0] * MM_TO_M,
              Math.max(0.02, g.startMm[1] * MM_TO_M),
              g.startMm[2] * MM_TO_M,
            ];
            const bM: [number, number, number] = [
              g.endMm[0] * MM_TO_M,
              Math.max(0.02, g.endMm[1] * MM_TO_M),
              g.endMm[2] * MM_TO_M,
            ];
            const midM: [number, number, number] = [
              (aM[0] + bM[0]) / 2,
              (aM[1] + bM[1]) / 2 + 0.08,
              (aM[2] + bM[2]) / 2,
            ];
            return (
              <group key={g.id}>
                <Line
                  points={[aM, bM]}
                  color={g.kind === 'angle' ? '#0D9488' : '#0F3D3E'}
                  lineWidth={1.6}
                  dashed
                  dashSize={0.18}
                  gapSize={0.12}
                />
                <mesh position={aM}>
                  <sphereGeometry args={[0.032, 10, 10]} />
                  <meshBasicMaterial color="#0F3D3E" />
                </mesh>
                <mesh position={bM}>
                  <sphereGeometry args={[0.032, 10, 10]} />
                  <meshBasicMaterial color="#0F3D3E" />
                </mesh>
                {g.label && !cinemaMode && (
                  <Html position={midM} center distanceFactor={10}>
                    <div className="pointer-events-none whitespace-nowrap rounded border border-[#0F3D3E]/30 bg-white/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0F3D3E] shadow-xs">
                      {g.label}
                    </div>
                  </Html>
                )}
              </group>
            );
          })}

        {measurePoints.map((pt, idx) => (
          <mesh key={idx} position={[pt[0] * MM_TO_M, pt[1] * MM_TO_M, pt[2] * MM_TO_M]}>
            <sphereGeometry args={[0.045, 16, 16]} />
            <meshBasicMaterial color="#0F3D3E" />
          </mesh>
        ))}

        {measurePoints.length === 2 && measureResult && measureMidpointM && (
          <group>
            <Line
              points={[
                [
                  measurePoints[0][0] * MM_TO_M,
                  measurePoints[0][1] * MM_TO_M,
                  measurePoints[0][2] * MM_TO_M,
                ],
                [
                  measurePoints[1][0] * MM_TO_M,
                  measurePoints[1][1] * MM_TO_M,
                  measurePoints[1][2] * MM_TO_M,
                ],
              ]}
              color="#0F3D3E"
              lineWidth={2.5}
            />
            <Html position={measureMidpointM} center>
              <div className="whitespace-nowrap rounded-full bg-[#0F3D3E] px-3 py-1 font-mono text-[11px] font-bold text-white shadow-lg">
                {formatLength(measureResult.distanceMm, displayUnit)}
                <span className="ml-1.5 font-normal opacity-80">
                  (ΔX {formatLength(measureResult.dxMm, displayUnit)} · ΔY{' '}
                  {formatLength(measureResult.dyMm, displayUnit)} · ΔZ{' '}
                  {formatLength(measureResult.dzMm, displayUnit)})
                </span>
              </div>
            </Html>
          </group>
        )}

        {/* Point-to-Point Move (M -> A->B) Live Guide Line */}
        {pointMoveDraft && drawHoverPtMm && (
          <group>
            <Line
              points={[
                [
                  pointMoveDraft.fromPtMm[0] * MM_TO_M,
                  pointMoveDraft.fromPtMm[1] * MM_TO_M,
                  pointMoveDraft.fromPtMm[2] * MM_TO_M,
                ],
                [
                  drawHoverPtMm[0] * MM_TO_M,
                  drawHoverPtMm[1] * MM_TO_M,
                  drawHoverPtMm[2] * MM_TO_M,
                ],
              ]}
              color="#0F3D3E"
              lineWidth={2.5}
              dashed
              dashSize={0.14}
              gapSize={0.08}
            />
            <mesh
              position={[
                pointMoveDraft.fromPtMm[0] * MM_TO_M,
                pointMoveDraft.fromPtMm[1] * MM_TO_M,
                pointMoveDraft.fromPtMm[2] * MM_TO_M,
              ]}
            >
              <sphereGeometry args={[0.055, 16, 16]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
          </group>
        )}

        {/* 3D Vertex Handles on Selected Custom Polygon (click a corner to expand +100mm, Alt+click -100mm) */}
        {!clientPresentationMode &&
          !cinemaMode &&
          selectedId &&
          (() => {
            const poly = allElements.find(
              (el) => el.id === selectedId && el.shapeType === 'polygon' && el.polygonPointsMm?.length,
            );
            if (!poly || !poly.polygonPointsMm) return null;
            return poly.polygonPointsMm.map(([vx, vz], idx) => (
              <mesh
                key={`poly-v-${poly.id}-${idx}`}
                position={[
                  (poly.positionMm[0] + vx) * MM_TO_M,
                  (poly.positionMm[1] + poly.sizeMm[1] / 2) * MM_TO_M + 0.04,
                  (poly.positionMm[2] + vz) * MM_TO_M,
                ]}
                onClick={(e) => {
                  e.stopPropagation();
                  const len = Math.hypot(vx, vz) || 1;
                  const step = e.altKey ? -100 : 100;
                  updatePolygonVertex(poly.id, idx, [
                    Math.round(vx + (vx / len) * step),
                    Math.round(vz + (vz / len) * step),
                  ]);
                }}
              >
                <sphereGeometry args={[0.055, 14, 14]} />
                <meshBasicMaterial color="#0F3D3E" />
              </mesh>
            ));
          })()}

        <group>
          <Html position={[0, heightM + 0.3, 0]} center distanceFactor={8}>
            <div
              className={
                showDimensions &&
                !cinemaMode &&
                !clientPresentationMode &&
                config.template !== 'blank-canvas'
                  ? 'whitespace-nowrap rounded-full border border-slate-200 bg-white/95 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 shadow-sm'
                  : 'hidden'
              }
            >
              L {formatLength(config.widthMm, displayUnit)}
            </div>
          </Html>
          <Html position={[widthM / 2 + 0.38, heightM / 2 + 0.05, 0]} center distanceFactor={8}>
            <div
              className={
                showDimensions &&
                !cinemaMode &&
                !clientPresentationMode &&
                config.template !== 'blank-canvas'
                  ? 'whitespace-nowrap rounded-full border border-slate-200 bg-white/95 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 shadow-sm'
                  : 'hidden'
              }
            >
              H {formatLength(config.heightMm, displayUnit)}
            </div>
          </Html>
        </group>

        {floorplanUnderlay && <FloorplanUnderlayMesh underlay={floorplanUnderlay} />}

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enabled={!isDraggingGizmo && !marqueeBox}
          autoRotate={cinemaMode}
          autoRotateSpeed={1.6}
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={1.2}
          maxDistance={18}
        />

        <SceneCameraController controlsRef={controlsRef} cameraPoseRef={cameraPoseRef} />

        {!cinemaMode && !clientPresentationMode && (
          <GizmoHelper alignment="bottom-right" margin={[72, 76]}>
            <GizmoViewport axisColors={['#DC2626', '#0F3D3E', '#2563EB']} labelColor="#FFFFFF" />
          </GizmoHelper>
        )}
      </Canvas>

      {/* Graceful WebGL Context Lost Recovery Banner */}
      {webglLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className="max-w-sm rounded-2xl bg-white p-5 text-center shadow-2xl">
            <p className="font-display text-sm font-bold text-slate-900">
              GPU WebGL pausada pelo navegador
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Seu projeto está salvo automaticamente. Recarregue para restaurar a renderização 3D.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-[#0F3D3E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B2F30]"
            >
              Restaurar Viewport 3D
            </button>
          </div>
        </div>
      )}

      {/* Right-Click 3D Context Menu (SketchUp / Figma style) */}
      <ContextMenu3D
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        onAction={handleContextAction}
      />
    </div>
  );
};
