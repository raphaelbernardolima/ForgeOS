import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Edges,
  GizmoHelper,
  GizmoViewport,
  Grid,
  Html,
  OrbitControls,
} from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CAD_MATERIALS, type CadElement3D } from '@/engine';
import { useStudioStore, type CameraPreset } from '@/core/store/useStudioStore';

const MM_TO_M = 0.001;

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [3.6, 2.4, 4.2], target: [0, 1.05, 0] },
  front: { pos: [0, 1.15, 5.0], target: [0, 1.05, 0] },
  top: { pos: [0, 5.8, 0.01], target: [0, 0, 0] },
  right: { pos: [5.0, 1.15, 0], target: [0, 1.05, 0] },
};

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
  onSelect: (id: string) => void;
}

const CadMesh: React.FC<CadMeshProps> = ({ element, isSelected, wireframe, onSelect }) => {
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

  return (
    <mesh
      position={pos}
      rotation={element.rotationRad}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation();
        onSelect(element.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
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
      <Edges
        scale={isSelected ? 1.005 : 1.001}
        threshold={15}
        color={edgeColor}
      />
    </mesh>
  );
};

export const Viewport3D: React.FC = () => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    selectedId,
    setSelectedId,
    cameraPreset,
    cameraRevision,
    showDimensions,
    showGrid,
    wireframeMode,
  } = useStudioStore();

  const allElements = [...parametricElements, ...customElements].filter(
    (el) => el.visible && !hiddenLayers[el.layer],
  );

  const widthM = config.widthMm * MM_TO_M;
  const heightM = config.heightMm * MM_TO_M;

  return (
    <div className="relative h-full w-full bg-[#E8EEF3] select-none overflow-hidden">
      {/* Top-left Model Badge (matching Figma ForgeFlow) */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2">
        <span className="border border-slate-300/90 bg-white/95 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-slate-800 shadow-xs backdrop-blur-sm">
          MODEL: {config.modelCode}
        </span>
        <span className="border border-slate-300/90 bg-white/90 px-2 py-1 font-mono text-[11px] text-slate-600 backdrop-blur-sm">
          {config.widthMm} × {config.heightMm} mm
        </span>
      </div>

      {/* Bottom-left navigation hint */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden sm:flex items-center gap-3 border border-slate-300/80 bg-white/90 px-3 py-1.5 font-mono text-[11px] text-slate-600 backdrop-blur-sm">
        <span>Orbit: Botão Esq.</span>
        <span className="text-slate-300">|</span>
        <span>Pan: Botão Dir.</span>
        <span className="text-slate-300">|</span>
        <span>Zoom: Scroll</span>
      </div>

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [3.6, 2.4, 4.2], fov: 38, near: 0.05, far: 100 }}
        onPointerMissed={() => setSelectedId(null)}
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
              onSelect={setSelectedId}
            />
          ))}
        </group>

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

        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.35}
          scale={12}
          blur={2.2}
          far={4}
        />

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          maxPolarAngle={Math.PI / 2 - 0.02}
          minDistance={1.2}
          maxDistance={18}
        />

        <CameraRig preset={cameraPreset} revision={cameraRevision} controlsRef={controlsRef} />

        {/* CAD Orientation Gizmo (SketchUp / Fusion style) */}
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
