import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useStudioStore, type CameraPreset } from '@/core/store/useStudioStore';

function computeAdaptivePresetPose(
  preset: CameraPreset,
  widthMm: number,
  heightMm: number,
  depthMm: number,
): { pos: [number, number, number]; target: [number, number, number] } {
  const w = Math.max(2.5, widthMm * 0.001);
  const h = Math.max(1.8, heightMm * 0.001);
  const d = Math.max(1.0, depthMm * 0.001);
  const span = Math.max(w, h, d);
  const targetY = Math.min(3.2, h * 0.44);

  switch (preset) {
    case 'front':
      return { pos: [0, targetY + 0.3, span * 1.45 + d * 0.5], target: [0, targetY, 0] };
    case 'top':
      return { pos: [0, span * 1.85 + h, 0.01], target: [0, 0, 0] };
    case 'right':
      return { pos: [span * 1.45 + w * 0.5, targetY + 0.3, 0], target: [0, targetY, 0] };
    case 'iso':
    default:
      return {
        pos: [span * 0.98, h * 0.85 + 1.4, span * 1.22],
        target: [0, targetY, 0],
      };
  }
}

interface SceneCameraControllerProps {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  cameraPoseRef: React.MutableRefObject<{
    pos: [number, number, number];
    target: [number, number, number];
  }>;
}

export const SceneCameraController: React.FC<SceneCameraControllerProps> = ({
  controlsRef,
  cameraPoseRef,
}) => {
  const { camera } = useThree();
  const keysPressed = useRef<Record<string, boolean>>({});
  const goalPos = useRef<THREE.Vector3 | null>(null);
  const goalTarget = useRef<THREE.Vector3 | null>(null);

  const {
    config,
    cameraPreset,
    cameraRevision,
    pendingCameraTarget,
    walkMode,
    clearPendingCamera,
  } = useStudioStore();

  // Automatically frame 100% of the active template on boot & template switch (never clips roofs!)
  useEffect(() => {
    const cfg = computeAdaptivePresetPose(
      'iso',
      config.widthMm,
      config.heightMm,
      config.depthMm,
    );
    goalPos.current = new THREE.Vector3(...cfg.pos);
    goalTarget.current = new THREE.Vector3(...cfg.target);
  }, [config.template]);

  // Trigger smooth flight on Camera Preset click
  useEffect(() => {
    if (cameraRevision === 0) return;
    const cfg = computeAdaptivePresetPose(
      cameraPreset,
      config.widthMm,
      config.heightMm,
      config.depthMm,
    );
    goalPos.current = new THREE.Vector3(...cfg.pos);
    goalTarget.current = new THREE.Vector3(...cfg.target);
  }, [cameraPreset, cameraRevision, config.widthMm, config.heightMm, config.depthMm]);

  // Trigger smooth flight on Saved Scene click
  useEffect(() => {
    if (!pendingCameraTarget) return;
    goalPos.current = new THREE.Vector3(...pendingCameraTarget.pos);
    goalTarget.current = new THREE.Vector3(...pendingCameraTarget.target);
    clearPendingCamera();
  }, [pendingCameraTarget, clearPendingCamera]);

  // Drop camera to human eye level (1.65 m) when entering Walkthrough Mode
  useEffect(() => {
    if (!walkMode) return;
    goalPos.current = new THREE.Vector3(0, 1.65, 5.2);
    goalTarget.current = new THREE.Vector3(0, 1.65, 0);
  }, [walkMode]);

  // Track WASD keys for 1st-person Walkthrough Mode
  useEffect(() => {
    if (!walkMode) {
      keysPressed.current = {};
      return;
    }
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      keysPressed.current[e.key.toLowerCase()] = true;
    };
    const up = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [walkMode]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    // 1. Smooth flight to target scene/preset
    if (goalPos.current && goalTarget.current) {
      camera.position.lerp(goalPos.current, 1 - Math.exp(-7 * dt));
      if (controlsRef.current) {
        controlsRef.current.target.lerp(goalTarget.current, 1 - Math.exp(-7 * dt));
        controlsRef.current.update();
      }
      if (camera.position.distanceTo(goalPos.current) < 0.03) {
        goalPos.current = null;
        goalTarget.current = null;
      }
    }

    // 2. First-person Walkthrough movement (W/A/S/D + Shift sprint + Q/E vertical)
    if (walkMode && controlsRef.current) {
      const k = keysPressed.current;
      const speed = (k['shift'] ? 5.5 : 2.6) * dt;
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();

      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const move = new THREE.Vector3();

      if (k['w'] || k['arrowup']) move.addScaledVector(forward, speed);
      if (k['s'] || k['arrowdown']) move.addScaledVector(forward, -speed);
      if (k['d'] || k['arrowright']) move.addScaledVector(right, speed);
      if (k['a'] || k['arrowleft']) move.addScaledVector(right, -speed);
      if (k['e']) move.y += speed * 0.7;
      if (k['q']) move.y -= speed * 0.7;

      if (move.lengthSq() > 0) {
        goalPos.current = null;
        goalTarget.current = null;
        camera.position.add(move);
        camera.position.y = Math.max(0.5, camera.position.y);
        controlsRef.current.target.add(move);
        controlsRef.current.update();
      }
    }

    // 3. Keep live camera pose ref updated for "Save Scene"
    const t = controlsRef.current?.target;
    cameraPoseRef.current = {
      pos: [
        Number(camera.position.x.toFixed(2)),
        Number(camera.position.y.toFixed(2)),
        Number(camera.position.z.toFixed(2)),
      ],
      target: t
        ? [Number(t.x.toFixed(2)), Number(t.y.toFixed(2)), Number(t.z.toFixed(2))]
        : [0, 1, 0],
    };
  });

  return null;
};
