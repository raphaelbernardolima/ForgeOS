import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import type { ImportedModel3D } from '@/core/store/useStudioStore';

interface ImportedModelMeshProps {
  model: ImportedModel3D;
}

export const ImportedModelMesh: React.FC<ImportedModelMeshProps> = ({ model }) => {
  const [object, setObject] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    let disposed = false;

    if (model.format === 'glb') {
      const loader = new GLTFLoader();
      loader.load(model.url, (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Auto-normalize scale if model is in millimeters (> 30 units)
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = maxDim > 30 ? 0.001 : maxDim < 0.1 ? 10 : 1;
        root.scale.setScalar(scale * model.scale);
        root.position.set(
          -center.x * scale,
          -box.min.y * scale,
          -center.z * scale,
        );
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        setObject(root);
      });
    } else {
      const loader = new STLLoader();
      loader.load(model.url, (geometry) => {
        if (disposed) return;
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        const box = geometry.boundingBox!;
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = maxDim > 30 ? 0.001 : 1;

        const mesh = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            color: '#475569',
            metalness: 0.4,
            roughness: 0.45,
          }),
        );
        mesh.scale.setScalar(scale * model.scale);
        mesh.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        setObject(mesh);
      });
    }

    return () => {
      disposed = true;
    };
  }, [model.url, model.format, model.scale]);

  if (!object) return null;

  return (
    <group
      position={[
        model.positionMm[0] * 0.001,
        model.positionMm[1] * 0.001,
        model.positionMm[2] * 0.001,
      ]}
    >
      <primitive object={object} />
    </group>
  );
};
