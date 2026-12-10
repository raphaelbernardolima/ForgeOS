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
  TransformControls,
} from '@react-three/drei';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CAD_MATERIALS, computeMeasure3D, type CadElement3D } from '@/engine';
import { useStudioStore, type CameraPreset, type StudioTool } from '@/core/store/useStudioStore';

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

interface CadMeshProps {
  element: CadElement3D;
  isSelected: boolean;
  wireframe: boolean;
  gizmoMode: 'translate' | 'scale' | 'rotate' | null;
  snapMm: number;
  measureMode: boolean;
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
  wireframe,
  gizmoMode,
  snapMm,
  measureMode,
  onSelect,
  onMeasureClick,
  onDraggingChange,
  onCommitTransform,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const [hovered, setHovered] = useState(false);
  const mat = CAD_MATERIALS[element.material];

  const pos: [number, number, number] = [
    element.positionMm[0] * MM_TO_M,
    element.positionMm[1] * MM_TO_M,
    element.positionMm[2] * MM_TO_M,
  ];
  const size: [number, number, number] = [
    element.sizeMm[0] * MM_TO_M,
    element.sizeMm[1] * MM_TO_M,
    element.sizeMm[2] * MM_TO_M,
  ];

  const edgeColor = isSelected ? '#0F3D3E' : hovered ? '#1E5F61' : '#1E293B';
  const showGizmo = isSelected && !element.isParametric && !element.locked && gizmoMode !== null;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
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
        document.body.style.cursor = measureMode ? 'crosshair' : 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={isSelected ? '#145254' : mat.colorHex}
        metalness={mat.metalness}
        roughness={mat.roughness}
        wireframe={wireframe}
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
}

export const Viewport3D: React.FC<Viewport3DProps> = ({ canvasContainerRef }) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    activeTool,
    selectedId,
    snapMm,
    setSelectedId,
    cameraPreset,
    cameraRevision,
    showDimensions,
    showGrid,
    wireframeMode,
    measurePoints,
    addMeasurePoint,
    clearMeasure,
    transformElement,
  } = useStudioStore();

  const allElements = useMemo(
    () =>
      [...parametricElements, ...customElements].filter(
        (el) => el.visible && !hiddenLayers[el.layer],
      ),
    [parametricElements, customElements, hiddenLayers],
  );

  const widthM = config.widthMm * MM_TO_M;
  const heightM = config.heightMm * MM_TO_M;
  const gizmoMode = toolToGizmoMode(activeTool);
  const measureMode = activeTool === 'measure';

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

  return (
    <div
      ref={canvasContainerRef}
      className="relative h-full w-full select-none overflow-hidden bg-[#E8EEF3]"
    >
      {/* Top-left Model Badge (matching Figma ForgeFlow) */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
        <span className="border border-slate-300/90 bg-white/95 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-slate-800 shadow-xs backdrop-blur-sm">
          MODEL: {config.modelCode}
        </span>
        <span className="border border-slate-300/90 bg-white/90 px-2 py-1 font-mono text-[11px] text-slate-600 backdrop-blur-sm">
          {config.widthMm} × {config.heightMm} mm
        </span>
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

      {/* Bottom-left navigation + shortcut hint */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden items-center gap-3 border border-slate-300/80 bg-white/90 px-3 py-1.5 font-mono text-[11px] text-slate-600 backdrop-blur-sm sm:flex">
        <span>V: Selecionar</span>
        <span className="text-slate-300">|</span>
        <span>M: Mover</span>
        <span className="text-slate-300">|</span>
        <span>P: Push/Pull</span>
        <span className="text-slate-300">|</span>
        <span>Q: Girar</span>
        <span className="text-slate-300">|</span>
        <span>T: Trena</span>
      </div>

      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [3.6, 2.4, 4.2], fov: 38, near: 0.05, far: 100 }}
        onPointerMissed={() => {
          if (!measureMode) setSelectedId(null);
        }}
      >
        <color attach="background" args={['#E8EEF3']} />
        <fog attach="fog" args={['#E8EEF3', 14, 34]} />

        {/* Architectural Studio Lighting */}
        <ambientLight intensity={0.75} />
        <directionalLight
          position={[6, 10, 6]}
          intensity={1.35}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-5}
          shadow-camera-right={5}
          shadow-camera-top={5}
          shadow-camera-bottom={-5}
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

        {/* Invisible Ground Plane for 3D Tape Measure clicks */}
        {measureMode && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.002, 0]}
            onClick={(e) => {
              e.stopPropagation();
              addMeasurePoint([e.point.x * M_TO_MM, 0, e.point.z * M_TO_MM]);
            }}
          >
            <planeGeometry args={[30, 30]} />
            <meshBasicMaterial transparent opacity={0} />
          </mesh>
        )}

        {/* Concrete Ground Slab Accent for Grounding */}
        {config.template !== 'blank-canvas' && (
          <mesh position={[0, -0.025, 0]} receiveShadow>
            <boxGeometry args={[widthM + 0.9, 0.05, 0.65]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.9} metalness={0.05} />
          </mesh>
        )}

        {/* Render All 3D CAD Elements */}
        <group>
          {allElements.map((el) => (
            <CadMesh
              key={el.id}
              element={el}
              isSelected={selectedId === el.id}
              wireframe={wireframeMode}
              gizmoMode={gizmoMode}
              snapMm={snapMm}
              measureMode={measureMode}
              onSelect={setSelectedId}
              onMeasureClick={addMeasurePoint}
              onDraggingChange={setIsDraggingGizmo}
              onCommitTransform={transformElement}
            />
          ))}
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
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={1.2}
          maxDistance={18}
        />

        <CameraRig preset={cameraPreset} revision={cameraRevision} controlsRef={controlsRef} />

        {/* CAD Orientation Gizmo (SketchUp / Fusion style) */}
        <GizmoHelper alignment="bottom-right" margin={[72, 72]}>
          <GizmoViewport axisColors={['#DC2626', '#0F3D3E', '#2563EB']} labelColor="#FFFFFF" />
        </GizmoHelper>
      </Canvas>
    </div>
  );
};
