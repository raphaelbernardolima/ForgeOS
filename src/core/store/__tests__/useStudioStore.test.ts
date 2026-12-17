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

  it('moves all grouped siblings together when translating a grouped element', () => {
    useStudioStore.getState().addFreeformElement('box');
    useStudioStore.getState().addFreeformElement('box');
    const [a, b] = useStudioStore.getState().customElements;
    useStudioStore.getState().setSelectedId(a.id);
    useStudioStore.getState().toggleSelectId(b.id, true);
    useStudioStore.getState().groupSelectedElements();

    const beforeA = [...useStudioStore.getState().customElements[0].positionMm];
    const beforeB = [...useStudioStore.getState().customElements[1].positionMm];

    useStudioStore.getState().transformElement(a.id, {
      positionMm: [beforeA[0] + 500, beforeA[1], beforeA[2] - 200],
    });

    const afterB = useStudioStore.getState().customElements[1].positionMm;
    expect(afterB[0]).toBe(beforeB[0] + 500);
    expect(afterB[2]).toBe(beforeB[2] - 200);
  });

  it('supports Instanced Components (live color & size sync), Offset (O), Hide/Isolate (H), and Smart Camera (F / Shift+Z)', () => {
    useStudioStore.getState().addFreeformElement('box');
    const base = useStudioStore.getState().customElements[0];

    // Make Component & instantiate
    useStudioStore.getState().makeComponentFromSelected();
    const compId = useStudioStore.getState().customElements[0].componentId;
    expect(compId).toBeTruthy();

    useStudioStore.getState().instantiateComponent();
    expect(useStudioStore.getState().customElements.length).toBe(2);

    // Paint one instance → both instances sync color
    useStudioStore.getState().paintElement(base.id, '#89CFF0', 'glossy');
    expect(useStudioStore.getState().customElements[0].customColorHex).toBe('#89CFF0');
    expect(useStudioStore.getState().customElements[1].customColorHex).toBe('#89CFF0');

    // Offset (O) creates a smaller inset copy
    useStudioStore.getState().setSelectedId(base.id);
    useStudioStore.getState().offsetSelectedElement(80);
    expect(useStudioStore.getState().customElements.length).toBe(3);
    expect(useStudioStore.getState().customElements[2].sizeMm[0]).toBe(base.sizeMm[0] - 160);

    // Hide / Isolate / Unhide All
    useStudioStore.getState().hideElement(base.id);
    expect(useStudioStore.getState().hiddenElementIds).toContain(base.id);
    useStudioStore.getState().unhideAllElements();
    expect(useStudioStore.getState().hiddenElementIds.length).toBe(0);

    // Smart Camera Focus (F) & Zoom Extents (Shift+Z)
    useStudioStore.getState().setSelectedId(base.id);
    useStudioStore.getState().focusSelectedElement();
    expect(useStudioStore.getState().pendingCameraTarget).not.toBeNull();

    useStudioStore.getState().zoomExtents();
    expect(useStudioStore.getState().pendingCameraTarget).not.toBeNull();
  });

  it('supports DisplayUnit switching, Circle tool (C), new 3D shapes, and custom photo texture sync across Components', () => {
    useStudioStore.getState().setDisplayUnit('m');
    expect(useStudioStore.getState().displayUnit).toBe('m');
    useStudioStore.getState().setDisplayUnit('cm');
    expect(useStudioStore.getState().displayUnit).toBe('cm');

    // Interactive Circle Tool (C)
    useStudioStore.getState().addDrawnCircle([500, 0, 500], 750, 200);
    const circle = useStudioStore.getState().customElements[0];
    expect(circle.shapeType).toBe('cylinder');
    expect(circle.sizeMm).toEqual([1500, 200, 1500]);

    // New Universal Primitives (arch & stairs)
    useStudioStore.getState().addPrimitiveShape('arch');
    useStudioStore.getState().addPrimitiveShape('stairs');
    expect(useStudioStore.getState().customElements[1].shapeType).toBe('arch');
    expect(useStudioStore.getState().customElements[2].shapeType).toBe('stairs');

    // Custom photo texture sync across Component instances
    useStudioStore.getState().setSelectedId(circle.id);
    useStudioStore.getState().makeComponentFromSelected();
    useStudioStore.getState().instantiateComponent();
    useStudioStore
      .getState()
      .setElementCustomTexture(circle.id, 'data:image/png;base64,iVBORw0KGgo=', 3);

    const updatedA = useStudioStore.getState().customElements[0];
    const updatedB = useStudioStore.getState().customElements[3];
    expect(updatedA.customTextureUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(updatedA.textureRepeat).toBe(3);
    expect(updatedB.customTextureUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(updatedB.textureRepeat).toBe(3);
  });

  it('supports Parallel Projection (Ortho), FOV, Radial Array, Sandbox Terrain, 3D Text, IFC 4 & Callouts', () => {
    // Camera projection & FOV
    expect(useStudioStore.getState().cameraProjection).toBe('perspective');
    useStudioStore.getState().toggleCameraProjection();
    expect(useStudioStore.getState().cameraProjection).toBe('orthographic');
    useStudioStore.getState().setCameraFov(60);
    expect(useStudioStore.getState().cameraFov).toBe(60);

    // Radial Array
    useStudioStore.getState().addPrimitiveShape('cylinder');
    useStudioStore.getState().radialArraySelectedElement(6, 1200, 360);
    expect(useStudioStore.getState().customElements.length).toBe(6);

    // BIM IFC 4 + 3D Callout
    const colId = useStudioStore.getState().customElements[0].id;
    useStudioStore.getState().setElementIfcClass(colId, 'IfcColumn');
    useStudioStore.getState().setElementCallout(colId, 'Pilar P1 · Concreto');
    expect(useStudioStore.getState().customElements[0].ifcClass).toBe('IfcColumn');
    expect(useStudioStore.getState().customElements[0].calloutNote).toBe('Pilar P1 · Concreto');

    // Sandbox Terrain + Sculpt Smoove
    useStudioStore.getState().addTerrainSandbox();
    const terrain = useStudioStore.getState().customElements.find((e) => e.shapeType === 'terrain');
    expect(terrain).toBeDefined();
    const centerBefore = terrain!.terrainHeightsMm![40];
    useStudioStore.getState().sculptTerrain(terrain!.id, 'hill', 300);
    const terrainAfter = useStudioStore.getState().customElements.find((e) => e.id === terrain!.id);
    expect(terrainAfter!.terrainHeightsMm![40]).toBeGreaterThan(centerBefore);

    // 3D Text Plaque
    useStudioStore.getState().addText3DElement('FORGEOS PRO');
    const txt = useStudioStore.getState().customElements.find((e) => e.shapeType === 'text3d');
    expect(txt?.textContent).toBe('FORGEOS PRO');
  });

  it('supports Lathe 3D Revolution (Follow Me) and Floorplan Underlay management', () => {
    useStudioStore.getState().addLatheShape('vase');
    useStudioStore.getState().addLatheShape('column');
    expect(useStudioStore.getState().customElements.length).toBe(2);
    expect(useStudioStore.getState().customElements[0].shapeType).toBe('lathe');
    expect(useStudioStore.getState().customElements[0].lathePreset).toBe('vase');
    expect(useStudioStore.getState().customElements[1].lathePreset).toBe('column');

    useStudioStore.getState().setFloorplanUnderlay({
      dataUrl: 'data:image/png;base64,abc',
      widthMm: 10000,
      depthMm: 8000,
      opacity: 0.65,
    });
    expect(useStudioStore.getState().floorplanUnderlay?.widthMm).toBe(10000);

    useStudioStore.getState().updateFloorplanUnderlay({ opacity: 0.4 });
    expect(useStudioStore.getState().floorplanUnderlay?.opacity).toBe(0.4);

    useStudioStore.getState().clearFloorplanUnderlay();
    expect(useStudioStore.getState().floorplanUnderlay).toBeNull();
  });

  it('supports Bevel/Fillet sync, Curved Arc Wall (A), Follow Me Sweep (U), Solid Tools Booleans & Duplicate Above (Shift+D)', () => {
    // Bevel/Fillet sync across Component instances
    useStudioStore.getState().addFreeformElement('box');
    const b1 = useStudioStore.getState().customElements[0];
    useStudioStore.getState().makeComponentFromSelected();
    useStudioStore.getState().instantiateComponent();
    useStudioStore.getState().setElementBevel(b1.id, 35);
    expect(useStudioStore.getState().customElements[0].bevelMm).toBe(35);
    expect(useStudioStore.getState().customElements[1].bevelMm).toBe(35);

    // Duplicate Above (Shift+D)
    useStudioStore.getState().setSelectedId(b1.id);
    useStudioStore.getState().duplicateAboveSelected();
    const stacked = useStudioStore.getState().customElements[2];
    expect(stacked.positionMm[1]).toBe(b1.positionMm[1] + b1.sizeMm[1]);

    // Curved Arc Wall (A)
    useStudioStore.getState().addArcDraftPoint([0, 0, 0]);
    useStudioStore.getState().addArcDraftPoint([3000, 0, 0]);
    useStudioStore.getState().commitArcWall([1500, 0, -800]);
    const arc = useStudioStore.getState().customElements.find((e) => e.shapeType === 'arc-wall');
    expect(arc).toBeDefined();
    expect(arc!.arcEndPointMm).toEqual([3000, 0]);

    // Follow Me Tube Sweep (U)
    useStudioStore.getState().addSweepPoint([0, 900, 0]);
    useStudioStore.getState().addSweepPoint([1000, 900, 500]);
    useStudioStore.getState().addSweepPoint([2000, 900, 0]);
    useStudioStore.getState().commitSweepTube(50);
    const tube = useStudioStore.getState().customElements.find((e) => e.shapeType === 'tube-sweep');
    expect(tube).toBeDefined();
    expect(tube!.tubeRadiusMm).toBe(50);

    // Solid Tools Boolean Union produces non-destructive csg-mesh with csgRecipe
    useStudioStore.getState().setSelectedId(b1.id);
    useStudioStore.getState().toggleSelectId(useStudioStore.getState().customElements[1].id, true);
    const ok = useStudioStore.getState().runBooleanOp('union');
    expect(ok).toBe(true);
    const csgEl = useStudioStore.getState().customElements.find((e) => e.shapeType === 'csg-mesh');
    expect(csgEl).toBeDefined();
    expect(csgEl?.csgRecipe?.op).toBe('union');
  });

  it('supports Real Single-Face Push/Pull (P) and Persistent Construction Guides / Protractor (T)', () => {
    useStudioStore.getState().addFreeformElement('box');
    const el = useStudioStore.getState().customElements[0];
    const origMinX = el.positionMm[0] - el.sizeMm[0] / 2;
    const origWidth = el.sizeMm[0];

    useStudioStore.getState().pushPullElementFace(el.id, 0, 1, 300);
    const pulled = useStudioStore.getState().customElements.find((e) => e.id === el.id)!;
    expect(pulled.sizeMm[0]).toBe(origWidth + 300);
    // Opposite (-X) face stays anchored & lastPushPullDeltaMm is stored for Double-Click Repeat!
    expect(pulled.positionMm[0] - pulled.sizeMm[0] / 2).toBe(origMinX);
    expect(useStudioStore.getState().lastPushPullDeltaMm).toBe(300);

    // Box Selection (setSelectedIds) & Client Presentation Mode
    useStudioStore.getState().addFreeformElement('box');
    const allIds = useStudioStore.getState().customElements.map((e) => e.id);
    useStudioStore.getState().setSelectedIds(allIds);
    expect(useStudioStore.getState().selectedIds).toEqual(allIds);
    useStudioStore.getState().setClientPresentationMode(true);
    expect(useStudioStore.getState().clientPresentationMode).toBe(true);
    useStudioStore.getState().setClientPresentationMode(false);

    // Construction Guides & Protractor
    useStudioStore.getState().addConstructionGuide([0, 0, 0], [2000, 0, 0], 'line', '2.00 m');
    useStudioStore.getState().addProtractorGuide([0, 0, 0], 45, 3000);
    expect(useStudioStore.getState().constructionGuides.length).toBe(2);
    expect(useStudioStore.getState().constructionGuides[1].kind).toBe('angle');
    expect(useStudioStore.getState().constructionGuides[1].label).toContain('45°');

    useStudioStore.getState().toggleGuidesVisibility();
    expect(useStudioStore.getState().showGuides).toBe(false);
    useStudioStore.getState().clearConstructionGuides();
    expect(useStudioStore.getState().constructionGuides.length).toBe(0);
  });

  it('supports Minecraft-style Builder Hotbar (1-9), Face Placement, Alt+Click Removal & Undo ghost-selection pruning', () => {
    useStudioStore.getState().setActiveBuilderSlot(4);
    expect(useStudioStore.getState().activeTool).toBe('place');
    expect(useStudioStore.getState().activeBuilderSlot).toBe(4);

    useStudioStore.getState().rotateBuilderGhost90();
    expect(useStudioStore.getState().builderRotationYRad).toBeCloseTo(Math.PI / 2, 5);

    const before = useStudioStore.getState().customElements.length;
    useStudioStore.getState().placeBuilderBlockAt([1000, 500, 1000]);
    expect(useStudioStore.getState().customElements.length).toBe(before + 1);
    const placed = useStudioStore.getState().customElements[before];
    expect(placed.material).toBe('oak-wood');

    // Select placed block, then Undo -> ghost selectedId must be pruned automatically!
    useStudioStore.getState().setSelectedId(placed.id);
    expect(useStudioStore.getState().selectedId).toBe(placed.id);
    useStudioStore.getState().undo();
    expect(useStudioStore.getState().selectedId).toBeNull();
    expect(useStudioStore.getState().selectedIds).toEqual([]);

    // Redo restores it, then Alt+Click removeElementById deletes cleanly with Undo support
    useStudioStore.getState().redo();
    expect(useStudioStore.getState().customElements.some((e) => e.id === placed.id)).toBe(true);
    useStudioStore.getState().removeElementById(placed.id);
    expect(useStudioStore.getState().customElements.some((e) => e.id === placed.id)).toBe(false);
  });

  it('supports Ctrl+A Select All, Bulk Multi-Delete, Clear All, Ctrl+C/V Multi-Copy/Paste & Catalog Ghost Placement', () => {
    useStudioStore.getState().clearAllElements();
    expect(useStudioStore.getState().parametricElements.length).toBe(0);
    expect(useStudioStore.getState().customElements.length).toBe(0);

    // Place a window via Catalog Ghost Placement -> must carry isOpeningCutter: true
    useStudioStore.getState().startCatalogPlacement('arch-window');
    expect(useStudioStore.getState().activeTool).toBe('place');
    expect(useStudioStore.getState().pendingCatalogPresetId).toBe('arch-window');
    useStudioStore.getState().placeBuilderBlockAt([0, 1600, 0]);
    expect(useStudioStore.getState().customElements[0].isOpeningCutter).toBe(true);

    // Add 2 more elements, Select All (Ctrl+A), Copy & Paste (Ctrl+C / Ctrl+V)
    useStudioStore.getState().addFreeformElement('box');
    useStudioStore.getState().addFreeformElement('box');
    const selectedCount = useStudioStore.getState().selectAllElements();
    expect(selectedCount).toBe(3);

    const copied = useStudioStore.getState().copySelectedElements();
    expect(copied).toBe(3);
    const pasted = useStudioStore.getState().pasteClipboardElements();
    expect(pasted).toBe(3);
    expect(useStudioStore.getState().customElements.length).toBe(6);

    // Bulk Delete removes ALL selected elements at once (not just 1!) and Undo restores all
    useStudioStore.getState().selectAllElements();
    useStudioStore.getState().deleteSelectedElement();
    expect(useStudioStore.getState().customElements.length).toBe(0);
    useStudioStore.getState().undo();
    expect(useStudioStore.getState().customElements.length).toBe(6);
  });

  it('supports Multi-Floor Workplane (2º Andar), Vertical Beams (Y Axis), Magnetic Move Snap & Editable Project Title', () => {
    useStudioStore.getState().clearAllElements();
    useStudioStore.getState().setProjectTitle('Casa Praia 2 Andares');
    expect(useStudioStore.getState().projectTitle).toBe('Casa Praia 2 Andares');

    // Set active drawing floor to 2nd Floor (2800mm) and draw a wall -> center Y must be 2800 + 1400 = 4200mm
    useStudioStore.getState().setWorkplaneYmm(2800);
    useStudioStore.getState().addDrawnWall([0, 2800, 0], [3000, 2800, 0]);
    const upperWall = useStudioStore.getState().customElements[0];
    expect(upperWall.positionMm[1]).toBe(4200);

    // Draw a vertical column along Y axis (ArrowUp)
    useStudioStore.getState().setWorkplaneYmm(0);
    useStudioStore.getState().addDrawnBeam([0, 0, 0], [0, 2400, 0]);
    const col = useStudioStore.getState().customElements[1];
    expect(col.sizeMm[1]).toBe(2400);
    expect(col.name).toContain('Pilar');

    // Set workplane directly from top of selected column
    useStudioStore.getState().setSelectedId(col.id);
    const topY = useStudioStore.getState().setWorkplaneFromSelectedTop();
    expect(topY).toBe(2400);
    expect(useStudioStore.getState().workplaneYmm).toBe(2400);

    // Magnetic snap toggle
    expect(useStudioStore.getState().magneticSnapEnabled).toBe(true);
    useStudioStore.getState().toggleMagneticSnap();
    expect(useStudioStore.getState().magneticSnapEnabled).toBe(false);
    useStudioStore.getState().toggleMagneticSnap();
  });

  it('supports True SketchUp Core v3.0: 3D Diagonal Beams, Vertical Wall Rectangles, Point-to-Point Move & Polygon Vertex Editing', () => {
    useStudioStore.getState().clearAllElements();
    useStudioStore.getState().setWorkplaneYmm(0);

    // 1. 3D Diagonal Beam (pitch + yaw)
    useStudioStore.getState().addDrawnBeam([0, 0, 0], [3000, 4000, 0]);
    const diag = useStudioStore.getState().customElements[0];
    expect(diag.sizeMm[0]).toBe(5000);
    expect(diag.positionMm).toEqual([1500, 2000, 0]);
    expect(diag.rotationRad[2]).toBeCloseTo(Math.atan2(4000, 3000), 4);

    // 2. Vertical Rectangle drawn on a ±Z wall face (planeNormal [0, 0, 1])
    useStudioStore.getState().addDrawnRectangle([0, 500, 600], [1200, 2000, 600], 180, [0, 0, 1]);
    const vertRect = useStudioStore.getState().customElements[1];
    expect(vertRect.sizeMm).toEqual([1200, 1500, 180]);
    expect(vertRect.positionMm[1]).toBe(1250);

    // 3. Point-to-Point Move (Corner A -> Corner B)
    useStudioStore.getState().addDrawnRectangle([0, 0, 0], [1000, 0, 1000], 200);
    const box = useStudioStore.getState().customElements[2];
    const origPos = [...box.positionMm];
    useStudioStore.getState().startPointMove(box.id, [0, 0, 0]);
    expect(useStudioStore.getState().pointMoveDraft).not.toBeNull();
    useStudioStore.getState().commitPointMove([500, 300, -200]);
    const moved = useStudioStore.getState().customElements.find((e) => e.id === box.id)!;
    expect(moved.positionMm).toEqual([origPos[0] + 500, origPos[1] + 300, origPos[2] - 200]);
    expect(useStudioStore.getState().pointMoveDraft).toBeNull();

    // 4. Polygon 3D Vertex Handle Update
    useStudioStore.getState().addPolygonVertex([0, 0]);
    useStudioStore.getState().addPolygonVertex([1000, 0]);
    useStudioStore.getState().addPolygonVertex([1000, 1000]);
    useStudioStore.getState().commitPolygonExtrude(300);
    const poly = useStudioStore.getState().customElements.find((e) => e.shapeType === 'polygon')!;
    useStudioStore.getState().updatePolygonVertex(poly.id, 1, [1500, 0]);
    const updatedPoly = useStudioStore.getState().customElements.find((e) => e.id === poly.id)!;
    expect(updatedPoly.polygonPointsMm?.[1]).toEqual([1500, 0]);
  });
});
