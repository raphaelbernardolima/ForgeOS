/**
 * ForgeOS — Serverless Shareable 3D Link Codec (Pure Engine)
 * Encodes/decodes a ForgeOS 3D scene into a compact UTF-8-safe Base64URL hash (#scene=...)
 * so users can share any 3D project via WhatsApp/URL without needing a backend server.
 */

import type { CadElement3D, ParametricModelConfig } from './parametricBuilder';

export interface SharedScenePayload {
  v: 1;
  config: ParametricModelConfig;
  customElements: CadElement3D[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes the scene into a `#scene=...` URL hash.
 * Strips embedded base64 photo textures to keep URLs compact and safe for sharing.
 */
export function encodeSceneToHash(
  config: ParametricModelConfig,
  customElements: CadElement3D[],
): string {
  const strippedElements = customElements.map((el) => {
    if (!el.customTextureUrl) return el;
    const { customTextureUrl: _removed, ...rest } = el;
    return rest;
  });

  const payload: SharedScenePayload = {
    v: 1,
    config,
    customElements: strippedElements,
  };
  return `#scene=${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeSceneFromHash(
  hash: string,
): { config: ParametricModelConfig; customElements: CadElement3D[] } | null {
  if (!hash || !hash.startsWith('#scene=')) return null;
  try {
    const raw = hash.slice('#scene='.length);
    const json = fromBase64Url(raw);
    const parsed = JSON.parse(json) as Partial<SharedScenePayload>;
    if (!parsed || !parsed.config || !Array.isArray(parsed.customElements)) return null;
    return {
      config: parsed.config,
      customElements: parsed.customElements,
    };
  } catch {
    return null;
  }
}
