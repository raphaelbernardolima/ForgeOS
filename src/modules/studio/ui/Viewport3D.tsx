import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import {
  ContactShadows,
  Edges,
  Environment,
  GizmoHelper,
  GizmoViewport,
  Grid,
  Html,
  Lightformer,
  Line,
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
  Sky,
  TransformControls,
} from '@react-three/drei';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  BookmarkPlus,
  Expand,
  Film,
  Footprints,
  Grid3x3,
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
  CAD_MATERIALS,
  SURFACE_FINISHES,
  analyzeStructure,
  computeMeasure3D,
  formatLength,
  getProceduralPbrTextures,
  getProfile2DPolygonMm,
  parseMeasurementInput,
  snapPoint3D,
  type AxisLock,
  type CadElement3D,
  type DisplayUnit,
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

const MM_TO_M = 0.001;
const M_TO_MM = 1000;

function toolToGizmoMode(tool: StudioTool): 'translate' | 'scale' | 'rotate' | null {
  if (tool === 'move') return 'translate';
  if (tool === 'extrude') return 'scale';
  if (tool === 'rotate') return 'rotate';
  return null;
}

function useProfileGeometry(element: CadElement3D): THREE.BufferGeometry | null {
  return useMemo(() => {
    if (
      element.shapeType === 'polygon' &&
      element.polygonPointsMm &&
      element.polygonPointsMm.length >= 3
    ) {
      const shape = new THREE.Shape();
      element.polygonPointsMm.forEach(([x, z], idx) => {
        if (idx === 0) shape.moveTo(x * MM_TO_M, -z * MM_TO_M);
        else shape.lineTo(x * MM_TO_M, -z * MM_TO_M);
      });
      shape.closePath();
      const bevelM = Math.min((element.bevelMm ?? 0) * MM_TO_M, element.sizeMm[1] * MM_TO_M * 0.25);
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: element.sizeMm[1] * MM_TO_M,
        bevelEnabled: bevelM > 0.001,
        bevelThickness: bevelM,
        bevelSize: bevelM,
        bevelSegments: 3,
      });
      geom.rotateX(-Math.PI / 2);
      geom.center();
      return geom;
    }

    if (element.shapeType === 'wedge') {
      const [wMm, hMm, dMm] = element.sizeMm;
      const w = wMm * MM_TO_M;
      const h = hMm * MM_TO_M;
      const d = dMm * MM_TO_M;
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, -h / 2);
      shape.lineTo(w / 2, -h / 2);
      shape.lineTo(0, h / 2);
      shape.closePath();
      const geom = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
      geom.center();
      return geom;
    }

    if (element.shapeType === 'arch') {
      const [wMm, hMm, dMm] = element.sizeMm;
      const w = wMm * MM_TO_M;
      const h = hMm * MM_TO_M;
      const d = dMm * MM_TO_M;
      const halfW = w / 2;
      const halfH = h / 2;
      const pillarW = Math.max(w * 0.2, 0.08);
      const innerR = Math.max(halfW - pillarW, 0.05);
      const archCenterY = Math.min(halfH - pillarW - innerR, halfH * 0.15);

      const shape = new THREE.Shape();
      shape.moveTo(-halfW, -halfH);
      shape.lineTo(-halfW, halfH);
      shape.lineTo(halfW, halfH);
      shape.lineTo(halfW, -halfH);
      shape.lineTo(innerR, -halfH);
      shape.lineTo(innerR, archCenterY);
      shape.absarc(0, archCenterY, innerR, 0, Math.PI, false);
      shape.lineTo(-innerR, -halfH);
      shape.closePath();

      const bevelM = Math.min((element.bevelMm ?? 0) * MM_TO_M, d * 0.25);
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: d,
        bevelEnabled: bevelM > 0.001,
        bevelThickness: bevelM,
        bevelSize: bevelM,
        bevelSegments: 3,
        curveSegments: 24,
      });
      geom.center();
      return geom;
    }

    if (element.shapeType === 'stairs') {
      const [wMm, hMm, dMm] = element.sizeMm;
      const w = wMm * MM_TO_M;
      const h = hMm * MM_TO_M;
      const d = dMm * MM_TO_M;
      const steps = 8;
      const stepRun = d / steps;
      const stepRise = h / steps;

      const shape = new THREE.Shape();
      shape.moveTo(-d / 2, -h / 2);
      shape.lineTo(d / 2, -h / 2);
      for (let i = 0; i < steps; i++) {
        const xRight = d / 2 - i * stepRun;
        const yTop = -h / 2 + (steps - i) * stepRise;
        shape.lineTo(xRight, yTop);
        shape.lineTo(xRight - stepRun, yTop);
      }
      shape.closePath();

      const geom = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
      geom.rotateY(Math.PI / 2);
      geom.center();
      return geom;
    }

    if (element.shapeType === 'terrain') {
      const [wMm, , dMm] = element.sizeMm;
      const geom = new THREE.PlaneGeometry(wMm * MM_TO_M, dMm * MM_TO_M, 8, 8);
      geom.rotateX(-Math.PI / 2);
      const posAttr = geom.attributes.position;
      const heights = element.terrainHeightsMm ?? [];
      for (let i = 0; i < posAttr.count; i++) {
        const hMm = heights[i] ?? 0;
        posAttr.setY(i, hMm * MM_TO_M);
      }
      posAttr.needsUpdate = true;
      geom.computeVertexNormals();
      return geom;
    }

    if (element.shapeType === 'lathe') {
      const [wMm, hMm, dMm] = element.sizeMm;
      const r = (Math.min(wMm, dMm) / 2) * MM_TO_M;
      const h = hMm * MM_TO_M;
      const preset = element.lathePreset ?? 'vase';

      const profileNorm: [number, number][] =
        preset === 'column'
          ? [
              [1.0, 0.0],
              [1.0, 0.08],
              [0.78, 0.12],
              [0.72, 0.16],
              [0.68, 0.84],
              [0.74, 0.88],
              [0.98, 0.93],
              [1.0, 1.0],
            ]
          : preset === 'dome'
            ? Array.from({ length: 12 }, (_, i) => {
                const t = i / 11;
                const ang = t * (Math.PI / 2);
                return [Math.cos(ang), Math.sin(ang)] as [number, number];
              })
            : preset === 'pedestal'
              ? [
                  [0.65, 0.0],
                  [0.65, 0.06],
                  [0.24, 0.14],
                  [0.18, 0.88],
                  [1.0, 0.92],
                  [1.0, 1.0],
                  [0.0, 1.0],
                ]
              : [
                  [0.42, 0.0],
                  [0.52, 0.08],
                  [0.98, 0.34],
                  [0.92, 0.58],
                  [0.44, 0.78],
                  [0.58, 0.94],
                  [0.62, 1.0],
                ];

      const pts = profileNorm.map(([rx, ry]) => new THREE.Vector2(rx * r, (ry - 0.5) * h));
      const geom = new THREE.LatheGeometry(pts, 32);
      geom.computeVertexNormals();
      return geom;
    }

    if (element.shapeType === 'arc-wall') {
      const [spanMm, hMm, thickMm] = element.sizeMm;
      const ctrl = element.arcControlPointMm ?? [spanMm / 2, -650];
      const end = element.arcEndPointMm ?? [spanMm, 0];
      const curve = new THREE.QuadraticBezierCurve(
        new THREE.Vector2(0, 0),
        new THREE.Vector2(ctrl[0] * MM_TO_M, -ctrl[1] * MM_TO_M),
        new THREE.Vector2(end[0] * MM_TO_M, -end[1] * MM_TO_M),
      );
      const halfT = Math.max(0.03, (thickMm / 2) * MM_TO_M);
      const steps = 24;
      const leftPts: THREE.Vector2[] = [];
      const rightPts: THREE.Vector2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = curve.getPoint(t);
        const tan = curve.getTangent(t).normalize();
        const nx = -tan.y;
        const ny = tan.x;
        leftPts.push(new THREE.Vector2(p.x + nx * halfT, p.y + ny * halfT));
        rightPts.push(new THREE.Vector2(p.x - nx * halfT, p.y - ny * halfT));
      }

      const shape = new THREE.Shape();
      leftPts.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, p.y) : shape.lineTo(p.x, p.y)));
      for (let i = rightPts.length - 1; i >= 0; i--) {
        shape.lineTo(rightPts[i].x, rightPts[i].y);
      }
      shape.closePath();

      const bevelM = Math.min((element.bevelMm ?? 0) * MM_TO_M, halfT * 0.45);
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: hMm * MM_TO_M,
        bevelEnabled: bevelM > 0.001,
        bevelThickness: bevelM,
        bevelSize: bevelM,
        bevelSegments: 2,
      });
      geom.rotateX(-Math.PI / 2);
      geom.translate(0, -(hMm * MM_TO_M) / 2, 0);
      return geom;
    }

    if (element.shapeType === 'tube-sweep') {
      const rawPts =
        element.sweepPathMm && element.sweepPathMm.length >= 2
          ? element.sweepPathMm
          : [
              [0, 0, 0],
              [900, 400, 0],
              [1800, 0, 500],
            ];
      const curve = new THREE.CatmullRomCurve3(
        rawPts.map(([x, y, z]) => new THREE.Vector3(x * MM_TO_M, y * MM_TO_M, z * MM_TO_M)),
      );
      const radius = Math.max(0.015, (element.tubeRadiusMm ?? 45) * MM_TO_M);
      return new THREE.TubeGeometry(curve, Math.max(24, rawPts.length * 16), radius, 16, false);
    }

    // Real Shapr3D-style Rounded / Beveled Box when bevelMm > 0
    if (
      (element.bevelMm ?? 0) > 0 &&
      (!element.shapeType || element.shapeType === 'box') &&
      (!element.profileType || element.profileType === 'solid-box' || element.profileType === 'metalon-square' || element.profileType === 'metalon-rect')
    ) {
      const [wMm, hMm, dMm] = element.sizeMm;
      const w = wMm * MM_TO_M;
      const h = hMm * MM_TO_M;
      const d = dMm * MM_TO_M;
      const maxR = Math.min(w, h, d) * 0.42;
      const r = Math.min((element.bevelMm ?? 0) * MM_TO_M, maxR);
      if (r > 0.001) {
        return new RoundedBoxGeometry(w, h, d, 4, r);
      }
    }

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
  }, [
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
  ]);
}

interface CadMeshProps {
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
  clippingPlanes: THREE.Plane[];
  onSelect: (id: string, multi: boolean) => void;
  onContextMenu: (id: string, name: string, clientX: number, clientY: number) => void;
  onPaint: (id: string) => void;
  onSampleColor: (id: string) => void;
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
  onAltClone: (
    id: string,
    patch: {
      positionMm: [number, number, number];
      sizeMm: [number, number, number];
      rotationRad: [number, number, number];
    },
  ) => void;
}

const CadMesh: React.FC<CadMeshProps> = React.memo(({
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
  clippingPlanes,
  onSelect,
  onContextMenu,
  onPaint,
  onSampleColor,
  onMeasureClick,
  onDraggingChange,
  onCommitTransform,
  onAltClone,
}) => {
  const meshRef = useRef<THREE.Mesh | null>(null);
  const altHeldRef = useRef(false);
  const [hovered, setHovered] = useState(false);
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

  const showGizmo = isPrimarySelected && !element.locked && gizmoMode !== null;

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

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (drawMode) return;
    if (eyedropperMode) {
      onSampleColor(element.id);
      return;
    }
    if (paintMode) {
      onPaint(element.id);
      return;
    }
    if (measureMode) {
      onMeasureClick([e.point.x * M_TO_MM, e.point.y * M_TO_MM, e.point.z * M_TO_MM]);
      return;
    }
    onSelect(element.id, e.shiftKey);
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

  const renderGeometry = () => {
    if (extrudedGeometry) {
      return <primitive object={extrudedGeometry} attach="geometry" />;
    }
    if (element.shapeType === 'cylinder') {
      const radius = Math.min(size[0], size[2]) / 2;
      return <cylinderGeometry args={[radius, radius, size[1], 28]} />;
    }
    if (element.shapeType === 'sphere') {
      const radius = Math.min(size[0], size[1], size[2]) / 2;
      return <sphereGeometry args={[radius, 28, 20]} />;
    }
    if (element.shapeType === 'cone') {
      const radius = Math.min(size[0], size[2]) / 2;
      return <coneGeometry args={[radius, size[1], 28]} />;
    }
    if (element.shapeType === 'torus') {
      const radius = Math.max(0.05, Math.min(size[0], size[1]) / 2 - size[2] / 2);
      const tube = Math.max(0.03, size[2] / 2);
      return <torusGeometry args={[radius, tube, 20, 42]} />;
    }
    if (element.shapeType === 'capsule') {
      const radius = Math.min(size[0], size[2]) / 2;
      const bodyLen = Math.max(0.04, size[1] - radius * 2);
      return <capsuleGeometry args={[radius, bodyLen, 12, 24]} />;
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
    isSelected || hovered || isClay || isWireframe || isXray;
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
      onContextMenu={(e) => {
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        onContextMenu(element.id, element.name, e.nativeEvent.clientX, e.nativeEvent.clientY);
      }}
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
      {isGlassOrWater ? (
        <meshPhysicalMaterial
          color={
            isWater
              ? '#FFFFFF'
              : hasCustomColor
                ? baseColor
                : isSmokedGlass
                  ? '#334155'
                  : '#E0F2FE'
          }
          map={isWater ? (pbrTextures?.map ?? null) : null}
          bumpMap={isWater ? (pbrTextures?.bumpMap ?? null) : null}
          bumpScale={isWater ? 0.018 : 0}
          roughness={isWater ? 0.05 : isSmokedGlass ? 0.06 : 0.03}
          metalness={isWater ? 0.04 : 0.12}
          reflectivity={0.95}
          clearcoat={1}
          clearcoatRoughness={0.04}
          transparent
          opacity={isWater ? 0.84 : isSmokedGlass ? 0.36 : 0.24}
          depthWrite={isWater}
          envMapIntensity={isWater ? 1.5 : 2.3}
          clippingPlanes={clippingPlanes}
          clipShadows
          side={THREE.DoubleSide}
        />
      ) : customFinish && renderMode === 'pbr' ? (
        <meshPhysicalMaterial
          color={baseColor}
          roughness={customFinish.roughness}
          metalness={customFinish.metalness}
          clearcoat={customFinish.clearcoat}
          clearcoatRoughness={0.12}
          envMapIntensity={1.25}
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
          bumpMap={!text3dTexture && !userTexture && !hasCustomColor ? (pbrTextures?.bumpMap ?? null) : null}
          bumpScale={
            element.material === 'terracotta-brick'
              ? 0.025
              : element.material === 'concrete' || element.material === 'oak-wood'
                ? 0.014
                : 0.006
          }
          metalness={isClay ? 0.05 : mat.metalness}
          roughness={isClay ? 0.88 : mat.roughness}
          envMapIntensity={renderMode === 'pbr' ? 1.25 : 0.5}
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
      {liveHudText && (
        <Html position={[0, size[1] / 2 + 0.32, 0]} center>
          <div className="pointer-events-none whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-white shadow-xl">
            {liveHudText}
          </div>
        </Html>
      )}
      {element.calloutNote && !liveHudText && (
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
          {/* Glowing Emissive Bulb & Soft Volumetric Halo in Sunset / Night */}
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

/**
 * Iconic 1.75 m Architectural Scale Figure (SketchUp-style human reference)
 * Helps judge real-world door heights, ceiling clearance, and stair proportions at a glance.
 */
const ArchitecturalScaleFigure: React.FC<{ position: [number, number, number] }> = ({
  position,
}) => (
  <group position={position}>
    {/* Head */}
    <mesh position={[0, 1.63, 0]} castShadow>
      <sphereGeometry args={[0.11, 16, 16]} />
      <meshStandardMaterial color="#0F3D3E" roughness={0.6} />
    </mesh>
    {/* Torso */}
    <mesh position={[0, 1.15, 0]} castShadow>
      <capsuleGeometry args={[0.16, 0.42, 8, 16]} />
      <meshStandardMaterial color="#0F3D3E" roughness={0.65} />
    </mesh>
    {/* Left & Right Legs */}
    <mesh position={[-0.08, 0.44, 0]} castShadow>
      <capsuleGeometry args={[0.065, 0.72, 6, 12]} />
      <meshStandardMaterial color="#1E293B" roughness={0.7} />
    </mesh>
    <mesh position={[0.08, 0.44, 0]} castShadow>
      <capsuleGeometry args={[0.065, 0.72, 6, 12]} />
      <meshStandardMaterial color="#1E293B" roughness={0.7} />
    </mesh>
    {/* Ground Reference Ring */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
      <ringGeometry args={[0.24, 0.28, 24]} />
      <meshBasicMaterial color="#0F3D3E" transparent opacity={0.45} />
    </mesh>
  </group>
);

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
  const cameraPoseRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
  }>({ pos: [5.5, 3.6, 6.8], target: [0, 1.3, 0] });
  const [isDraggingGizmo, setIsDraggingGizmo] = useState(false);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [isAutoTouring, setIsAutoTouring] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [drawHoverPtMm, setDrawHoverPtMm] = useState<[number, number, number] | null>(null);
  const [hoverSnapKind, setHoverSnapKind] = useState<SnapKind>('grid');
  const [axisLock, setAxisLock] = useState<AxisLock>('none');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [vcbInput, setVcbInput] = useState('');
  const [activePopover, setActivePopover] = useState<'sun' | 'cut' | 'explode' | null>(null);

  const {
    config,
    parametricElements,
    customElements,
    hiddenLayers,
    hiddenElementIds,
    activeTool,
    activePaintColorHex,
    renderMode,
    lightingMood,
    selectedId,
    selectedIds,
    snapMm,
    displayUnit,
    setTool,
    setSelectedId,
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
  } = useStudioStore();

  const allElements = useMemo(
    () =>
      [...parametricElements, ...customElements].filter(
        (el) => el.visible && !hiddenLayers[el.layer] && !hiddenElementIds.includes(el.id),
      ),
    [parametricElements, customElements, hiddenLayers, hiddenElementIds],
  );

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
  const measureMode = activeTool === 'measure';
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

  const snapPt = (xMm: number, zMm: number) =>
    snapPoint3D(
      [xMm, 40, zMm],
      allElements,
      snapMm,
      axisLock,
      drawStartPointMm,
    );

  // SketchUp Arrow-Key Axis Inference Lock while drawing (ArrowRight = X Red, ArrowLeft = Z Blue)
  useEffect(() => {
    if (!drawMode) {
      setAxisLock('none');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAxisLock((prev) => (prev === 'x' ? 'none' : 'x'));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAxisLock((prev) => (prev === 'z' ? 'none' : 'z'));
      } else if (e.key === 'Escape') {
        setAxisLock('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawMode]);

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

  return (
    <div
      ref={canvasContainerRef}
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
      {/* Top-Left Saved Camera Scenes Bar (SketchUp Scenes) */}
      {!cinemaMode && (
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

        {measureMode && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#0F3D3E] px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            <span>
              {measurePoints.length === 0
                ? 'Trena 3D: clique no Ponto A'
                : measurePoints.length === 1
                  ? 'Trena 3D: clique no Ponto B'
                  : `Distância exata: ${formatLength(measureResult?.distanceMm ?? 0, displayUnit)}`}
            </span>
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
      {!cinemaMode && (
        <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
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
            </div>

            <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

            {/* Render Modes */}
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: 'pbr', label: 'PBR' },
                  { id: 'clay', label: 'Clay' },
                  { id: 'stress', label: 'Stress' },
                  { id: 'xray', label: 'X-Ray' },
                ] as { id: RenderMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRenderMode(m.id)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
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

        {/* Procedural Photorealistic ArchViz Environment (Zero external CDN dependency!) */}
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
          <>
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
            <fog
              attach="fog"
              args={[
                lightingMood === 'night'
                  ? '#0B1120'
                  : lightingMood === 'sunset'
                    ? '#FDE8D4'
                    : '#E9EEF4',
                20,
                46,
              ]}
            />
          </>
        )}

        <ambientLight
          intensity={
            lightingMood === 'night' ? 0.16 : lightingMood === 'sunset' ? 0.45 : sunStudyEnabled ? 0.55 : 0.78
          }
          color={lightingMood === 'night' ? '#93C5FD' : lightingMood === 'sunset' ? '#FDBA74' : '#FFFFFF'}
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
            lightingMood === 'night' ? 0.25 : lightingMood === 'sunset' ? 1.5 : sunStudyEnabled ? 2.0 : 1.35
          }
          color={lightingMood === 'sunset' ? '#FB923C' : lightingMood === 'night' ? '#BFDBFE' : '#FFF4E0'}
          castShadow
          shadow-mapSize={[2048, 2048]}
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
        <fog
          attach="fog"
          args={[
            lightingMood === 'night' ? '#0B1120' : lightingMood === 'sunset' ? '#FDBA74' : '#E8EEF5',
            22,
            62,
          ]}
        />
        {/* Ground Horizon Plane (eliminates floating-in-void feeling, fuses seamlessly into fog) */}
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

        {(measureMode || drawMode) && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.003, 0]}
            onPointerMove={(e) => {
              if (!drawMode) return;
              const snapped = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM);
              setDrawHoverPtMm(snapped.pointMm);
              setHoverSnapKind(snapped.snapKind);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (measureMode) {
                addMeasurePoint([e.point.x * M_TO_MM, 0, e.point.z * M_TO_MM]);
              } else if (polygonMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM).pointMm;
                addPolygonVertex([pt[0], pt[2]]);
              } else if (arcMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM).pointMm;
                if (arcDraftPointsMm.length < 2) {
                  addArcDraftPoint(pt);
                } else {
                  commitArcWall(pt, 2800, 180);
                  setDrawHoverPtMm(null);
                }
              } else if (sweepMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM).pointMm;
                addSweepPoint([pt[0], 900, pt[2]]);
              } else if (drawMode) {
                const pt = snapPt(e.point.x * M_TO_MM, e.point.z * M_TO_MM).pointMm;
                if (!drawStartPointMm) {
                  setDrawStartPoint(pt);
                } else {
                  if (circleMode) {
                    const radiusMm = Math.hypot(
                      pt[0] - drawStartPointMm[0],
                      pt[2] - drawStartPointMm[2],
                    );
                    addDrawnCircle(drawStartPointMm, radiusMm, 200);
                  } else if (rectMode) addDrawnRectangle(drawStartPointMm, pt, 200);
                  else if (wallMode) addDrawnWall(drawStartPointMm, pt);
                  else addDrawnBeam(drawStartPointMm, pt);
                  setDrawHoverPtMm(null);
                  setAxisLock('none');
                }
              }
            }}
          >
            <planeGeometry args={[30, 30]} />
            <meshBasicMaterial transparent opacity={0} />
          </mesh>
        )}

        {/* Magnetic Vertex (Green) & Midpoint (Cyan) Snap Indicator Dot (SketchUp Inference!) */}
        {drawMode &&
          drawHoverPtMm &&
          (hoverSnapKind === 'vertex' || hoverSnapKind === 'midpoint') && (
            <mesh
              position={[
                drawHoverPtMm[0] * MM_TO_M,
                0.08,
                drawHoverPtMm[2] * MM_TO_M,
              ]}
            >
              <sphereGeometry args={[0.075, 16, 16]} />
              <meshBasicMaterial color={hoverSnapKind === 'midpoint' ? '#06B6D4' : '#10B981'} />
            </mesh>
          )}

        {/* Axis Lock Inference Guide Line (Red = X, Blue = Z) */}
        {drawMode && drawStartPointMm && axisLock !== 'none' && (
          <Line
            points={
              axisLock === 'x'
                ? [
                    [-12, 0.06, drawStartPointMm[2] * MM_TO_M],
                    [12, 0.06, drawStartPointMm[2] * MM_TO_M],
                  ]
                : [
                    [drawStartPointMm[0] * MM_TO_M, 0.06, -12],
                    [drawStartPointMm[0] * MM_TO_M, 0.06, 12],
                  ]
            }
            color={axisLock === 'x' ? '#DC2626' : '#2563EB'}
            lineWidth={2}
          />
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

        {/* Live Interactive Rectangle Ghost Preview */}
        {rectMode && drawStartPointMm && drawHoverPtMm && (
          <mesh
            position={[
              ((drawStartPointMm[0] + drawHoverPtMm[0]) / 2) * MM_TO_M,
              0.1,
              ((drawStartPointMm[2] + drawHoverPtMm[2]) / 2) * MM_TO_M,
            ]}
          >
            <boxGeometry
              args={[
                Math.max(0.05, Math.abs(drawHoverPtMm[0] - drawStartPointMm[0]) * MM_TO_M),
                0.2,
                Math.max(0.05, Math.abs(drawHoverPtMm[2] - drawStartPointMm[2]) * MM_TO_M),
              ]}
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
                clippingPlanes={clippingPlanes}
                onSelect={toggleSelectId}
                onContextMenu={(id, name, x, y) => setContextMenu({ elementId: id, elementName: name, x, y })}
                onPaint={(id) => paintElement(id)}
                onSampleColor={(id) => sampleColorFromElement(id)}
                onMeasureClick={addMeasurePoint}
                onDraggingChange={setIsDraggingGizmo}
                onCommitTransform={transformElement}
                onAltClone={duplicateElementAt}
              />
            );
          })}

          {/* Imported External .GLB / .STL 3D Assets */}
          {importedModels.map((model) => (
            <ImportedModelMesh key={model.id} model={model} />
          ))}
        </group>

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

        {showDimensions && !cinemaMode && config.template !== 'blank-canvas' && (
          <group>
            <Html position={[0, heightM + 0.3, 0]} center distanceFactor={8}>
              <div className="whitespace-nowrap rounded-full border border-slate-200 bg-white/95 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 shadow-sm">
                L {formatLength(config.widthMm, displayUnit)}
              </div>
            </Html>
            <Html position={[widthM / 2 + 0.38, heightM / 2 + 0.05, 0]} center distanceFactor={8}>
              <div className="whitespace-nowrap rounded-full border border-slate-200 bg-white/95 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 shadow-sm">
                H {formatLength(config.heightMm, displayUnit)}
              </div>
            </Html>
          </group>
        )}

        {floorplanUnderlay && <FloorplanUnderlayMesh underlay={floorplanUnderlay} />}

        <ContactShadows position={[0, 0.002, 0]} opacity={0.32} scale={14} blur={2.4} far={5} />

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

        <SceneCameraController controlsRef={controlsRef} cameraPoseRef={cameraPoseRef} />

        {!cinemaMode && (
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
