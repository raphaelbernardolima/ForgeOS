import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  ContactShadows,
  Edges,
  GizmoHelper,
  GizmoViewport,
  Grid,
  Html,
  Line,
  OrbitControls,
  Sky,
  TransformControls,
} from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  CAD_MATERIALS,
  analyzeStructure,
  computeMeasure3D,
  getProfile2DPolygonMm,
  type CadElement3D,
} from '@/engine';
import {
  useStudioStore,
  type CameraPreset,
  type RenderMode,
  type StudioTool,
} from '@/core/store/useStudioStore';

const MM_TO_M = 0.001;
const M_TO_MM = 1000;

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  iso: { pos: [3.6, 2.4, 4.2], target: [0, 1.05, 0] },
  front: { pos: [0, 1.15, 5.0], target: [0, 1.05, 0] },
  top: { pos: [0, 5.8, 0.01], target: [0, 0, 0] },
  right: { pos: [5.0, 1.15, 0], target: [0, 1.05, 0] },
};

function toolToGizmoMode(tool: StudioTool): 'translate' | 'scale' | 'rotate' | null {
  if (tool === 'move') return 'translate';
  if (tool === 'extrude') return 'scale';
  if (tool === 'rotate') return 'rotate';
  return null;
}

const CameraRig: React.FC<{
  preset: CameraPreset;
  revision: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}> = ({ preset, revision, controlsRef }) => {
  const { camera } = useThree();

  useEffect(() => {
    const cfg = CAMERA_PRESETS[preset];
    camera.position.set(...cfg.pos);
    if (controlsRef.current) {
      controlsRef.current.target.set(...cfg.target);
      controlsRef.current.update();
    } else {
      camera.lookAt(...cfg.target);
    }
  }, [preset, revision, camera, controlsRef]);

  return null;
};

/**
 * Builds real extruded Three.js BufferGeometry for L-Angle, U-Channel, and I-Beam profiles.
 */
function useProfileGeometry(element: CadElement3D): THREE.BufferGeometry | null {
  return useMemo(() => {
    const p = element.profileType;
    if (p !== 'angle-l' && p !== 'channel-u' && p !== 'i-beam') return null;

    const [wMm, hMm, dMm] = element.sizeMm;
    const isHorizontalX = wMm >= hMm && wMm >= dMm;
    const secW = isHorizontalX ? hMm : wMm;
    const secD = dMm;
    const lenMm = isHorizontalX ? wMm : hMm;

    const poly = getProfile2DPolygonMm(p, secW, secD, element.wallThicknessMm);
    const shape = new THREE.Shape();
    poly.forEach(([x, y], idx) => {
      if (idx === 0) shape.moveTo(x * MM_TO_M, y * MM_TO_M);
      else shape.lineTo(x * MM_TO_M, y * MM_TO_M);
    });
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: lenMm * MM_TO_M,
      bevelEnabled: false,
    });
    geom.center();

    if (isHorizontalX) {
      geom.rotateY(Math.PI / 2);
    } else {
      geom.rotateX(Math.PI / 2);
    }
    return geom;
  }, [element.profileType, element.sizeMm, element.wallThicknessMm]);
}

interface CadMeshProps {
  element: CadElement3D;
  isSelected: boolean;
  renderMode: RenderMode;
  stressColor?: string;
  explodeOffsetMm: [number, number, number];
  gizmoMode: 'translate' | 'scale' | 'rotate' | null;
  snapMm: number;
  measureMode: boolean;
  drawMode: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: (id: string) => void;
  onMeasureClick: (ptMm: [number, number, number]) => void;
  onDraggingChange: (dragging: boolean) => void;
  onCommitTransform: (
    id: string,
    patch: {
      positionMm?: [number, number, number];
      sizeMm?: [number, number, number];
      rotationRad?: [number, number, number];
    },
  ) => void;
}

const CadMesh: React.FC<CadMeshProps> = ({
  element,
  isSelected,
  renderMode,
  stressColor,
  explodeOffsetMm,
  gizmoMode,
  snapMm,
  measureMode,
  drawMode,
  clippingPlanes,
  onSelect,
  onMeasureClick,
  onDraggingChange,
  onCommitTransform,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const [hovered, setHovered] = useState(false);
  const mat = CAD_MATERIALS[element.material];
  const extrudedGeometry = useProfileGeometry(element);

  useEffect(() => {
    return () => {
      extrudedGeometry?.dispose();
    };
  }, [extrudedGeometry]);

  const pos: [number, number, number] = [
    (element.positionMm[0] + explodeOffsetMm[0]) * MM_TO_M,
    (element.positionMm[1] + explodeOffsetMm[1]) * MM_TO_M,
    (element.positionMm[2] + explodeOffsetMm[2]) * MM_TO_M,
  ];
  const size: [number, number, number] = [
    element.sizeMm[0] * MM_TO_M,
    element.sizeMm[1] * MM_TO_M,
    element.sizeMm[2] * MM_TO_M,
  ];

  const isClay = renderMode === 'clay';
  const isStress = renderMode === 'stress';
  const isXray = renderMode === 'xray';
  const isWireframe = renderMode === 'wireframe';

  const baseColor = isStress
    ? (stressColor ?? '#10B981')
    : isSelected
      ? '#145254'
      : isClay
        ? '#F8FAFC'
        : isXray
          ? '#0F3D3E'
          : mat.colorHex;

  const edgeColor = isSelected
    ? '#0F3D3E'
    : hovered
      ? '#1E5F61'
      : isClay
        ? '#0F172A'
        : '#1E293B';

  const showGizmo = isSelected && !element.isParametric && !element.locked && gizmoMode !== null;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (drawMode) return;
    if (measureMode) {
      onMeasureClick([e.point.x * M_TO_MM, e.point.y * M_TO_MM, e.point.z * M_TO_MM]);
      return;
    }
    onSelect(element.id);
  };

  const handleMouseUp = () => {
    onDraggingChange(false);
    const mesh = meshRef.current;
    if (!mesh) return;

    const nextPosMm: [number, number, number] = [
      mesh.position.x * M_TO_MM,
      mesh.position.y * M_TO_MM,
      mesh.position.z * M_TO_MM,
    ];
    const nextSizeMm: [number, number, number] = [
      Math.max(20, element.sizeMm[0] * Math.abs(mesh.scale.x)),
      Math.max(20, element.sizeMm[1] * Math.abs(mesh.scale.y)),
      Math.max(20, element.sizeMm[2] * Math.abs(mesh.scale.z)),
    ];
    const nextRot: [number, number, number] = [
      mesh.rotation.x,
      mesh.rotation.y,
      mesh.rotation.z,
    ];

    mesh.scale.set(1, 1, 1);
    onCommitTransform(element.id, {
      positionMm: nextPosMm,
      sizeMm: nextSizeMm,
      rotationRad: nextRot,
    });
  };

  const renderGeometry = () => {
    if (extrudedGeometry) {
      return <primitive object={extrudedGeometry} attach="geometry" />;
    }
    if (element.profileType === 'round-tube') {
      const isHorizontalX = size[0] > size[1];
      const radius = Math.min(size[0], size[1], size[2]) / 2;
      const length = Math.max(size[0], size[1], size[2]);
      return (
        <cylinderGeometry
          args={[radius, radius, length, 20]}
          onUpdate={(g) => {
            if (isHorizontalX) g.rotateZ(Math.PI / 2);
          }}
        />
      );
    }
    return <boxGeometry args={size} />;
  };

  const meshNode = (
    <mesh
      ref={meshRef}
      position={pos}
      rotation={element.rotationRad}
      castShadow
      receiveShadow
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = measureMode || drawMode ? 'crosshair' : 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {renderGeometry()}
      <meshStandardMaterial
        color={baseColor}
        metalness={isClay ? 0.05 : mat.metalness}
        roughness={isClay ? 0.88 : mat.roughness}
        transparent={isXray || Boolean(mat.transparent)}
        opacity={isXray ? 0.35 : (mat.opacity ?? 1)}
        wireframe={isWireframe}
        clippingPlanes={clippingPlanes}
        clipShadows
        side={clippingPlanes.length > 0 ? THREE.DoubleSide : THREE.FrontSide}
      />
      <Edges scale={isSelected ? 1.005 : 1.001} threshold={15} color={edgeColor} />
    </mesh>
  );

  if (showGizmo && gizmoMode) {
    return (
      <TransformControls
        mode={gizmoMode}
        translationSnap={snapMm * MM_TO_M}
        rotationSnap={Math.PI / 12}
        scaleSnap={0.05}
        onMouseDown={() => onDraggingChange(true)}
        onMouseUp={handleMouseUp}
      >
        {meshNode}
      </TransformControls>
    );
  }

  return meshNode;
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
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);
  const [drawHoverPtMm, setDrawHoverPtMm] = useState<[number, number, number] | null>(null);
  const [vcbInput, setVcbInput] = useState('');

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    activeTool,
    renderMode,
    selectedId,
    snapMm,
    setSelectedId,
    setRenderMode,
    cameraPreset,
    cameraRevision,
    showDimensions,
    showGrid,
    measurePoints,
    drawStartPointMm,
    sunStudyEnabled,
    sunHour,
    sectionCutEnabled,
    sectionCutHeightMm,
    explodeFactor,
    cinemaMode,
    setExplodeFactor,
    toggleCinemaMode,
    addMeasurePoint,
    clearMeasure,
    setDrawStartPoint,
    addDrawnBeam,
    transformElement,
  } = useStudioStore();

  const structuralReport = useMemo(() => {
    if (renderMode !== 'stress') return null;
    return analyzeStructure(
      [...parametricElements, ...customElements].filter(
        (el) => el.visible && !hiddenLayers[el.layer],
      ),
    );
  }, [renderMode, parametricElements, customElements, hiddenLayers]);

  const clippingPlanes = useMemo(() => {
    if (!sectionCutEnabled) return [];
    return [new THREE.Plane(new THREE.Vector3(0, -1, 0), sectionCutHeightMm * MM_TO_M)];
  }, [sectionCutEnabled, sectionCutHeightMm]);

  const sunPosition = useMemo<[number, number, number]>(() => {
    // Map sunHour (6..18) to realistic solar arc (east -> zenith -> west)
    const t = (sunHour - 6) / 12; // 0..1
    const elevation = Math.sin(t * Math.PI) * 14 + 1.5;
    const x = -Math.cos(t * Math.PI) * 14;
    const z = 7;
    return [x, elevation, z];
  }, [sunHour]);

  const allElements = useMemo(
    () =>
      [...parametricElements, ...customElements].filter(
        (el) => el.visible && !hiddenLayers[el.layer],
      ),
    [parametricElements, customElements, hiddenLayers],
  );

  // Geometric center of mass for smooth radial Exploded View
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

  const widthM = config.widthMm * MM_TO_M;
  const heightM = config.heightMm * MM_TO_M;
  const gizmoMode = toolToGizmoMode(activeTool);
  const measureMode = activeTool === 'measure';
  const drawMode = activeTool === 'draw';

  const snapPt = (xMm: number, zMm: number): [number, number, number] => [
    Math.round(xMm / snapMm) * snapMm,
    40,
    Math.round(zMm / snapMm) * snapMm,
  ];

  const handleVcbSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mm = Number(vcbInput.trim());
    if (!Number.isFinite(mm) || mm < 40) {
      setVcbInput('');
      return;
    }

    if (drawMode && drawStartPointMm && drawHoverPtMm) {
      const dx = drawHoverPtMm[0] - drawStartPointMm[0];
      const dz = drawHoverPtMm[2] - drawStartPointMm[2];
      const len = Math.hypot(dx, dz) || 1;
      const targetEnd: [number, number, number] = [
        drawStartPointMm[0] + (dx / len) * mm,
        drawStartPointMm[1],
        drawStartPointMm[2] + (dz / len) * mm,
      ];
      addDrawnBeam(drawStartPointMm, targetEnd);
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
        drawHoverPtMm[2] - drawStartPointMm[2],
      ),
    );
  }, [drawStartPointMm, drawHoverPtMm]);

  return (
    <div
      ref={canvasContainerRef}
      className="relative h-full w-full select-none overflow-hidden bg-[#E8EEF3]"
    >
      {/* Top-left Model Badge + Active Tool Prompt */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
        <span className="border border-slate-300/90 bg-white/95 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-slate-800 shadow-xs backdrop-blur-sm">
          MODEL: {config.modelCode}
        </span>
        <span className="border border-slate-300/90 bg-white/90 px-2 py-1 font-mono text-[11px] text-slate-600 backdrop-blur-sm">
          {config.widthMm} × {config.heightMm} mm
        </span>

        {drawMode && (
          <span className="border border-[#0F3D3E] bg-[#0F3D3E] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
            DESENHAR PERFIL (L):{' '}
            {drawStartPointMm
              ? `Clique no ponto final (${drawPreviewLenMm} mm) ou digite no VCB`
              : 'Clique no ponto inicial no grid'}
          </span>
        )}

        {measureMode && (
          <span className="pointer-events-auto flex items-center gap-2 border border-[#0F3D3E] bg-[#0F3D3E] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
            <span>
              TRENA 3D:{' '}
              {measurePoints.length === 0
                ? 'Clique no ponto A'
                : measurePoints.length === 1
                  ? 'Clique no ponto B'
                  : `${measureResult?.distanceMm ?? 0} mm`}
            </span>
            {measurePoints.length > 0 && (
              <button
                type="button"
                onClick={clearMeasure}
                className="underline opacity-85 hover:opacity-100"
              >
                Limpar
              </button>
            )}
          </span>
        )}
      </div>

      {/* Top-right Render Mode Switcher (PBR / Clay / Stress FEA / X-Ray / WF) + Explode Slider */}
      <div className="absolute right-4 top-4 z-10 flex flex-col items-end gap-2">
        {cinemaMode ? (
          <button
            type="button"
            onClick={toggleCinemaMode}
            className="border border-[#0F3D3E] bg-[#0F3D3E] px-3 py-1.5 font-mono text-[11px] font-bold text-white shadow-md hover:bg-[#0B2F30]"
          >
            Sair do Modo Cinema 360°
          </button>
        ) : (
          <>
            <div className="hidden items-center border border-slate-300/90 bg-white/95 p-0.5 shadow-xs backdrop-blur-sm sm:flex">
              {(
                [
                  { id: 'pbr', label: 'PBR' },
                  { id: 'clay', label: 'Clay' },
                  { id: 'stress', label: 'Stress' },
                  { id: 'xray', label: 'X-Ray' },
                  { id: 'wireframe', label: 'WF' },
                ] as { id: RenderMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRenderMode(m.id)}
                  className={`px-2 py-1 font-mono text-[10px] font-semibold uppercase transition-colors ${
                    renderMode === m.id
                      ? 'bg-[#0F3D3E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Exploded View Slider (SolidWorks / Fusion 360 style) */}
            <div className="hidden items-center gap-2 border border-slate-300/90 bg-white/95 px-2.5 py-1 shadow-xs backdrop-blur-sm sm:flex">
              <span className="font-mono text-[10px] font-bold uppercase text-[#0F3D3E]">
                Explodir
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explodeFactor}
                onChange={(e) => setExplodeFactor(Number(e.target.value))}
                className="w-20 accent-[#0F3D3E]"
              />
              <span className="w-8 text-right font-mono text-[10px] font-semibold text-slate-600">
                {Math.round(explodeFactor * 100)}%
              </span>
            </div>

            {/* Live Structural Stress FEA HUD */}
            {structuralReport && (
              <div className="w-64 border border-slate-300 bg-white/95 p-3 font-mono text-[10px] shadow-md backdrop-blur-sm">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="font-bold uppercase text-[#0F3D3E]">
                    Análise Estrutural (NBR 8800)
                  </span>
                  <span
                    className={`px-1.5 py-0.5 font-bold uppercase text-white ${
                      structuralReport.overallStatus === 'safe'
                        ? 'bg-emerald-600'
                        : structuralReport.overallStatus === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-red-600'
                    }`}
                  >
                    {structuralReport.overallStatus === 'safe'
                      ? 'SEGURO'
                      : structuralReport.overallStatus === 'warning'
                        ? 'ATENÇÃO'
                        : 'CRÍTICO'}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-slate-700">
                  <div>
                    <span className="text-slate-400">Flecha Máx:</span>{' '}
                    <strong>{structuralReport.maxDeflectionMm} mm</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">FS Mín:</span>{' '}
                    <strong>{structuralReport.minSafetyFactor}×</strong>
                  </div>
                </div>
                <p className="mt-1 truncate text-slate-500">
                  Ponto crítico: {structuralReport.worstElementName}
                </p>
                <p className="mt-1.5 border-t border-slate-100 pt-1 text-[9px] leading-tight text-slate-400">
                  Pré-dimensionamento Euler-Bernoulli indicativo. Obras reais exigem ART/RRT.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom-left SketchUp Value Control Box (VCB) + Shortcuts */}
      <div className="absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-2">
        <form
          onSubmit={handleVcbSubmit}
          className="flex items-center border border-slate-300 bg-white/95 px-2.5 py-1 shadow-xs backdrop-blur-sm focus-within:border-[#0F3D3E]"
        >
          <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0F3D3E]">
            VCB
          </span>
          <input
            type="text"
            value={vcbInput}
            onChange={(e) => setVcbInput(e.target.value)}
            placeholder={
              drawMode && drawStartPointMm
                ? `${drawPreviewLenMm} mm`
                : 'Medida exata (mm)...'
            }
            className="w-32 bg-transparent font-mono text-[11px] font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
          />
          <span className="font-mono text-[10px] text-slate-400">↵</span>
        </form>

        <div className="pointer-events-none hidden items-center gap-2.5 border border-slate-300/80 bg-white/90 px-3 py-1.5 font-mono text-[10px] text-slate-600 backdrop-blur-sm xl:flex">
          <span>L: Desenhar</span>
          <span className="text-slate-300">|</span>
          <span>M: Mover</span>
          <span className="text-slate-300">|</span>
          <span>P: Push/Pull</span>
          <span className="text-slate-300">|</span>
          <span>Q: Girar</span>
          <span className="text-slate-300">|</span>
          <span>T: Trena</span>
        </div>
      </div>

      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true, localClippingEnabled: true }}
        camera={{ position: [4.2, 2.8, 4.8], fov: 38, near: 0.05, far: 120 }}
        onPointerMissed={() => {
          if (!measureMode && !drawMode) setSelectedId(null);
        }}
      >
        {sunStudyEnabled ? (
          <Sky
            distance={450000}
            sunPosition={sunPosition}
            inclination={0.49}
            azimuth={0.25}
          />
        ) : (
          <>
            <color attach="background" args={[renderMode === 'clay' ? '#F1F5F9' : '#E8EEF3']} />
            <fog attach="fog" args={['#E8EEF3', 16, 40]} />
          </>
        )}

        {/* Architectural Studio / Real Solar Lighting */}
        <ambientLight intensity={sunStudyEnabled ? 0.55 : 0.78} />
        <directionalLight
          position={sunStudyEnabled ? sunPosition : [6, 10, 6]}
          intensity={sunStudyEnabled ? 2.0 : 1.35}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
        />
        <directionalLight position={[-5, 4, -4]} intensity={0.45} color="#dbeafe" />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.45]} />

        {/* Precision Millimeter Architectural Grid */}
        {showGrid && (
          <Grid
            position={[0, 0.001, 0]}
            args={[20, 20]}
            cellSize={0.25}
            cellThickness={0.6}
            cellColor="#CBD5E1"
            sectionSize={1}
            sectionThickness={1.1}
            sectionColor="#94A3B8"
            fadeDistance={18}
            fadeStrength={1.2}
            infiniteGrid
          />
        )}

        {/* Interactive Ground Plane for Draw Beam (L) and Tape Measure (T) */}
        {(measureMode || drawMode) && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.003, 0]}
            onPointerMove={(e) => {
              if (!drawMode) return;
              setDrawHoverPtMm(snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM));
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (measureMode) {
                addMeasurePoint([e.point.x * M_TO_MM, 0, e.point.z * M_TO_MM]);
              } else if (drawMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM);
                if (!drawStartPointMm) {
                  setDrawStartPoint(pt);
                } else {
                  addDrawnBeam(drawStartPointMm, pt);
                  setDrawHoverPtMm(null);
                }
              }
            }}
          >
            <planeGeometry args={[30, 30]} />
            <meshBasicMaterial transparent opacity={0} />
          </mesh>
        )}

        {/* Draw Beam Ghost Preview */}
        {drawMode && drawStartPointMm && drawHoverPtMm && (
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
                <div className="whitespace-nowrap border border-[#0F3D3E] bg-[#0F3D3E] px-2 py-0.5 font-mono text-[11px] font-bold text-white shadow-sm">
                  {drawPreviewLenMm} mm
                </div>
              </Html>
            )}
          </group>
        )}

        {/* Concrete Ground Slab Accent for Grounding */}
        {config.template !== 'blank-canvas' && (
          <mesh position={[0, -0.025, 0]} receiveShadow>
            <boxGeometry args={[widthM + 0.9, 0.05, 0.65]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.9} metalness={0.05} />
          </mesh>
        )}

        {/* Live 3D Section Cut Plane Indicator */}
        {sectionCutEnabled && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, sectionCutHeightMm * MM_TO_M, 0]}>
            <planeGeometry args={[7, 7]} />
            <meshBasicMaterial
              color="#0F3D3E"
              transparent
              opacity={0.08}
              side={THREE.DoubleSide}
            />
            <Edges color="#0F3D3E" />
          </mesh>
        )}

        {/* Render All 3D CAD Elements (ref exposed for native .GLB binary export) */}
        <group ref={sceneGroupRef}>
          {allElements.map((el) => {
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
                isSelected={selectedId === el.id}
                renderMode={renderMode}
                stressColor={structuralReport?.byElementId[el.id]?.heatmapColor}
                explodeOffsetMm={explodeOffsetMm}
                gizmoMode={gizmoMode}
                snapMm={snapMm}
                measureMode={measureMode}
                drawMode={drawMode}
                clippingPlanes={clippingPlanes}
                onSelect={setSelectedId}
                onMeasureClick={addMeasurePoint}
                onDraggingChange={setIsDraggingGizmo}
                onCommitTransform={transformElement}
              />
            );
          })}
        </group>

        {/* 3D Tape Measure Visual Pins & Laser Line */}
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
              <div className="whitespace-nowrap border border-[#0F3D3E] bg-[#0F3D3E] px-2.5 py-1 font-mono text-[11px] font-bold text-white shadow-md">
                {measureResult.distanceMm} mm
                <span className="ml-1.5 font-normal opacity-80">
                  (ΔX {measureResult.dxMm} · ΔY {measureResult.dyMm} · ΔZ {measureResult.dzMm})
                </span>
              </div>
            </Html>
          </group>
        )}

        {/* Live 3D Engineering Dimension Callouts */}
        {showDimensions && config.template !== 'blank-canvas' && (
          <group>
            <Html position={[0, heightM + 0.28, 0]} center distanceFactor={8}>
              <div className="whitespace-nowrap border border-[#0F3D3E]/30 bg-white/95 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F3D3E] shadow-xs">
                L = {config.widthMm} mm
              </div>
            </Html>
            <Html position={[widthM / 2 + 0.35, heightM / 2 + 0.05, 0]} center distanceFactor={8}>
              <div className="whitespace-nowrap border border-[#0F3D3E]/30 bg-white/95 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F3D3E] shadow-xs">
                H = {config.heightMm} mm
              </div>
            </Html>
          </group>
        )}

        <ContactShadows position={[0, 0.002, 0]} opacity={0.35} scale={12} blur={2.2} far={4} />

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enabled={!isDraggingGizmo}
          autoRotate={cinemaMode}
          autoRotateSpeed={1.6}
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={1.2}
          maxDistance={18}
        />

        <CameraRig preset={cameraPreset} revision={cameraRevision} controlsRef={controlsRef} />

        {/* CAD Orientation Gizmo */}
        <GizmoHelper alignment="bottom-right" margin={[72, 72]}>
          <GizmoViewport
            axisColors={['#DC2626', '#0F3D3E', '#2563EB']}
            labelColor="#FFFFFF"
          />
        </GizmoHelper>
      </Canvas>
    </div>
  );
};
