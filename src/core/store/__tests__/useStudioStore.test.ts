import { describe, it, expect, beforeEach } from 'vitest';
import { useStudioStore } from '@/core/store/useStudioStore';

describe('useStudioStore (Zustand CAD Studio + Undo/Redo)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useStudioStore.getState().resetScene();
    useStudioStore.setState({ past: [], future: [], selectedId: null });
  });

  it('supports undo and redo on parametric dimension changes', () => {
    const store = useStudioStore.getState();
    const initialWidth = store.config.widthMm;

    store.updateConfig({ widthMm: 4200 });
    expect(useStudioStore.getState().config.widthMm).toBe(4200);
    expect(useStudioStore.getState().past.length).toBe(1);

    useStudioStore.getState().undo();
    expect(useStudioStore.getState().config.widthMm).toBe(initialWidth);
    expect(useStudioStore.getState().future.length).toBe(1);

    useStudioStore.getState().redo();
    expect(useStudioStore.getState().config.widthMm).toBe(4200);
  });

  it('adds, nudges, extrudes, and deletes freeform SketchUp elements with snapping', () => {
    useStudioStore.getState().setSnapMm(50);
    useStudioStore.getState().addFreeformElement('box');

    const added = useStudioStore.getState().customElements[0];
    expect(added).toBeDefined();
    expect(useStudioStore.getState().selectedId).toBe(added.id);

    const prevX = added.positionMm[0];
    useStudioStore.getState().nudgeSelectedElement(0, 50);
    expect(useStudioStore.getState().customElements[0].positionMm[0]).toBe(prevX + 50);

    const prevW = useStudioStore.getState().customElements[0].sizeMm[0];
    useStudioStore.getState().extrudeSelectedElement(0, 100);
    expect(useStudioStore.getState().customElements[0].sizeMm[0]).toBe(prevW + 100);

    useStudioStore.getState().deleteSelectedElement();
    expect(useStudioStore.getState().customElements.length).toBe(0);
    expect(useStudioStore.getState().selectedId).toBeNull();
  });

  it('exports and imports .forge JSON project files cleanly', () => {
    useStudioStore.getState().updateConfig({ widthMm: 5000, material: 'corten-steel' });
    useStudioStore.getState().addFreeformElement('beam');

    const exported = useStudioStore.getState().exportForgeJson();
    useStudioStore.getState().resetScene();
    expect(useStudioStore.getState().config.widthMm).toBe(4200);
    expect(useStudioStore.getState().customElements.length).toBe(0);

    const ok = useStudioStore.getState().importForgeJson(exported);
    expect(ok).toBe(true);
    expect(useStudioStore.getState().config.widthMm).toBe(5000);
    expect(useStudioStore.getState().config.material).toBe('corten-steel');
    expect(useStudioStore.getState().customElements.length).toBe(1);
  });

  it('duplicates elements, overrides per-part material, and commits 3D gizmo transforms', () => {
    useStudioStore.getState().setSnapMm(50);
    useStudioStore.getState().addFreeformElement('box');
    const firstId = useStudioStore.getState().customElements[0].id;

    useStudioStore.getState().setElementMaterial(firstId, 'corten-steel');
    expect(useStudioStore.getState().customElements[0].material).toBe('corten-steel');

    useStudioStore.getState().transformElement(firstId, {
      positionMm: [250, 300, 500],
      sizeMm: [800, 600, 400],
    });
    const transformed = useStudioStore.getState().customElements[0];
    expect(transformed.positionMm).toEqual([250, 300, 500]);
    expect(transformed.sizeMm).toEqual([800, 600, 400]);

    useStudioStore.getState().duplicateSelectedElement();
    expect(useStudioStore.getState().customElements.length).toBe(2);
    expect(useStudioStore.getState().customElements[1].name).toContain('(Cópia)');
  });

  it('auto-promotes parametric elements on direct paint or transform and supports Cylinder/Wedge/Sphere shapes', () => {
    const paramId = useStudioStore.getState().parametricElements[0].id;
    useStudioStore.getState().paintElement(paramId, '#89CFF0', 'glossy');

    // Parametric scene was promoted to fully editable custom elements
    expect(useStudioStore.getState().parametricElements.length).toBe(0);
    const painted = useStudioStore.getState().customElements.find((e) => e.id === paramId);
    expect(painted?.customColorHex).toBe('#89CFF0');
    expect(painted?.surfaceFinish).toBe('glossy');

    // Undo cleanly reverts back to parametric template
    useStudioStore.getState().undo();
    expect(useStudioStore.getState().parametricElements.length).toBeGreaterThan(0);

    // Freeform primitive shapes
    useStudioStore.getState().addPrimitiveShape('wedge');
    expect(useStudioStore.getState().customElements[0].shapeType).toBe('wedge');
  });

  it('supports Multi-Select, Grouping (Ctrl+G), Interactive Rectangle, Polygon 2D->3D, Saved Scenes & Architectural Lights', () => {
    useStudioStore.getState().addDrawnRectangle([0, 0, 0], [2000, 0, 1500], 220);
    useStudioStore.getState().addArchitecturalLight();

    const [rect, light] = useStudioStore.getState().customElements;
    expect(rect.sizeMm).toEqual([2000, 220, 1500]);
    expect(light.isLightSource).toBe(true);

    // Multi-select + Group
    useStudioStore.getState().toggleSelectId(rect.id, false);
    useStudioStore.getState().toggleSelectId(light.id, true);
    expect(useStudioStore.getState().selectedIds).toHaveLength(2);

    useStudioStore.getState().groupSelectedElements();
    const groupedRect = useStudioStore.getState().customElements.find((e) => e.id === rect.id);
    const groupedLight = useStudioStore.getState().customElements.find((e) => e.id === light.id);
    expect(groupedRect?.groupId).toBeDefined();
    expect(groupedRect?.groupId).toBe(groupedLight?.groupId);

    // Free Polygon 2D -> 3D Extrude (L-shape 5 vertices)
    useStudioStore.getState().addPolygonVertex([0, 0]);
    useStudioStore.getState().addPolygonVertex([2000, 0]);
    useStudioStore.getState().addPolygonVertex([2000, 1000]);
    useStudioStore.getState().addPolygonVertex([1000, 1000]);
    useStudioStore.getState().addPolygonVertex([1000, 2000]);
    useStudioStore.getState().commitPolygonExtrude(250);
    const poly = useStudioStore.getState().customElements.find((e) => e.shapeType === 'polygon');
    expect(poly).toBeDefined();
    expect(poly?.polygonPointsMm).toHaveLength(5);

    // Saved Camera Scenes + Night Lighting Mood + Walk Mode
    useStudioStore.getState().saveCameraScene('Fachada', [5, 3, 6], [0, 1, 0]);
    expect(useStudioStore.getState().savedScenes).toHaveLength(1);
    useStudioStore.getState().goToCameraScene(useStudioStore.getState().savedScenes[0].id);
    expect(useStudioStore.getState().pendingCameraTarget?.pos).toEqual([5, 3, 6]);

    useStudioStore.getState().setLightingMood('night');
    expect(useStudioStore.getState().lightingMood).toBe('night');
  });

  it('supports SketchUp Draw Beam, Array Linear, Mirror X, and Profile Switching', () => {
    useStudioStore.getState().setActiveProfileType('i-beam');
    useStudioStore.getState().addDrawnBeam([0, 40, 0], [2000, 40, 0]);

    const drawn = useStudioStore.getState().customElements[0];
    expect(drawn).toBeDefined();
    expect(drawn.profileType).toBe('i-beam');
    expect(drawn.sizeMm[0]).toBe(2000);

    useStudioStore.getState().setElementProfile(drawn.id, 'angle-l');
    expect(useStudioStore.getState().customElements[0].profileType).toBe('angle-l');

    useStudioStore.getState().arraySelectedElement(3, 0, 200);
    expect(useStudioStore.getState().customElements.length).toBe(4);

    useStudioStore.getState().mirrorSelectedElement('x');
    expect(useStudioStore.getState().customElements.length).toBe(5);
    expect(useStudioStore.getState().customElements[4].name).toContain('Espelho X');
  });
});
