import { Cpu, TrendingUp } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'
export const EXAMPLE_REGRESSOR_FEATURES = 'gamma_ray, bulk_density, neutron_porosity, deep_resistivity'

// [INNOVATION] Train/predict share one scope-driven feature contract instead of a
// separate Feature Builder node.
// Rationale: fewer boxes for the core prediction loop; the model bundle carries
// its own feature list so Predict stays in sync with Train without rewiring.
// Flag: Review requested — ProductBible D-122
// Alternative: the Product Bible 17.5 taxonomy (standalone Feature Builder node
// feeding Trainer/Applier) — still available later without breaking these ports.

const sharedFeatureFields: WorkflowNodeRegistration['configFields'] = [
  {
    key: 'featureMeasurements',
    label: 'Feature measurements',
    type: 'text',
    helpText: 'Comma-separated Oracle requirements. Use measurement names or mnemonics such as gamma_ray, RHOB, NPHI.',
    placeholder: EXAMPLE_REGRESSOR_FEATURES,
    required: false,
    defaultValue: '',
  },
  {
    key: 'depthTolerance',
    label: 'Depth tolerance',
    type: 'number',
    helpText: 'Nearest-depth tolerance in project depth units for aligning feature curves.',
    placeholder: '0.01',
    required: true,
    defaultValue: 0.01,
  },
]

export const TrainRegressorNode: WorkflowNodeRegistration = {
  type: 'ml_train_regressor',
  displayName: 'Train Regressor',
  description: 'Trains a tree regressor on scoped feature curves to predict a target curve. Inherits blind wells from the QC split plan and the best algorithm from a wired Benchmark node; split lineage is recorded in the model bundle.',
  icon: Cpu,
  category: 'Machine Learning',
  kind: 'compute',
  color: '#2D1B4E',
  inputs: [
    { id: 'scope', name: 'Training scope (clean_scope from QC)', type: 'scope', required: true, multiple: false },
    { id: 'benchmark', name: 'Benchmark ranking (optional)', type: 'run_summary', required: false, multiple: false },
  ],
  outputs: [
    { id: 'model', name: 'Trained model', type: 'model', required: true, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Train Regressor',
    targetMeasurement: '',
    // Intentionally empty: features are picked in the Training selection panel
    // from the connected Scope ("Use scope curves"), never assumed. Stale
    // defaults here used to demand curves nobody selected.
    featureMeasurements: '',
    algorithm: '',
    wellIndicators: false,
    blindWellIds: '',
    blindWellSource: 'qc_split_plan',
    targetBounds: '',
    logFeatures: '',
    depthTolerance: 0.01,
    randomState: 42,
    quantile: '',
  },
  configFields: [
    // Target, features, and blind wells are owned by TrainRegressorPropertiesPanel
    // (oracle-style pickers fed by the connected Scope node), not free text.
    {
      key: 'algorithm',
      label: 'Algorithm',
      type: 'select',
      helpText: 'Regressor to fit, grouped by family: Linear & Regularized, Tree-Based & Gradient Boosting, Non-Parametric & Probabilistic, Physics Prior & Neural, and Deep Learning (torch). Empty inherits best_algorithm from a wired Benchmark node; the Benchmark ranking is computed on train wells only. The three legacy HistGradientBoosting quantile variants (P10/P50/P90) were consolidated into HGB with a quantile parameter — saved models trained under them keep working. Gardner is a calibrated power-law sonic prior and needs a density feature. CatBoost consumes well identity natively, so per-well baselines add nothing for it.',
      placeholder: null,
      required: false,
      defaultValue: '',
      options: [
        { label: 'Inherit from Benchmark (recommended)', value: '' },
        // --- Linear & Regularized -------------------------------------
        { label: '── Linear & Regularized ──', value: '__group_linear', disabled: true },
        { label: 'OLS (unregularized baseline)', value: 'ols' },
        { label: 'Ridge (linear)', value: 'ridge' },
        { label: 'ElasticNet (CV)', value: 'elasticnet' },
        { label: 'Huber (robust linear)', value: 'huber' },
        { label: 'Bayesian Ridge', value: 'bayesian_ridge' },
        // --- Tree-Based & Gradient Boosting ---------------------------
        { label: '── Tree-Based & Gradient Boosting ──', value: '__group_trees', disabled: true },
        { label: 'ExtraTrees', value: 'extratrees' },
        { label: 'Random Forest', value: 'random_forest' },
        { label: 'HistGradientBoosting', value: 'hgb' },
        { label: 'XGBoost', value: 'xgboost' },
        { label: 'CatBoost', value: 'catboost' },
        // --- Non-Parametric & Probabilistic ---------------------------
        { label: '── Non-Parametric & Probabilistic ──', value: '__group_probabilistic', disabled: true },
        { label: 'K-Nearest Neighbors', value: 'knn' },
        { label: 'Support Vector Regressor (RBF)', value: 'svr' },
        { label: 'Gaussian Process (uncertainty)', value: 'gaussian_process' },
        // --- Physics Prior & Neural -----------------------------------
        { label: '── Physics Prior & Neural ──', value: '__group_physics', disabled: true },
        { label: 'Gardner prior (calibrated)', value: 'gardner' },
        { label: 'MLP Regressor (neural)', value: 'mlp' },
        // --- Deep Learning (torch) -------------------------------------
        { label: '── Deep Learning (torch) ──', value: '__group_deep', disabled: true },
        { label: '1D CNN (depth-window convolution)', value: 'cnn1d' },
        { label: 'LSTM (sequence)', value: 'lstm' },
        { label: 'GRU (sequence)', value: 'gru' },
      ],
    },
    {
      key: 'quantile',
      label: 'Quantile (boosting)',
      type: 'select',
      helpText: 'For HistGradientBoosting: empty fits squared error; 0.1/0.5/0.9 fit pinball quantiles (P10/median/P90) for uncertainty bands. Replaces the legacy P10/P50/P90 algorithm variants, which keep working for saved models.',
      placeholder: null,
      required: false,
      defaultValue: '',
      visibleWhen: { key: 'algorithm', equals: 'hgb' },
      options: [
        { label: 'Squared error (point fit)', value: '' },
        { label: 'P10 (quantile 0.1)', value: '0.1' },
        { label: 'P50 (median)', value: '0.5' },
        { label: 'P90 (quantile 0.9)', value: '0.9' },
      ],
    },
    {
      key: 'wellIndicators',
      label: 'Per-well baselines',
      type: 'toggle',
      helpText: 'Append one-hot well columns after the curve features so linear models learn one shared slope plus one baseline per well instead of averaging contradictory wells. Off by default.',
      placeholder: null,
      required: false,
      defaultValue: false,
    },
    {
      key: 'blindWellIds',
      label: 'Blind wells (advanced)',
      type: 'text',
      helpText: 'Manual override for the Training selection panel. Empty inherits the QC split plan\'s blind wells automatically.',
      placeholder: 'e.g. B-1',
      required: false,
      defaultValue: '',
    },
    {
      key: 'targetBounds',
      label: 'Target bounds',
      type: 'text',
      helpText: 'Optional plausible range as min,max. Training rows outside are dropped. Empty means no filtering.',
      placeholder: 'e.g. 40,200',
      required: false,
      defaultValue: '',
    },
    {
      key: 'logFeatures',
      label: 'Log-transformed features',
      type: 'text',
      helpText: 'Comma-separated features trained in log10 space, such as deep_resistivity. Empty means no transforms.',
      placeholder: 'e.g. deep_resistivity',
      required: false,
      defaultValue: '',
    },
    {
      key: 'depthTolerance',
      label: 'Depth tolerance',
      type: 'number',
      helpText: 'Nearest-depth tolerance in project depth units for aligning feature curves.',
      placeholder: '0.01',
      required: true,
      defaultValue: 0.01,
    },
    {
      key: 'randomState',
      label: 'Random seed',
      type: 'number',
      helpText: 'Seed used by stochastic algorithms.',
      placeholder: '42',
      required: false,
      defaultValue: 42,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    requiredMeasurements: [],
    hintText: 'Wire the QC Audit\'s clean_scope here: Train inherits blind wells from its split plan and the winning algorithm from a wired Benchmark node.',
  },
}

export const PredictRegressorNode: WorkflowNodeRegistration = {
  type: 'ml_predict',
  displayName: 'Predict with Model',
  description: 'Applies a trained regressor model to scoped feature curves and writes versioned prediction curves. Never trains.',
  icon: TrendingUp,
  category: 'Machine Learning',
  kind: 'compute',
  color: '#2D1B4E',
  inputs: [
    { id: 'scope', name: 'Prediction scope', type: 'scope', required: true, multiple: false },
    { id: 'model', name: 'Trained model', type: 'model', required: true, multiple: false },
  ],
  outputs: [
    { id: 'result', name: 'Prediction curve', type: 'curve_float', required: true, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Predict with Model',
    modelSource: 'wire',
    savedModelId: '',
    predictWellIds: '',
    featureMeasurements: '',
    missingPolicy: 'drop',
    depthTolerance: 0.01,
    curveName: '',
    writeEnabled: true,
  },
  configFields: [
    {
      ...sharedFeatureFields[0],
      helpText: 'Must match the Train node features the model was built with. The model bundle carries its own feature list and wins on mismatch.',
    },
    {
      key: 'missingPolicy',
      label: 'Missing values',
      type: 'select',
      helpText: 'Drop rows with missing feature samples, or fill each feature from its mean.',
      placeholder: null,
      required: true,
      defaultValue: 'drop',
      options: [
        { label: 'Drop incomplete rows', value: 'drop' },
        { label: 'Fill with feature mean', value: 'mean' },
      ],
    },
    sharedFeatureFields[1],
    {
      key: 'curveName',
      label: 'Output curve name',
      type: 'text',
      helpText: 'Empty names the curve <TARGET>_PRED from the model bundle.',
      placeholder: '<TARGET>_PRED',
      required: false,
      defaultValue: '',
    },
    {
      key: 'writeEnabled',
      label: 'Write prediction curves',
      type: 'toggle',
      helpText: 'Off returns predictions without writing to the project database.',
      placeholder: null,
      required: false,
      defaultValue: true,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    requiredMeasurements: [],
    hintText: 'Scope resolves the feature curves the model predicts from.',
  },
}
