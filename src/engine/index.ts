/**
 * ForgeOS — Universal CAD & Engineering Engine Public API
 * Pure geometry kernels, universal PBR materials, real metal profiles,
 * multi-domain parametric assemblies, 1D stock cut optimizer,
 * Forge Copilot Text-to-3D parser, and CAD exporters.
 */

export {
  seedParaGenes,
  gerarPecaSVG,
  calcularMetricas,
  CORES_PINTURA,
} from './parametric/svgGenerator';

export {
  CAD_MATERIALS,
  CAD_MATERIAL_LIST,
  MATERIAL_CATEGORIES,
  type MaterialSpec,
  type MaterialCategory,
} from './cad3d/materials';

export {
  METAL_PROFILES,
  METAL_PROFILE_LIST,
  computeProfileSectionAreaMm2,
  getProfile2DPolygonMm,
  type MetalProfileType,
  type MetalProfileSpec,
} from './cad3d/profiles';

export {
  SHOWROOM_TEMPLATES,
  type AssemblyCategory,
  type ShowroomTemplateSpec,
} from './cad3d/assemblies';

export {
  DEFAULT_MODEL_CONFIG,
  IFC_CLASS_LIST,
  buildParametricScene,
  computeElementMassKg,
  computeEngineeringSummary3D,
  inferIfcClass,
  type CadElement3D,
  type CadShapeType,
  type CadTemplateId,
  type ConstructionGuide3D,
  type CsgBooleanOp,
  type CsgRecipe3D,
  type IfcClassType,
  type LathePreset,
  type SceneLayerId,
  type ParametricModelConfig,
  type EngineeringSummary3D,
} from './cad3d/parametricBuilder';

export {
  NAMED_COLORS_PT,
  SURFACE_FINISHES,
  SURFACE_FINISH_LIST,
  normalizeColorQuery,
  resolveColorInput,
  searchNamedColors,
  type SurfaceFinish,
  type SurfaceFinishSpec,
  type NamedColor,
} from './cad3d/colorResolver';

export {
  exportElementsToStl,
  exportElementsToDxf,
  exportCutListCsv,
  computeMeasure3D,
} from './cad3d/exporters';

export {
  optimizeCutPlan,
  type CutPiece,
  type StockBarPlan,
  type ProfileCutGroup,
  type CutOptimizationReport,
  type CutOptimizerOptions,
} from './engineering/cutOptimizer';

export {
  parseCopilotPrompt,
  type CopilotAction,
} from './copilot/copilotParser';

export {
  DEFAULT_LOAD_CONFIG,
  MECHANICAL_PROPERTIES,
  computeMomentOfInertiaMm4,
  analyzeStructure,
  type StructuralStatus,
  type SupportCondition,
  type StructuralLoadConfig,
  type MechanicalProperties,
  type ElementStressResult,
  type StructuralReport,
} from './engineering/structuralAnalysis';

export {
  detectClashes3D,
  type ClashSeverity,
  type ClashItem,
  type ClashReport,
} from './engineering/clashDetection';

export {
  optimizeSheetNesting2D,
  type SheetPlacement2D,
  type SheetPlan2D,
  type SheetMaterialGroup,
  type SheetNestingReport,
} from './engineering/sheetNesting2D';

export { exportObject3DToGlb } from './cad3d/glbExporter';

export {
  ARCHITECTURAL_CATALOG,
  createCatalogElement,
  type CatalogItemCategory,
  type CatalogPresetId,
  type CatalogItemSpec,
} from './cad3d/architecturalCatalog';

export {
  getProceduralPbrTextures,
  type ProceduralPbrSet,
} from './cad3d/proceduralTextures';

export {
  elementsIntersect3D,
  cutOpeningInWall,
} from './cad3d/csgCutout';

export {
  snapPoint3D,
  snapPointFull3D,
  type AxisLock,
  type SnapKind,
  type SnapResult3D,
} from './cad3d/snapping';
export {
  computePointToPointPosition,
  getElement3DSnapTargets,
  type SnapTarget3D,
} from './cad3d/pointToPointMove';

export {
  DISPLAY_UNITS,
  mmToDisplay,
  displayToMm,
  formatLength,
  getUnitStep,
  parseMeasurementInput,
  type DisplayUnit,
} from './cad3d/units';

export {
  computeBimSummary,
  exportBimReportCsv,
  type BimRow,
  type BimSummary,
} from './engineering/bimReport';

export { exportElementsToObj } from './cad3d/objExporter';

export {
  encodeSceneToHash,
  decodeSceneFromHash,
  type SharedScenePayload,
} from './cad3d/shareCodec';

export {
  booleanSubtract3D,
  booleanIntersect3D,
  booleanUnion3D,
} from './cad3d/solidTools';

export { applyMetricBoxUVs, buildElementBufferGeometry } from './cad3d/meshCsgKernel';
export {
  BUILDER_HOTBAR_BLOCKS,
  computeFaceSnapPlacement,
  getRotatedFootprintMm,
  type BuilderBlockPreset,
} from './cad3d/facePlacement';
export { resolveLiveCutouts } from './cad3d/liveCutouts';
export {
  snapElementPositionToNeighbors,
  type MagneticSnapResult,
} from './cad3d/magneticAlign';

export {
  computeFacePushPullPatch,
  type FacePushPullResult,
} from './cad3d/facePushPull';
