/**
 * ForgeOS — CAD Engine Public API
 * All geometry generation, 3D parametric kernels, real metal profiles,
 * 1D stock cut optimizer, material specs, and CAD exporters live here,
 * strictly decoupled from React.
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
  type MaterialSpec,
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
  DEFAULT_MODEL_CONFIG,
  buildParametricScene,
  computeElementMassKg,
  computeEngineeringSummary3D,
  type CadElement3D,
  type CadTemplateId,
  type SceneLayerId,
  type ParametricModelConfig,
  type EngineeringSummary3D,
} from './cad3d/parametricBuilder';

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
