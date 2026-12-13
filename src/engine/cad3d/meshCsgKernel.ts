/**
 * ForgeOS — True 3D Mesh & BVH-CSG Boolean Geometry Kernel (`three-bvh-csg`)
 * Builds manifold Three.js BufferGeometries for every ForgeOS shape and evaluates
 * recursive non-destructive CSG boolean operations (Subtract, Intersect, Union)
 * across ANY arbitrary geometry (cylinders piercing curved walls, spheres carving blocks, arches, etc.).
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import type { CadElement3D, CsgBooleanOp } from './parametricBuilder';
import { getProfile2DPolygonMm } from './profiles';

const MM_TO_M = 0.001;

const sharedEvaluator = new Evaluator();
sharedEvaluator.useGroups = false;

/** Ensures clean position, normal, and uv attributes required by three-bvh-csg Brush. */
function normalizeForCsg(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const posAttr = g.getAttribute('position');
  if (!g.getAttribute('uv') && posAttr) {
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvs[i * 2] = posAttr.getX(i);
      uvs[i * 2 + 1] = posAttr.getY(i);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Keep only position, normal, uv so Brush attribute sets always match identically
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function mapCsgOp(op: CsgBooleanOp): typeof SUBTRACTION {
  if (op === 'intersect') return INTERSECTION;
  if (op === 'union') return ADDITION;
  return SUBTRACTION;
}

/**
 * Projects real-world metric Box/Triplanar UVs onto any BufferGeometry so textures
 * (brick, wood grain, concrete panels, marble) keep identical physical scale across
 * 1m columns and 10m walls — eliminating UV stretching completely.
 */
export function applyMetricBoxUVs(
  geom: THREE.BufferGeometry,
  tileMeters = 1.6,
): THREE.BufferGeometry {
  const pos = geom.getAttribute('position');
  if (!pos || pos.count === 0) return geom;
  if (!geom.getAttribute('normal')) {
    geom.computeVertexNormals();
  }
  const norm = geom.getAttribute('normal');
  const invTile = 1 / Math.max(0.1, tileMeters);
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = norm ? Math.abs(norm.getX(i)) : 0;
    const ay = norm ? Math.abs(norm.getY(i)) : 1;
    const az = norm ? Math.abs(norm.getZ(i)) : 0;

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * invTile;
      uvs[i * 2 + 1] = z * invTile;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * invTile;
      uvs[i * 2 + 1] = y * invTile;
    } else {
      uvs[i * 2] = x * invTile;
      uvs[i * 2 + 1] = y * invTile;
    }
  }

  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geom;
}

const MAX_CSG_DEPTH = 8;

function safeDimM(valMm: number): number {
  if (!Number.isFinite(valMm) || valMm <= 0) return 0.05;
  return Math.max(0.01, Math.min(200, valMm * MM_TO_M));
}

/**
 * Builds a Three.js BufferGeometry in meters (centered at local origin) for ANY CadElement3D,
 * including recursive BVH-CSG boolean meshes (`shapeType === 'csg-mesh'`) with real-world metric UVs.
 */
export function buildElementBufferGeometry(
  element: CadElement3D,
  depth = 0,
): THREE.BufferGeometry {
  const geom = buildRawElementBufferGeometry(element, depth);
  if (element.shapeType !== 'text3d' && !element.customTextureUrl) {
    applyMetricBoxUVs(geom, 1.6);
  }
  return geom;
}

function buildRawElementBufferGeometry(
  element: CadElement3D,
  depth = 0,
): THREE.BufferGeometry {
  const [wMm, hMm, dMm] = element.sizeMm;
  const w = safeDimM(wMm);
  const h = safeDimM(hMm);
  const d = safeDimM(dMm);

  // Recursive True BVH-CSG Mesh Boolean with recursion cap & empty-mesh fallback!
  if (element.shapeType === 'csg-mesh' && element.csgRecipe && depth < MAX_CSG_DEPTH) {
    const { op, base, tool } = element.csgRecipe;
    const rawBase = buildElementBufferGeometry(base, depth + 1);
    const rawTool = buildElementBufferGeometry(tool, depth + 1);
    const baseGeo = normalizeForCsg(rawBase);
    const toolGeo = normalizeForCsg(rawTool);
    rawBase.dispose();
    rawTool.dispose();

    const baseBrush = new Brush(baseGeo);
    baseBrush.position.set(
      (base.positionMm[0] - element.positionMm[0]) * MM_TO_M,
      (base.positionMm[1] - element.positionMm[1]) * MM_TO_M,
      (base.positionMm[2] - element.positionMm[2]) * MM_TO_M,
    );
    baseBrush.rotation.set(base.rotationRad[0], base.rotationRad[1], base.rotationRad[2]);
    baseBrush.updateMatrixWorld(true);

    const toolBrush = new Brush(toolGeo);
    toolBrush.position.set(
      (tool.positionMm[0] - element.positionMm[0]) * MM_TO_M,
      (tool.positionMm[1] - element.positionMm[1]) * MM_TO_M,
      (tool.positionMm[2] - element.positionMm[2]) * MM_TO_M,
    );
    toolBrush.rotation.set(tool.rotationRad[0], tool.rotationRad[1], tool.rotationRad[2]);
    toolBrush.updateMatrixWorld(true);

    try {
      const resultBrush = sharedEvaluator.evaluate(baseBrush, toolBrush, mapCsgOp(op));
      const posAttr = resultBrush.geometry.getAttribute('position');
      if (!posAttr || posAttr.count < 3) {
        // Non-overlapping intersection or degenerate cut -> safe fallback to base solid
        resultBrush.geometry.dispose();
        toolGeo.dispose();
        return baseGeo;
      }
      const outGeo = resultBrush.geometry.clone();
      outGeo.computeVertexNormals();
      resultBrush.geometry.dispose();
      baseGeo.dispose();
      toolGeo.dispose();
      return outGeo;
    } catch {
      toolGeo.dispose();
      return baseGeo;
    }
  }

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
    const bevelM = Math.min((element.bevelMm ?? 0) * MM_TO_M, h * 0.25);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: h,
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
    const geom = new THREE.PlaneGeometry(w, d, 8, 8);
    geom.rotateX(-Math.PI / 2);
    const posAttr = geom.attributes.position;
    const heights = element.terrainHeightsMm ?? [];
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setY(i, (heights[i] ?? 0) * MM_TO_M);
    }
    posAttr.needsUpdate = true;
    geom.computeVertexNormals();
    return geom;
  }

  if (element.shapeType === 'lathe') {
    const r = Math.min(w, d) / 2;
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
              const ang = (i / 11) * (Math.PI / 2);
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
    const ctrl = element.arcControlPointMm ?? [wMm / 2, -650];
    const end = element.arcEndPointMm ?? [wMm, 0];
    const curve = new THREE.QuadraticBezierCurve(
      new THREE.Vector2(0, 0),
      new THREE.Vector2(ctrl[0] * MM_TO_M, -ctrl[1] * MM_TO_M),
      new THREE.Vector2(end[0] * MM_TO_M, -end[1] * MM_TO_M),
    );
    const halfT = Math.max(0.03, d / 2);
    const steps = 24;
    const leftPts: THREE.Vector2[] = [];
    const rightPts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      leftPts.push(new THREE.Vector2(p.x - tan.y * halfT, p.y + tan.x * halfT));
      rightPts.push(new THREE.Vector2(p.x + tan.y * halfT, p.y - tan.x * halfT));
    }
    const shape = new THREE.Shape();
    leftPts.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, p.y) : shape.lineTo(p.x, p.y)));
    for (let i = rightPts.length - 1; i >= 0; i--) shape.lineTo(rightPts[i].x, rightPts[i].y);
    shape.closePath();

    const bevelM = Math.min((element.bevelMm ?? 0) * MM_TO_M, halfT * 0.45);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: bevelM > 0.001,
      bevelThickness: bevelM,
      bevelSize: bevelM,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, -h / 2, 0);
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

  if (element.shapeType === 'cylinder') {
    const radius = Math.min(w, d) / 2;
    return new THREE.CylinderGeometry(radius, radius, h, 28);
  }
  if (element.shapeType === 'sphere') {
    const radius = Math.min(w, h, d) / 2;
    return new THREE.SphereGeometry(radius, 28, 20);
  }
  if (element.shapeType === 'cone') {
    const radius = Math.min(w, d) / 2;
    return new THREE.ConeGeometry(radius, h, 28);
  }
  if (element.shapeType === 'torus') {
    const radius = Math.max(0.05, Math.min(w, h) / 2 - d / 2);
    const tube = Math.max(0.03, d / 2);
    return new THREE.TorusGeometry(radius, tube, 20, 42);
  }
  if (element.shapeType === 'capsule') {
    const radius = Math.min(w, d) / 2;
    const bodyLen = Math.max(0.04, h - radius * 2);
    return new THREE.CapsuleGeometry(radius, bodyLen, 12, 24);
  }

  const p = element.profileType;
  if (p === 'angle-l' || p === 'channel-u' || p === 'i-beam') {
    const isHorizontalX = wMm >= hMm && wMm >= dMm;
    const secW = isHorizontalX ? hMm : wMm;
    const lenMm = isHorizontalX ? wMm : hMm;
    const poly = getProfile2DPolygonMm(p, secW, dMm, element.wallThicknessMm);
    const shape = new THREE.Shape();
    poly.forEach(([x, y], idx) => {
      if (idx === 0) shape.moveTo(x * MM_TO_M, y * MM_TO_M);
      else shape.lineTo(x * MM_TO_M, y * MM_TO_M);
    });
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth: lenMm * MM_TO_M, bevelEnabled: false });
    geom.center();
    if (isHorizontalX) geom.rotateY(Math.PI / 2);
    else geom.rotateX(Math.PI / 2);
    return geom;
  }

  if (p === 'round-tube') {
    const isHorizontalX = w > h;
    const radius = Math.min(w, h, d) / 2;
    const length = Math.max(w, h, d);
    const geom = new THREE.CylinderGeometry(radius, radius, length, 20);
    if (isHorizontalX) geom.rotateZ(Math.PI / 2);
    return geom;
  }

  if ((element.bevelMm ?? 0) > 0) {
    const maxR = Math.min(w, h, d) * 0.42;
    const r = Math.min((element.bevelMm ?? 0) * MM_TO_M, maxR);
    if (r > 0.001) {
      return new RoundedBoxGeometry(w, h, d, 4, r);
    }
  }

  return new THREE.BoxGeometry(w, h, d);
}
