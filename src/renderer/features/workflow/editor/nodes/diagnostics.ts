import { ShieldCheck, Trophy } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'
import { DEFAULT_ML_FEATURE_MEASUREMENTS } from './machineLearning'

// Generic nodes are agnostic: Scope defines the required inputs. Only
// specialized nodes (vshale, Pickett, user nodes with explicit requirements)
// declare hardcoded priors. Empty scopeHints keep the Scope panel driven by
// manual Scope requirements or per-node featureMeasurements config.

export const QcAuditNode: WorkflowNodeRegistration = {
  type: 'ml_qc_audit',
  displayName: 'Data QC Audit',
  description: 'Audits scoped curves for depth gaps, outliers, missing samples, constant values, and per-well feature coverage before training. Emits a QC report summary.',
  icon: ShieldCheck,
  category: 'QC',
  kind: 'utility',
  color: 'var(--color-warning)',
  inputs: [{ id: 'scope', name: 'Audit scope', type: 'scope', required: true, multiple: false }],
  outputs: [
    { id: 'summary', name: 'QC report', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Data QC Audit',
    targetMeasurement: '',
    // Intentionally empty: audited curves come from the connected Scope, never assumed.
    featureMeasurements: '',
    outlierSigmas: 4,
    depthGapFactor: 5,
  },
  configFields: [
    {
      key: 'targetMeasurement',
      label: 'Target measurement (optional)',
      type: 'text',
      helpText: 'Training target to include in the audit, such as DT. Empty audits only the feature curves.',
      placeholder: 'e.g. DT',
      required: false,
      defaultValue: '',
    },
    {
      key: 'featureMeasurements',
      label: 'Feature measurements',
      type: 'text',
      helpText: 'Comma-separated curves to audit, such as gamma_ray, RHOB, NPHI. Drives what the Scope node resolves.',
      placeholder: DEFAULT_ML_FEATURE_MEASUREMENTS,
      required: false,
      defaultValue: '',
    },
    {
      key: 'outlierSigmas',
      label: 'Outlier threshold (sigmas)',
      type: 'number',
      helpText: 'Values farther than this many standard deviations from the curve mean count as outliers.',
      placeholder: '4',
      required: false,
      defaultValue: 4,
    },
    {
      key: 'depthGapFactor',
      label: 'Depth gap factor',
      type: 'number',
      helpText: 'Depth steps larger than this multiple of the median step count as gaps.',
      placeholder: '5',
      required: false,
      defaultValue: 5,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    requiredMeasurements: [],
    hintText: 'Audits the curves the scope resolves: the feature suite plus the optional target you set here.',
  },
}

export const ModelBenchmarkNode: WorkflowNodeRegistration = {
  type: 'ml_model_benchmark',
  displayName: 'Model Benchmark',
  description: 'Trains each candidate algorithm with whole-well leave-one-well-out cross-validation and emits a ranked RMSE/R² comparison, so the Train node can be configured with the winner.',
  icon: Trophy,
  category: 'Machine Learning',
  kind: 'compute',
  color: '#2D1B4E',
  inputs: [{ id: 'scope', name: 'Benchmark scope', type: 'scope', required: true, multiple: false }],
  outputs: [
    { id: 'summary', name: 'Benchmark ranking', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Model Benchmark',
    targetMeasurement: '',
    // Intentionally empty: features come from the connected Scope, never assumed.
    featureMeasurements: '',
    algorithms: 'extratrees, random_forest',
    targetBounds: '',
    logFeatures: '',
    depthTolerance: 0.01,
    randomState: 42,
  },
  configFields: [
    {
      key: 'targetMeasurement',
      label: 'Target measurement',
      type: 'text',
      helpText: 'Measurement or mnemonic to predict, such as DT. Every scoped well must hold it.',
      placeholder: 'e.g. DT',
      required: true,
      defaultValue: '',
    },
    {
      key: 'featureMeasurements',
      label: 'Feature measurements',
      type: 'text',
      helpText: 'Comma-separated features, such as gamma_ray, RHOB, NPHI. Unresolvable features are skipped and reported.',
      placeholder: 'e.g. gamma_ray, bulk_density, neutron_porosity, deep_resistivity',
      required: false,
      defaultValue: '',
    },
    {
      key: 'algorithms',
      label: 'Algorithms',
      type: 'text',
      helpText: 'Comma-separated algorithms to score. Empty benchmarks extratrees and random_forest.',
      placeholder: 'e.g. extratrees, random_forest',
      required: false,
      defaultValue: 'extratrees, random_forest',
    },
    {
      key: 'targetBounds',
      label: 'Target bounds',
      type: 'text',
      helpText: 'Optional plausible range as min,max. Rows outside are dropped. Empty means no filtering.',
      placeholder: 'e.g. 40,200',
      required: false,
      defaultValue: '',
    },
    {
      key: 'logFeatures',
      label: 'Log-transformed features',
      type: 'text',
      helpText: 'Comma-separated features scored in log10 space, such as deep_resistivity. Empty means no transforms.',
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
    hintText: 'Scope the target and features across at least two wells so cross-validation can hold out whole wells.',
  },
}
