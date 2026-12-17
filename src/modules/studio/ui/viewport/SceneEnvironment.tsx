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
}) => (
  <>
    {/* Procedural Photorealistic ArchViz IBL (Zero external CDN dependency) */}
    <Environment resolution={256} frames={1}>
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#FFFFFF"
        position={[0, 10, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[20, 20, 1]}
      />
      <Lightformer
        form="circle"
        intensity={3.0}
        color="#FFF7ED"
        position={[10, 7, 8]}
        scale={6}
      />
      <Lightformer
        form="rect"
        intensity={1.1}
        color="#DBEAFE"
        position={[-10, 4, -8]}
        rotation={[0, Math.PI / 4, 0]}
        scale={[14, 8, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.5}
        color="#E2E8F0"
        position={[0, -5, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[30, 30, 1]}
      />
    </Environment>

    {sunStudyEnabled && lightingMood !== 'night' ? (
      <Sky distance={450000} sunPosition={sunPosition} inclination={0.49} azimuth={0.25} />
    ) : (
      <color
        attach="background"
        args={[
          lightingMood === 'night'
            ? '#0B1120'
            : lightingMood === 'sunset'
              ? '#FDE8D4'
              : renderMode === 'clay'
                ? '#F4F7FA'
                : '#E9EEF4',
        ]}
      />
    )}

    <fog
      attach="fog"
      args={[
        lightingMood === 'night'
          ? '#0B1120'
          : lightingMood === 'sunset'
            ? '#FDE8D4'
            : '#E8EEF5',
        22,
        62,
      ]}
    />

    <ambientLight
      intensity={
        lightingMood === 'night'
          ? 0.16
          : lightingMood === 'sunset'
            ? 0.45
            : sunStudyEnabled
              ? 0.55
              : 0.78
      }
      color={
        lightingMood === 'night' ? '#93C5FD' : lightingMood === 'sunset' ? '#FDBA74' : '#FFFFFF'
      }
    />
    <directionalLight
      position={
        lightingMood === 'sunset'
          ? [-12, 3.5, 6]
          : sunStudyEnabled
            ? sunPosition
            : [6, 10, 6]
      }
      intensity={
        lightingMood === 'night'
          ? 0.25
          : lightingMood === 'sunset'
            ? 1.5
            : sunStudyEnabled
              ? 2.0
              : 1.35
      }
      color={
        lightingMood === 'sunset' ? '#FB923C' : lightingMood === 'night' ? '#BFDBFE' : '#FFF4E0'
      }
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-radius={4}
      shadow-bias={-0.0002}
      shadow-normalBias={0.03}
      shadow-camera-left={-16}
      shadow-camera-right={16}
      shadow-camera-top={16}
      shadow-camera-bottom={-16}
      shadow-camera-far={45}
    />
    <directionalLight position={[-6, 5, -5]} intensity={0.55} color="#DBEAFE" />
    <hemisphereLight
      args={[
        lightingMood === 'night' ? '#1E293B' : '#DBEAFE',
        lightingMood === 'night' ? '#0F172A' : '#E7E0D6',
        lightingMood === 'night' ? 0.35 : 0.65,
      ]}
    />

    {/* Ground Horizon Plane fusing seamlessly into atmospheric fog */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.055, 0]} receiveShadow>
      <planeGeometry args={[140, 140]} />
      <meshStandardMaterial
        color={lightingMood === 'night' ? '#0F172A' : '#E6ECEF'}
        roughness={0.96}
        metalness={0}
      />
    </mesh>

    {showGrid && (
      <Grid
        position={[0, 0.001, 0]}
        args={[20, 20]}
        cellSize={0.25}
        cellThickness={0.5}
        cellColor="#CBD5E1"
        sectionSize={1}
        sectionThickness={1}
        sectionColor="#94A3B8"
        fadeDistance={18}
        fadeStrength={1.2}
        infiniteGrid
      />
    )}

    <ContactShadows position={[0, 0.002, 0]} opacity={0.44} scale={18} blur={1.7} far={6} />
  </>
);
