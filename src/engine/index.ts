/**
 * ForgeOS — CAD Engine Public API
 * All geometry generation, 3D parametric kernels, structural estimation,
 * material specs, and CAD exporters live here, strictly decoupled from React.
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
  exportCutListCsv,
  computeMeasure3D,
} from './cad3d/exporters';
