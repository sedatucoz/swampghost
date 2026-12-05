/**
 * Re-export facade for the Global Swamp Deformation system.
 * Preserves all existing imports across the engine, renderer, morph, and tests
 * while routing every simulation step through `./globalSwampDeformation`.
 */
export {
  SWAMP_MESH_COLS,
  SWAMP_MESH_ROWS,
  SWAMP_DISPERSION_POOL_SIZE,
  SWAMP_MAX_PREPARED_FORCES,
  createGlobalSwampDeformation,
  stepGlobalSwampDeformation,
  sampleGlobalSwampDeformation,
  createSwampDeformationMesh,
  stepSwampDeformationMesh,
  sampleSwampMesh,
  emitSwampDispersionPulse,
  resetSwampDeformationMesh,
  triggerGlobalSwampDescent,
  sampleSwampMeshHorizonY,
  computeMeshHorizonNetVolume,
  computeMeshHorizonMaxCurvature,
  computeGlobalSwampColumnThickness,
  computeGlobalSwampAreaRatio,
} from './globalSwampDeformation';

export type {
  SwampDispersionPulse,
  SwampDeformationMesh,
  GlobalSwampDeformation,
  SwampMeshSample,
} from './globalSwampDeformation';
