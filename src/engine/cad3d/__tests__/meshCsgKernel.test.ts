import { describe, expect, it } from 'vitest';
import { buildElementBufferGeometry } from '../meshCsgKernel';
import type { CadElement3D } from '../parametricBuilder';

const BASE_BLOCK: CadElement3D = {
  id: 'base-block',
  name: 'Bloco Concreto',
  shapeType: 'box',
  layer: 'custom',
  positionMm: [0, 500, 0],
  sizeMm: [1200, 1000, 800],
  rotationRad: [0, 0, 0],
  material: 'concrete',
  wallThicknessMm: 100,
  hollowProfile: false,
  isParametric: false,
  locked: false,
  visible: true,
};

const CYLINDER_DRILL: CadElement3D = {
  id: 'cyl-drill',
  name: 'Furo Cilíndrico',
  shapeType: 'cylinder',
  layer: 'custom',
  positionMm: [0, 500, 0],
  sizeMm: [400, 1400, 400],
  rotationRad: [Math.PI / 2, 0, 0],
  material: 'carbon-steel',
  wallThicknessMm: 50,
  hollowProfile: false,
  isParametric: false,
  locked: false,
  visible: true,
};

describe('meshCsgKernel (Arbitrary-Mesh BVH-CSG Engine via three-bvh-csg)', () => {
  it('builds valid non-empty BufferGeometry for standard primitives', () => {
    const boxGeom = buildElementBufferGeometry(BASE_BLOCK);
    expect(boxGeom.attributes.position.count).toBeGreaterThan(0);
    boxGeom.dispose();

    const cylGeom = buildElementBufferGeometry(CYLINDER_DRILL);
    expect(cylGeom.attributes.position.count).toBeGreaterThan(0);
    cylGeom.dispose();
  });

  it('performs true curved cylindrical subtraction from a solid box via BVH-CSG', () => {
    const csgElement: CadElement3D = {
      ...BASE_BLOCK,
      id: 'csg-pierced',
      shapeType: 'csg-mesh',
      csgRecipe: {
        op: 'subtract',
        base: BASE_BLOCK,
        tool: CYLINDER_DRILL,
      },
    };
    const result = buildElementBufferGeometry(csgElement);
    // Subtracting a 28-segment cylinder creates many new carved triangles compared to a 12-triangle box
    expect(result.attributes.position.count).toBeGreaterThan(100);
    result.dispose();
  });

  it('performs union and intersection across arbitrary solids cleanly', () => {
    const unionEl: CadElement3D = {
      ...BASE_BLOCK,
      id: 'csg-union',
      shapeType: 'csg-mesh',
      csgRecipe: {
        op: 'union',
        base: BASE_BLOCK,
        tool: CYLINDER_DRILL,
      },
    };
    const intersectEl: CadElement3D = {
      ...BASE_BLOCK,
      id: 'csg-intersect',
      shapeType: 'csg-mesh',
      csgRecipe: {
        op: 'intersect',
        base: BASE_BLOCK,
        tool: CYLINDER_DRILL,
      },
    };

    const gUnion = buildElementBufferGeometry(unionEl);
    const gIntersect = buildElementBufferGeometry(intersectEl);
    expect(gUnion.attributes.position.count).toBeGreaterThan(60);
    expect(gIntersect.attributes.position.count).toBeGreaterThan(60);
    gUnion.dispose();
    gIntersect.dispose();
  });

  it('applies real-world metric Box UVs so long walls keep identical texture scale to small columns', () => {
    const smallWall = buildElementBufferGeometry({ ...BASE_BLOCK, sizeMm: [2000, 2000, 200] });
    const longWall = buildElementBufferGeometry({ ...BASE_BLOCK, sizeMm: [6000, 2000, 200] });

    const uvSpanU = (g: ReturnType<typeof buildElementBufferGeometry>) => {
      const uv = g.getAttribute('uv');
      let minU = Infinity;
      let maxU = -Infinity;
      for (let i = 0; i < uv.count; i++) {
        minU = Math.min(minU, uv.getX(i));
        maxU = Math.max(maxU, uv.getX(i));
      }
      return maxU - minU;
    };

    const ratio = uvSpanU(longWall) / uvSpanU(smallWall);
    expect(ratio).toBeCloseTo(3.0, 2);
    smallWall.dispose();
    longWall.dispose();
  });

  it('falls back safely without crashing on non-overlapping CSG intersection or NaN dimensions', () => {
    const farTool: CadElement3D = {
      ...CYLINDER_DRILL,
      id: 'far-tool',
      positionMm: [90000, 500, 90000],
    };
    const emptyIntersect: CadElement3D = {
      ...BASE_BLOCK,
      id: 'csg-empty-intersect',
      shapeType: 'csg-mesh',
      csgRecipe: {
        op: 'intersect',
        base: BASE_BLOCK,
        tool: farTool,
      },
    };
    const safeGeo = buildElementBufferGeometry(emptyIntersect);
    expect(safeGeo.attributes.position.count).toBeGreaterThan(0);
    safeGeo.dispose();

    const nanBlock = buildElementBufferGeometry({
      ...BASE_BLOCK,
      sizeMm: [Number.NaN, -100, 0],
    });
    expect(nanBlock.attributes.position.count).toBeGreaterThan(0);
    nanBlock.dispose();
  });
});
