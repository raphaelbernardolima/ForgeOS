import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { Edges, Html, TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  CAD_MATERIALS,
  SURFACE_FINISHES,
  buildElementBufferGeometry,
  formatLength,
  getProceduralPbrTextures,
  type CadElement3D,
  type DisplayUnit,
} from '@/engine';
import type { LightingMood, RenderMode } from '@/core/store/useStudioStore';

const MM_TO_M = 0.001;
const M_TO_MM = 1000;

interface HoveredFaceInfo {
  axis: 0 | 1 | 2;
  sign: 1 | -1;
}

function normalToBoxFace(normal: THREE.Vector3): HoveredFaceInfo {
  const ax = Math.abs(normal.x);
  const ay = Math.abs(normal.y);
  const az = Math.abs(normal.z);
  if (ax >= ay && ax >= az) return { axis: 0, sign: normal.x >= 0 ? 1 : -1 };
  if (ay >= ax && ay >= az) return { axis: 1, sign: normal.y >= 0 ? 1 : -1 };
  return { axis: 2, sign: normal.z >= 0 ? 1 : -1 };
}

function useProfileGeometry(element: CadElement3D): THREE.BufferGeometry {
  return useMemo(
    () => buildElementBufferGeometry(element),
    [
      element.shapeType,
      element.profileType,
      element.sizeMm,
      element.wallThicknessMm,
      element.bevelMm,
      element.lathePreset,
      element.arcControlPointMm,
      element.arcEndPointMm,
      element.sweepPathMm,
      element.tubeRadiusMm,
      element.terrainHeightsMm,
      element.csgRecipe,
      element.customTextureUrl,
    ],
  );
}

export interface CadMeshProps {
  element: CadElement3D;
  isSelected: boolean;
  isPrimarySelected: boolean;
  renderMode: RenderMode;
  lightingMood: LightingMood;
  stressColor?: string;
  explodeOffsetMm: [number, number, number];
  gizmoMode: 'translate' | 'scale' | 'rotate' | null;
  snapMm: number;
  displayUnit: DisplayUnit;
  measureMode: boolean;
  drawMode: boolean;
  paintMode: boolean;
  eyedropperMode: boolean;
  pushPullFaceMode: boolean;
  placeMode?: boolean;
  pointMoveMode?: boolean;
  lastPushPullDeltaMm: number | null;
  readOnly?: boolean;
  clippingPlanes: THREE.Plane[];
  onSelect: (id: string, multi: boolean) => void;
  onContextMenu: (id: string, name: string, clientX: number, clientY: number) => void;
  onPaint: (id: string) => void;
  onSampleColor: (id: string) => void;
  onMeasureClick: (ptMm: [number, number, number]) => void;
  onSurfaceHover?: (hitPtMm: [number, number, number], worldNormal: [number, number, number]) => void;
  onSurfaceClick?: (hitPtMm: [number, number, number], worldNormal: [number, number, number]) => void;
  onPointMovePick?: (elementId: string, hitPtMm: [number, number, number]) => void;
  onPlaceHover?: (hitPtMm: [number, number, number], worldNormal: [number, number, number]) => void;
  onPlaceClick?: (
    hitPtMm: [number, number, number],
    worldNormal: [number, number, number],
    breakElementId?: string,
  ) => void;
  onDraggingChange: (dragging: boolean) => void;
  onPushPullFace: (id: string, faceAxis: 0 | 1 | 2, faceSign: 1 | -1, deltaMm: number) => void;
  onCommitTransform: (
    id: string,
    patch: {
      positionMm?: [number, number, number];
      sizeMm?: [number, number, number];
      rotationRad?: [number, number, number];
    },
  ) => void;
  onAltClone: (
    id: string,
    patch: {
      positionMm: [number, number, number];
      sizeMm: [number, number, number];
      rotationRad: [number, number, number];
    },
  ) => void;
}

export const CadMesh: React.FC<CadMeshProps> = React.memo(({
  element,
  isSelected,
  isPrimarySelected,
  renderMode,
  lightingMood,
  stressColor,
  explodeOffsetMm,
  gizmoMode,
  snapMm,
  displayUnit,
  measureMode,
  drawMode,
  paintMode,
  eyedropperMode,
  pushPullFaceMode,
  placeMode = false,
  pointMoveMode = false,
  lastPushPullDeltaMm,
  readOnly = false,
  clippingPlanes,
  onSelect,
  onContextMenu,
  onPaint,
  onSampleColor,
  onMeasureClick,
  onSurfaceHover,
  onSurfaceClick,
  onPointMovePick,
  onPlaceHover,
  onPlaceClick,
  onDraggingChange,
  onPushPullFace,
  onCommitTransform,
  onAltClone,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const altHeldRef = useRef(false);
  const faceDragCleanupRef = useRef<(() => void) | null>(null);
  const [hovered, setHovered] = useState(false);
  const [hoveredFace, setHoveredFace] = useState<HoveredFaceInfo | null>(null);
  const [faceDrag, setFaceDrag] = useState<{
    axis: 0 | 1 | 2;
    sign: 1 | -1;
    deltaMm: number;
  } | null>(null);
  const [liveHudText, setLiveHudText] = useState<string | null>(null);
  const mat = CAD_MATERIALS[element.material];
  const extrudedGeometry = useProfileGeometry(element);
  const pbrTextures = useMemo(
    () => (renderMode === 'pbr' ? getProceduralPbrTextures(element.material) : null),
    [renderMode, element.material],
  );
  const [userTexture, setUserTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!element.customTextureUrl) {
      setUserTexture(null);
      return;
    }
    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.load(element.customTextureUrl, (tex) => {
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      const rep = Math.max(1, element.textureRepeat ?? 1);
      tex.repeat.set(rep, rep);
      tex.needsUpdate = true;
      loadedTex = tex;
      setUserTexture(tex);
    });
    return () => {
      cancelled = true;
      loadedTex?.dispose();
    };
  }, [element.customTextureUrl, element.textureRepeat]);

  const text3dTexture = useMemo(() => {
    if (element.shapeType !== 'text3d') return null;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = element.customColorHex ?? '#0F3D3E';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 116px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      (element.textContent || element.name).slice(0, 22),
      canvas.width / 2,
      canvas.height / 2,
    );
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [element.shapeType, element.textContent, element.name, element.customColorHex]);

  useEffect(() => {
    return () => {
      text3dTexture?.dispose();
    };
  }, [text3dTexture]);

  useEffect(() => {
    return () => {
      faceDragCleanupRef.current?.();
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

  const customFinish = element.surfaceFinish ? SURFACE_FINISHES[element.surfaceFinish] : null;
  const hasCustomColor = Boolean(element.customColorHex);

  const baseColor = isStress
    ? (stressColor ?? '#10B981')
    : isClay
      ? '#F8FAFC'
      : isXray
        ? '#0F3D3E'
        : hasCustomColor
          ? element.customColorHex!
          : mat.colorHex;

  const edgeColor = isSelected
    ? '#0F3D3E'
    : hovered
      ? '#1E5F61'
      : isClay
        ? '#0F172A'
        : '#1E293B';

  const isPushPullSupported =
    !element.shapeType ||
    element.shapeType === 'box' ||
    element.shapeType === 'polygon' ||
    element.shapeType === 'cylinder' ||
    element.shapeType === 'wedge' ||
    element.shapeType === 'arch';

  const canFacePushPull = !readOnly && pushPullFaceMode && !element.locked && isPushPullSupported;

  const showGizmo =
    !readOnly &&
    !pointMoveMode &&
    isPrimarySelected &&
    !element.locked &&
    gizmoMode !== null &&
    !canFacePushPull;

  useEffect(() => {
    if (!canFacePushPull) {
      setHoveredFace(null);
    }
  }, [canFacePushPull]);

  useEffect(() => {
    if (!showGizmo) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') altHeldRef.current = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') altHeldRef.current = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [showGizmo]);

  const handleGizmoChange = () => {
    const mesh = meshRef.current;
    if (!mesh || !gizmoMode) return;
    if (gizmoMode === 'translate') {
      const dx = Math.round(mesh.position.x * M_TO_MM - element.positionMm[0]);
      const dy = Math.round(mesh.position.y * M_TO_MM - element.positionMm[1]);
      const dz = Math.round(mesh.position.z * M_TO_MM - element.positionMm[2]);
      const tag = altHeldRef.current ? ' · Clonar (Alt)' : '';
      setLiveHudText(
        `Δ ${formatLength(dx, displayUnit)} · ${formatLength(dy, displayUnit)} · ${formatLength(dz, displayUnit)}${tag}`,
      );
    } else if (gizmoMode === 'scale') {
      const nw = Math.max(20, element.sizeMm[0] * Math.abs(mesh.scale.x));
      const nh = Math.max(20, element.sizeMm[1] * Math.abs(mesh.scale.y));
      const nd = Math.max(20, element.sizeMm[2] * Math.abs(mesh.scale.z));
      setLiveHudText(
        `${formatLength(nw, displayUnit)} × ${formatLength(nh, displayUnit)} × ${formatLength(nd, displayUnit)}`,
      );
    } else if (gizmoMode === 'rotate') {
      const ry = Math.round((mesh.rotation.y * 180) / Math.PI);
      setLiveHudText(`RY ${ry}°`);
    }
  };

  const toWorldFaceNormal = (localNormal: THREE.Vector3): [number, number, number] => {
    const euler = new THREE.Euler(
      element.rotationRad[0],
      element.rotationRad[1],
      element.rotationRad[2],
    );
    const wn = localNormal.clone().applyEuler(euler).normalize();
    return [wn.x, wn.y, wn.z];
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (readOnly) return;
    const hitPtMm: [number, number, number] = [
      e.point.x * M_TO_MM,
      e.point.y * M_TO_MM,
      e.point.z * M_TO_MM,
    ];
    if (pointMoveMode) {
      onPointMovePick?.(element.id, hitPtMm);
      return;
    }
    if (drawMode) {
      const wn: [number, number, number] = e.face?.normal
        ? toWorldFaceNormal(e.face.normal)
        : [0, 1, 0];
      onSurfaceClick?.(hitPtMm, wn);
      return;
    }
    if (placeMode) {
      if (e.altKey) {
        onPlaceClick?.([0, 0, 0], [0, 1, 0], element.id);
        return;
      }
      if (e.face?.normal) {
        onPlaceClick?.(hitPtMm, toWorldFaceNormal(e.face.normal));
      }
      return;
    }
    if (eyedropperMode) {
      onSampleColor(element.id);
      return;
    }
    if (paintMode) {
      onPaint(element.id);
      return;
    }
    if (measureMode) {
      onMeasureClick(hitPtMm);
      return;
    }
    onSelect(element.id, e.shiftKey);
  };

  // SketchUp Pro Signature: Double-Click any face in Push/Pull mode repeats last delta!
  const handleDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!canFacePushPull || !e.face?.normal || !lastPushPullDeltaMm) return;
    e.stopPropagation();
    const face = normalToBoxFace(e.face.normal);
    onPushPullFace(element.id, face.axis, face.sign, lastPushPullDeltaMm);
  };

  const handleMouseUp = () => {
    onDraggingChange(false);
    setLiveHudText(null);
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
    if (altHeldRef.current && gizmoMode === 'translate') {
      mesh.position.set(pos[0], pos[1], pos[2]);
      onAltClone(element.id, {
        positionMm: nextPosMm,
        sizeMm: nextSizeMm,
        rotationRad: nextRot,
      });
    } else {
      onCommitTransform(element.id, {
        positionMm: nextPosMm,
        sizeMm: nextSizeMm,
        rotationRad: nextRot,
      });
    }
  };

  const handleFacePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!canFacePushPull || e.button !== 0 || !e.face?.normal) return;
    e.stopPropagation();
    onSelect(element.id, false);
    const face = normalToBoxFace(e.face.normal);

    const localNormal = new THREE.Vector3(
      face.axis === 0 ? face.sign : 0,
      face.axis === 1 ? face.sign : 0,
      face.axis === 2 ? face.sign : 0,
    );
    const euler = new THREE.Euler(
      element.rotationRad[0],
      element.rotationRad[1],
      element.rotationRad[2],
    );
    const worldNormal = localNormal.clone().applyEuler(euler).normalize();

    const p0 = e.point.clone().project(e.camera);
    const p1 = e.point.clone().add(worldNormal).project(e.camera);
    const targetEl = e.nativeEvent.target as HTMLElement | null;
    const rect = targetEl?.getBoundingClientRect();
    const w = rect?.width || window.innerWidth || 1280;
    const h = rect?.height || window.innerHeight || 720;
    const dxPx = ((p1.x - p0.x) * w) / 2;
    const dyPx = -((p1.y - p0.y) * h) / 2;
    const pxPerMeter = Math.max(24, Math.hypot(dxPx, dyPx));
    const dirLen = Math.hypot(dxPx, dyPx) || 1;
    const ux = dxPx / dirLen;
    const uy = dyPx / dirLen;

    const startClientX = e.nativeEvent.clientX;
    const startClientY = e.nativeEvent.clientY;
    let latestDeltaMm = 0;
    const stepMm = Math.max(10, snapMm);
    const baseAxisSize = element.sizeMm[face.axis];

    onDraggingChange(true);
    setFaceDrag({ axis: face.axis, sign: face.sign, deltaMm: 0 });
    setLiveHudText(`Push/Pull: 0 → ${formatLength(baseAxisSize, displayUnit)}`);

    const onMove = (ev: PointerEvent) => {
      const projPx = (ev.clientX - startClientX) * ux + (ev.clientY - startClientY) * uy;
      const rawDeltaMm = (projPx / pxPerMeter) * M_TO_MM;
      const snapped = Math.round(rawDeltaMm / stepMm) * stepMm;
      const clamped = Math.max(20 - baseAxisSize, snapped);
      latestDeltaMm = clamped;
      setFaceDrag({ axis: face.axis, sign: face.sign, deltaMm: clamped });
      const signPrefix = clamped > 0 ? '+' : '';
      setLiveHudText(
        `Push/Pull: ${signPrefix}${formatLength(clamped, displayUnit)} → ${formatLength(
          baseAxisSize + clamped,
          displayUnit,
        )}`,
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      faceDragCleanupRef.current = null;
    };

    const onUp = () => {
      cleanup();
      setFaceDrag(null);
      setLiveHudText(null);
      onDraggingChange(false);
      if (Math.abs(latestDeltaMm) >= 1) {
        onPushPullFace(element.id, face.axis, face.sign, latestDeltaMm);
      }
    };

    faceDragCleanupRef.current?.();
    faceDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const activeFaceHighlight = canFacePushPull ? (faceDrag ?? hoveredFace) : null;
  const activeFaceOverlay = useMemo(() => {
    if (!activeFaceHighlight) return null;
    const { axis, sign } = activeFaceHighlight;
    const dragOffsetM = faceDrag ? faceDrag.deltaMm * MM_TO_M : 0;
    const eps = 0.004;
    if (axis === 0) {
      return {
        position: [sign * (size[0] / 2 + eps + dragOffsetM), 0, 0] as [number, number, number],
        rotation: [0, sign > 0 ? Math.PI / 2 : -Math.PI / 2, 0] as [number, number, number],
        args: [size[2], size[1]] as [number, number],
      };
    }
    if (axis === 1) {
      return {
        position: [0, sign * (size[1] / 2 + eps + dragOffsetM), 0] as [number, number, number],
        rotation: [sign > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0] as [number, number, number],
        args: [size[0], size[2]] as [number, number],
      };
    }
    return {
      position: [0, 0, sign * (size[2] / 2 + eps + dragOffsetM)] as [number, number, number],
      rotation: [0, sign > 0 ? 0 : Math.PI, 0] as [number, number, number],
      args: [size[0], size[1]] as [number, number],
    };
  }, [activeFaceHighlight, faceDrag, size]);

  const isWater = renderMode === 'pbr' && !hasCustomColor && element.material === 'pool-water';
  const isSmokedGlass = renderMode === 'pbr' && !hasCustomColor && element.material === 'smoked-glass';
  const isGlassOrWater =
    renderMode === 'pbr' &&
    (customFinish?.id === 'glass' ||
      (!hasCustomColor &&
        (element.material === 'clear-glass' ||
          element.material === 'smoked-glass' ||
          element.material === 'pool-water')));

  const isOrganicShape =
    element.shapeType === 'sphere' ||
    element.shapeType === 'terrain' ||
    element.shapeType === 'lathe' ||
    element.shapeType === 'torus' ||
    element.shapeType === 'tube-sweep' ||
    element.shapeType === 'capsule';

  const showCrispEdges =
    !readOnly && (isSelected || hovered || isClay || isWireframe || isXray);
  const showSketchUpHairline =
    renderMode === 'pbr' && !showCrispEdges && !isGlassOrWater && !isOrganicShape && !element.isLightSource;

  const meshNode = (
    <mesh
      ref={meshRef}
      position={pos}
      rotation={element.rotationRad}
      castShadow={!isGlassOrWater}
      receiveShadow
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onPointerDown={handleFacePointerDown}
      onPointerMove={(e) => {
        if ((drawMode || measureMode || pointMoveMode) && !readOnly) {
          e.stopPropagation();
          const wn: [number, number, number] = e.face?.normal
            ? toWorldFaceNormal(e.face.normal)
            : [0, 1, 0];
          onSurfaceHover?.(
            [e.point.x * M_TO_MM, e.point.y * M_TO_MM, e.point.z * M_TO_MM],
            wn,
          );
          return;
        }
        if (placeMode && !readOnly && e.face?.normal) {
          e.stopPropagation();
          onPlaceHover?.(
            [e.point.x * M_TO_MM, e.point.y * M_TO_MM, e.point.z * M_TO_MM],
            toWorldFaceNormal(e.face.normal),
          );
          return;
        }
        if (!canFacePushPull || faceDrag) return;
        if (e.face?.normal) {
          e.stopPropagation();
          setHoveredFace(normalToBoxFace(e.face.normal));
        }
      }}
      onContextMenu={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        onContextMenu(element.id, element.name, e.nativeEvent.clientX, e.nativeEvent.clientY);
      }}
      onPointerOver={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        setHovered(true);
        if (drawMode || measureMode || pointMoveMode) {
          const wn: [number, number, number] = e.face?.normal
            ? toWorldFaceNormal(e.face.normal)
            : [0, 1, 0];
          onSurfaceHover?.(
            [e.point.x * M_TO_MM, e.point.y * M_TO_MM, e.point.z * M_TO_MM],
            wn,
          );
        } else if (placeMode && e.face?.normal) {
          onPlaceHover?.(
            [e.point.x * M_TO_MM, e.point.y * M_TO_MM, e.point.z * M_TO_MM],
            toWorldFaceNormal(e.face.normal),
          );
        } else if (canFacePushPull && e.face?.normal && !faceDrag) {
          setHoveredFace(normalToBoxFace(e.face.normal));
        }
        document.body.style.cursor = canFacePushPull
          ? 'ns-resize'
          : placeMode || drawMode || measureMode || pointMoveMode
            ? 'crosshair'
            : 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        if (!faceDrag) setHoveredFace(null);
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive object={extrudedGeometry} attach="geometry" />
      {isGlassOrWater ? (
        <meshPhysicalMaterial
          color={
            isWater
              ? '#0EA5B7'
              : hasCustomColor
                ? baseColor
                : isSmokedGlass
                  ? '#475569'
                  : '#D8F1FF'
          }
          map={isWater ? (pbrTextures?.map ?? null) : null}
          bumpMap={isWater ? (pbrTextures?.bumpMap ?? null) : null}
          bumpScale={isWater ? 0.01 : 0}
          roughness={isWater ? 0.04 : isSmokedGlass ? 0.05 : 0.025}
          metalness={isWater ? 0.06 : 0.08}
          ior={isWater ? 1.333 : 1.52}
          reflectivity={1}
          clearcoat={1}
          clearcoatRoughness={0.025}
          transparent
          opacity={isWater ? 0.74 : isSmokedGlass ? 0.28 : 0.2}
          depthWrite={false}
          envMapIntensity={isWater ? 2.1 : 2.8}
          clippingPlanes={clippingPlanes}
          clipShadows
          side={THREE.DoubleSide}
        />
      ) : customFinish && renderMode === 'pbr' ? (
        <meshPhysicalMaterial
          color={baseColor}
          bumpMap={pbrTextures?.bumpMap ?? null}
          bumpScale={0.008}
          roughness={customFinish.roughness}
          metalness={customFinish.metalness}
          clearcoat={customFinish.clearcoat}
          clearcoatRoughness={0.12}
          envMapIntensity={1.3}
          clippingPlanes={clippingPlanes}
          clipShadows
          side={clippingPlanes.length > 0 ? THREE.DoubleSide : THREE.FrontSide}
        />
      ) : (
        <meshStandardMaterial
          color={
            (text3dTexture || userTexture || (pbrTextures && !hasCustomColor)) && renderMode === 'pbr'
              ? '#FFFFFF'
              : baseColor
          }
          map={
            renderMode === 'pbr'
              ? (text3dTexture ?? userTexture ?? (!hasCustomColor ? (pbrTextures?.map ?? null) : null))
              : null
          }
          bumpMap={!text3dTexture && !userTexture ? (pbrTextures?.bumpMap ?? null) : null}
          bumpScale={
            element.material === 'terracotta-brick'
              ? 0.026
              : element.material === 'concrete' || element.material === 'oak-wood'
                ? 0.016
                : 0.008
          }
          metalness={isClay ? 0.04 : mat.metalness}
          roughness={isClay ? 0.88 : mat.roughness}
          envMapIntensity={renderMode === 'pbr' ? 1.35 : 0.5}
          transparent={isXray || Boolean(mat.transparent)}
          opacity={isXray ? 0.35 : (mat.opacity ?? 1)}
          wireframe={isWireframe}
          clippingPlanes={clippingPlanes}
          clipShadows
          side={clippingPlanes.length > 0 ? THREE.DoubleSide : THREE.FrontSide}
        />
      )}
      {showCrispEdges && (
        <Edges scale={isSelected ? 1.005 : 1.001} threshold={15} color={edgeColor} />
      )}
      {showSketchUpHairline && (
        <Edges scale={1.0005} threshold={24} color="#334155" transparent opacity={0.18} />
      )}
      {activeFaceOverlay && (
        <mesh
          position={activeFaceOverlay.position}
          rotation={activeFaceOverlay.rotation}
          raycast={() => null}
        >
          <planeGeometry args={activeFaceOverlay.args} />
          <meshBasicMaterial
            color={faceDrag ? '#0D9488' : '#0F3D3E'}
            transparent
            opacity={faceDrag ? 0.36 : 0.22}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
          <Edges color="#0F3D3E" />
        </mesh>
      )}
      {liveHudText && (
        <Html position={[0, size[1] / 2 + 0.32, 0]} center>
          <div className="pointer-events-none whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-white shadow-xl">
            {liveHudText}
          </div>
        </Html>
      )}
      {element.calloutNote && !liveHudText && !readOnly && (
        <Html position={[0, size[1] / 2 + 0.35, 0]} center distanceFactor={8}>
          <div className="pointer-events-none flex flex-col items-center">
            <span className="whitespace-nowrap rounded-lg border border-[#0F3D3E]/30 bg-white/95 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0F3D3E] shadow-md">
              {element.calloutNote}
            </span>
            <span className="h-3 w-0.5 bg-[#0F3D3E]" />
          </div>
        </Html>
      )}
      {element.isLightSource && (
        <group>
          <pointLight
            position={[0, -0.12, 0]}
            color={element.lightColorHex ?? '#FDE68A'}
            intensity={
              lightingMood === 'night'
                ? (element.lightIntensity ?? 22)
                : lightingMood === 'sunset'
                  ? (element.lightIntensity ?? 22) * 0.5
                  : 1.5
            }
            distance={14}
            decay={2}
          />
          {lightingMood !== 'day' && (
            <>
              <mesh position={[0, -0.04, 0]}>
                <sphereGeometry args={[0.065, 16, 16]} />
                <meshBasicMaterial color={element.lightColorHex ?? '#FEF08A'} />
              </mesh>
              <mesh position={[0, -0.12, 0]}>
                <sphereGeometry args={[0.24, 16, 16]} />
                <meshBasicMaterial
                  color={element.lightColorHex ?? '#FDE68A'}
                  transparent
                  opacity={lightingMood === 'night' ? 0.22 : 0.12}
                  depthWrite={false}
                />
              </mesh>
            </>
          )}
        </group>
      )}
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
        onObjectChange={handleGizmoChange}
        onMouseUp={handleMouseUp}
      >
        {meshNode}
      </TransformControls>
    );
  }

  return meshNode;
});
