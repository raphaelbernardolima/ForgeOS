/**
 * ForgeOS — Native glTF Binary (.GLB) 3D Exporter
 * Uses Three.js GLTFExporter to export live 3D PBR scenes for AR (iOS/Android),
 * Blender, Unreal Engine, and web viewers.
 */

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export function exportObject3DToGlb(root: THREE.Object3D): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          const json = JSON.stringify(result);
          resolve(new Blob([json], { type: 'application/json' }));
        }
      },
      (err) => reject(err),
      { binary: true },
    );
  });
}
