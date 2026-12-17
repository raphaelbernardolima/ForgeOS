import React from 'react';
import { ContactShadows, Environment, Grid, Lightformer, Sky } from '@react-three/drei';
import type { LightingMood, RenderMode } from '@/core/store/useStudioStore';

export const ArchitecturalScaleFigure: React.FC<{ position: [number, number, number] }> = ({
  position,
}) => (
  <group position={position}>
    <mesh position={[0, 1.63, 0]} castShadow>
      <sphereGeometry args={[0.11, 16, 16]} />
      <meshStandardMaterial color="#0F3D3E" roughness={0.6} />
    </mesh>
    <mesh position={[0, 1.15, 0]} castShadow>
      <capsuleGeometry args={[0.16, 0.42, 8, 16]} />
      <meshStandardMaterial color="#0F3D3E" roughness={0.65} />
    </mesh>
    <mesh position={[-0.08, 0.44, 0]} castShadow>
      <capsuleGeometry args={[0.065, 0.72, 6, 12]} />
      <meshStandardMaterial color="#1E293B" roughness={0.7} />
    </mesh>
    <mesh position={[0.08, 0.44, 0]} castShadow>
      <capsuleGeometry args={[0.065, 0.72, 6, 12]} />
      <meshStandardMaterial color="#1E293B" roughness={0.7} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
      <ringGeometry args={[0.24, 0.28, 24]} />
      <meshBasicMaterial color="#0F3D3E" transparent opacity={0.45} />
    </mesh>
  </group>
);

interface SceneEnvironmentProps {
  lightingMood: LightingMood;
  renderMode: RenderMode;
  sunStudyEnabled: boolean;
  sunPosition: [number, number, number];
  showGrid: boolean;
}

export const SceneEnvironment: React.FC<SceneEnvironmentProps> = ({
  lightingMood,
  renderMode,
  sunStudyEnabled,
  sunPosition,
  showGrid,
}) => {
  const isNight = lightingMood === 'night';
  const isSunset = lightingMood === 'sunset';
  const isClay = renderMode === 'clay';

  const effectiveSunPos: [number, number, number] = isSunset
    ? [-14, 3.8, 8]
    : sunStudyEnabled
      ? sunPosition
      : [12, 14, 9];

  const fogColor = isNight ? '#0A1020' : isSunset ? '#F9DCC4' : isClay ? '#F1F5F9' : '#DCE7F3';

  return (
    <>
      {/* Studio-Grade Procedural Architectural IBL (Sky dome + Solar key + Warm ground bounce) */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="ring"
          intensity={isNight ? 0.35 : isSunset ? 1.6 : 1.8}
          color={isSunset ? '#FED7AA' : '#E0F2FE'}
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[24, 24, 1]}
        />
        <Lightformer
          form="circle"
          intensity={isNight ? 0.5 : isSunset ? 4.2 : 3.8}
          color={isSunset ? '#FB923C' : '#FFF7ED'}
          position={effectiveSunPos}
          scale={5}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.25 : 0.9}
          color="#BAE6FD"
          position={[-12, 5, -10]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[16, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.15 : 0.45}
          color="#D6CFC4"
          position={[0, -5, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[32, 32, 1]}
        />
      </Environment>

      {/* Physical Atmospheric Sky active by default in PBR Day & Sunset (zero washed-out gray void) */}
      {!isNight && !isClay ? (
        <Sky
          distance={450000}
          sunPosition={effectiveSunPos}
          turbidity={isSunset ? 9.5 : 3.2}
          rayleigh={isSunset ? 2.4 : 0.95}
          mieCoefficient={0.004}
          mieDirectionalG={0.82}
        />
      ) : (
        <color attach="background" args={[isNight ? '#0A1020' : '#F1F5F9']} />
      )}

      <fog attach="fog" args={[fogColor, 26, 78]} />

      {/* Low Ambient + Calibrated Hemisphere so Directional Sun casts crisp architectural shadows */}
      <ambientLight
        intensity={isNight ? 0.08 : isSunset ? 0.16 : 0.14}
        color={isNight ? '#93C5FD' : isSunset ? '#FDBA74' : '#FFFFFF'}
      />
      <directionalLight
        position={effectiveSunPos}
        intensity={isNight ? 0.28 : isSunset ? 2.2 : 2.65}
        color={isSunset ? '#FB923C' : isNight ? '#BFDBFE' : '#FFF5E4'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={3.5}
        shadow-bias={-0.00018}
        shadow-normalBias={0.028}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-far={55}
      />
      {/* Subtle cool sky fill from opposite side to reveal shadow-side geometry */}
      <directionalLight
        position={[-10, 6, -8]}
        intensity={isNight ? 0.15 : 0.38}
        color="#BFDBFE"
      />
      <hemisphereLight
        args={[
          isNight ? '#1E293B' : isSunset ? '#FDE68A' : '#C7E2FF',
          isNight ? '#0F172A' : '#B5A898',
          isNight ? 0.28 : 0.44,
        ]}
      />

      {/* Expansive Architectural Ground Plane receiving crisp shadows & blending smoothly into horizon fog */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial
          color={isNight ? '#0D1526' : isSunset ? '#D5CCC0' : isClay ? '#E2E8F0' : '#D5DDD3'}
          roughness={0.94}
          metalness={0}
        />
      </mesh>

      {showGrid && (
        <Grid
          position={[0, 0.002, 0]}
          args={[24, 24]}
          cellSize={0.5}
          cellThickness={0.55}
          cellColor={isNight ? '#1E293B' : '#94A3B8'}
          sectionSize={2.0}
          sectionThickness={0.95}
          sectionColor={isNight ? '#334155' : '#64748B'}
          fadeDistance={24}
          fadeStrength={1.6}
        />
      )}

      {/* Deep Architectural Contact Shadows grounding every wall, column, and slab */}
      <ContactShadows
        position={[0, 0.003, 0]}
        opacity={isNight ? 0.62 : 0.52}
        scale={22}
        blur={1.55}
        far={7}
        resolution={512}
        color="#0F172A"
      />
    </>
  );
};
