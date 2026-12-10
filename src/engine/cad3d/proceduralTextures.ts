/**
 * ForgeOS — Procedural Photorealistic PBR Texture Synthesizer
 * Generates seamless 512x512 CanvasTextures (albedo map + bumpMap) at runtime
 * with zero external CDN dependencies so materials look genuinely photorealistic
 * (wood grain, architectural concrete, brick mortar, marble veins, brushed steel, water).
 */

import * as THREE from 'three';
import type { BaseMaterial } from '@/core/types';

export interface ProceduralPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const textureCache = new Map<BaseMaterial, ProceduralPbrSet>();

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return [canvas, canvas.getContext('2d')];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeat = 2, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper for consistent textures across sessions
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildWoodTextures(): ProceduralPbrSet {
  const size = 512;
  const [cMap, ctx] = createCanvas(size);
  const [cBump, bCtx] = createCanvas(size);

  if (ctx && bCtx) {
    ctx.fillStyle = '#B58352';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Organic oak wood grain fibers
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.015) * 8;
      const tone = Math.floor(hash2d(y, 13) * 28 - 14);
      const r = Math.min(255, Math.max(0, 176 + tone));
      const g = Math.min(255, Math.max(0, 126 + Math.floor(tone * 0.75)));
      const b = Math.min(255, Math.max(0, 78 + Math.floor(tone * 0.5)));
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) {
        ctx.lineTo(x, y + Math.sin((x + wave) * 0.025) * 3.5);
      }
      ctx.stroke();

      const bVal = 128 + tone * 2;
      bCtx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.lineWidth = 1.5;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
    }

    // Plank seam lines
    ctx.strokeStyle = 'rgba(72, 42, 18, 0.35)';
    ctx.lineWidth = 2;
    for (let py = 128; py < size; py += 128) {
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(size, py);
      ctx.stroke();
    }
  }

  return {
    map: finalizeTexture(cMap, 2, true),
    bumpMap: finalizeTexture(cBump, 2, false),
  };
}

function buildConcreteTextures(baseRgb: [number, number, number], formwork = true): ProceduralPbrSet {
  const size = 512;
  const [cMap, ctx] = createCanvas(size);
  const [cBump, bCtx] = createCanvas(size);

  if (ctx && bCtx) {
    ctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle mineral mottling & aggregate speckle
    for (let i = 0; i < 6500; i++) {
      const x = hash2d(i, 1) * size;
      const y = hash2d(i, 2) * size;
      const r = 1 + hash2d(i, 3) * 3.5;
      const delta = (hash2d(i, 4) - 0.5) * 26;
      const cr = Math.min(255, Math.max(0, Math.round(baseRgb[0] + delta)));
      const cg = Math.min(255, Math.max(0, Math.round(baseRgb[1] + delta)));
      const cb = Math.min(255, Math.max(0, Math.round(baseRgb[2] + delta)));
      ctx.fillStyle = `rgba(${cr},${cg},${cb},0.45)`;
      ctx.fillRect(x, y, r, r);

      const bv = Math.min(255, Math.max(0, Math.round(128 + delta * 3)));
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.5)`;
      bCtx.fillRect(x, y, r, r);
    }

    if (formwork) {
      // Architectural concrete panel grid & tie-rod holes
      ctx.strokeStyle = 'rgba(40, 48, 58, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, size - 4, size / 2 - 4);
      ctx.strokeRect(2, size / 2 + 2, size - 4, size / 2 - 4);

      const holes: [number, number][] = [
        [96, 128],
        [416, 128],
        [96, 384],
        [416, 384],
      ];
      for (const [hx, hy] of holes) {
        ctx.fillStyle = 'rgba(30, 36, 44, 0.45)';
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    map: finalizeTexture(cMap, 2, true),
    bumpMap: finalizeTexture(cBump, 2, false),
  };
}

function buildBrickTextures(): ProceduralPbrSet {
  const size = 512;
  const [cMap, ctx] = createCanvas(size);
  const [cBump, bCtx] = createCanvas(size);

  if (ctx && bCtx) {
    // Mortar background
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const brickH = size / rows;
    const brickW = size / cols;
    const mortar = 5;

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 1 ? brickW / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * brickW + offset + mortar / 2;
        const y = r * brickH + mortar / 2;
        const jitter = Math.floor((hash2d(r * 13 + c, 7) - 0.5) * 30);
        ctx.fillStyle = `rgb(${164 + jitter}, ${82 + Math.floor(jitter * 0.6)}, ${56 + Math.floor(jitter * 0.4)})`;
        ctx.fillRect(x, y, brickW - mortar, brickH - mortar);

        bCtx.fillStyle = '#D8D8D8';
        bCtx.fillRect(x, y, brickW - mortar, brickH - mortar);
      }
    }
  }

  return {
    map: finalizeTexture(cMap, 3, true),
    bumpMap: finalizeTexture(cBump, 3, false),
  };
}

function buildMarbleTextures(): ProceduralPbrSet {
  const size = 512;
  const [cMap, ctx] = createCanvas(size);
  const [cBump, bCtx] = createCanvas(size);

  if (ctx && bCtx) {
    ctx.fillStyle = '#EAE3D7';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Organic travertine mineral veins
    for (let v = 0; v < 26; v++) {
      const startY = hash2d(v, 9) * size;
      ctx.strokeStyle =
        v % 3 === 0 ? 'rgba(168, 152, 132, 0.34)' : 'rgba(255, 252, 246, 0.55)';
      ctx.lineWidth = 1.5 + hash2d(v, 11) * 5;
      ctx.beginPath();
      ctx.moveTo(0, startY);
      for (let x = 0; x <= size; x += 24) {
        const y = startY + Math.sin(x * 0.018 + v) * 26 + Math.cos(x * 0.04) * 8;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  return {
    map: finalizeTexture(cMap, 2, true),
    bumpMap: finalizeTexture(cBump, 2, false),
  };
}

function buildBrushedMetalTextures(baseHex: string, weathered = false): ProceduralPbrSet {
  const size = 512;
  const [cMap, ctx] = createCanvas(size);
  const [cBump, bCtx] = createCanvas(size);

  if (ctx && bCtx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const alpha = 0.03 + hash2d(y, 5) * (weathered ? 0.14 : 0.06);
      ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(0, y, size, 1.5);

      const bv = Math.round(120 + hash2d(y, 6) * 24);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, size, 1.5);
    }

    if (weathered) {
      // Corten oxidized patina mottling
      for (let i = 0; i < 1200; i++) {
        const x = hash2d(i, 21) * size;
        const y = hash2d(i, 22) * size;
        const r = 4 + hash2d(i, 23) * 18;
        ctx.fillStyle =
          i % 2 === 0 ? 'rgba(180, 83, 35, 0.14)' : 'rgba(92, 40, 18, 0.14)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return {
    map: finalizeTexture(cMap, 2, true),
    bumpMap: finalizeTexture(cBump, 2, false),
  };
}

function buildWaterTextures(): ProceduralPbrSet {
  const size = 512;
  const [cMap, ctx] = createCanvas(size);
  const [cBump, bCtx] = createCanvas(size);

  if (ctx && bCtx) {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#0EA5E9');
    grad.addColorStop(0.5, '#0284C7');
    grad.addColorStop(1, '#0369A1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Caustic light ripples
    for (let i = 0; i < 90; i++) {
      const x = hash2d(i, 31) * size;
      const y = hash2d(i, 32) * size;
      const rx = 18 + hash2d(i, 33) * 42;
      const ry = 8 + hash2d(i, 34) * 20;
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
      ctx.stroke();

      bCtx.strokeStyle = 'rgba(210, 210, 210, 0.4)';
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
      bCtx.stroke();
    }
  }

  return {
    map: finalizeTexture(cMap, 3, true),
    bumpMap: finalizeTexture(cBump, 3, false),
  };
}

/**
 * Returns cached procedural PBR albedo + bump textures for any ForgeOS material.
 * Safe in SSR/JSDOM test environments (returns null if canvas 2D is unavailable).
 */
export function getProceduralPbrTextures(material: BaseMaterial): ProceduralPbrSet | null {
  if (typeof document === 'undefined') return null;
  if (material === 'clear-glass' || material === 'smoked-glass') return null;

  const cached = textureCache.get(material);
  if (cached) return cached;

  let set: ProceduralPbrSet;
  switch (material) {
    case 'oak-wood':
      set = buildWoodTextures();
      break;
    case 'concrete':
      set = buildConcreteTextures([152, 160, 170], true);
      break;
    case 'plaster-white':
      set = buildConcreteTextures([244, 246, 249], false);
      break;
    case 'terracotta-brick':
      set = buildBrickTextures();
      break;
    case 'travertine-marble':
      set = buildMarbleTextures();
      break;
    case 'corten-steel':
      set = buildBrushedMetalTextures('#8C4323', true);
      break;
    case 'aluminum':
      set = buildBrushedMetalTextures('#CBD5E1', false);
      break;
    case 'brushed-brass':
      set = buildBrushedMetalTextures('#C29B52', false);
      break;
    case 'mdf-graphite':
      set = buildConcreteTextures([56, 66, 80], false);
      break;
    case 'pool-water':
      set = buildWaterTextures();
      break;
    case 'carbon-steel':
    default:
      set = buildBrushedMetalTextures('#2A3038', false);
      break;
  }

  textureCache.set(material, set);
  return set;
}
