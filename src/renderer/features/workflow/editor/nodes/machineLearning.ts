import { BrainCircuit, Network } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const DEFAULT_ML_FEATURE_MEASUREMENTS = 'gamma_ray, bulk_density, neutron_porosity, deep_resistivity'

// Example placeholder only. Generic ML nodes are agnostic: Scope defines the
// required inputs. Empty means "use whatever the connected Scope resolves".

const sharedConfigFields: WorkflowNodeRegistration['configFields'] = [
  {
    key: 'featureMeasurements',
    label: 'Feature measurements',
    type: 'text',
    helpText: 'Comma-separated Oracle requirements. Use measurement names or mnemonics such as gamma_ray, RHOB, NPHI.',
    placeholder: DEFAULT_ML_FEATURE_MEASUREMENTS,
    required: false,
    defaultValue: '',
  },
  {
    key: 'standardize',
    label: 'Standardize features',
    type: 'toggle',
    helpText: 'Center and scale each feature before fitting.',
    placeholder: null,
    required: false,
    defaultValue: true,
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

export const PrincipalComponentAnalysisNode: WorkflowNodeRegistration = {
  type: 'ml_pca',
  displayName: 'Principal Component Analysis',
  description: 'Fits PCA over Oracle-selected feature curves and emits component curves plus a reusable model summary.',
  icon: BrainCircuit,
  category: 'Machine Learning',
  kind: 'compute',
  color: 'var(--color-info)',
  inputs: [{ id: 'scope', name: 'Feature scope', type: 'scope', required: true, multiple: false }],
  outputs: [
    { id: 'components', name: 'Component curves', type: 'curve_float', required: true, multiple: true },
    { id: 'model', name: 'PCA model', type: 'model', required: true, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Principal Component Analysis',
    // Intentionally empty: features come from the connected Scope, never assumed.
    featureMeasurements: '',
    nComponents: 2,
    standardize: true,
    missingPolicy: 'drop',
    depthTolerance: 0.01,
    curveName: 'PCA',
    writeEnabled: true,
  },
  configFields: [
    ...sharedConfigFields,
    {
      key: 'nComponents',
      label: 'Components',
      type: 'number',
      helpText: 'Number of principal component curves to emit.',
      placeholder: '2',
      required: true,
      defaultValue: 2,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    // Agnostic: Scope defines required inputs. Only specialized nodes
    // (vshale, Pickett, user nodes with explicit requirements) declare priors.
    requiredMeasurements: [],
    hintText: 'Scope resolves all feature curves used by PCA.',
  },
}

export const ClusterAnalysisNode: WorkflowNodeRegistration = {
  type: 'ml_cluster_analysis',
  displayName: 'Cluster Analysis',
  description: 'Clusters Oracle-selected feature curves and emits a cluster-label curve plus model summary.',
  icon: Network,
  category: 'Machine Learning',
  kind: 'compute',
  color: 'var(--color-accentColor)',
  inputs: [{ id: 'scope', name: 'Feature scope', type: 'scope', required: true, multiple: false }],
  outputs: [
    { id: 'clusters', name: 'Cluster curve', type: 'curve_float', required: true, multiple: false },
    { id: 'model', name: 'Cluster model', type: 'model', required: true, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Cluster Analysis',
    // Intentionally empty: features come from the connected Scope, never assumed.
    featureMeasurements: '',
    algorithm: 'kmeans',
    nClusters: 4,
    eps: 0.5,
    minSamples: 5,
    standardize: true,
    missingPolicy: 'drop',
    depthTolerance: 0.01,
    randomState: 42,
    curveName: 'CLUSTER',
    writeEnabled: true,
  },
  configFields: [
    ...sharedConfigFields,
    {
      key: 'algorithm',
      label: 'Algorithm',
      type: 'select',
      helpText: 'Clustering algorithm to fit over the feature matrix.',
      placeholder: null,
      required: true,
      defaultValue: 'kmeans',
      options: [
        { label: 'K-Means', value: 'kmeans' },
        { label: 'Gaussian mixture', value: 'gaussian_mixture' },
        { label: 'DBSCAN', value: 'dbscan' },
        { label: 'Agglomerative', value: 'agglomerative' },
      ],
    },
    { key: 'nClusters', label: 'Clusters', type: 'number', helpText: 'Cluster count for K-Means, Gaussian mixture, and agglomerative clustering.', placeholder: '4', required: false, defaultValue: 4 },
    { key: 'eps', label: 'DBSCAN eps', type: 'number', helpText: 'Neighborhood radius used by DBSCAN.', placeholder: '0.5', required: false, defaultValue: 0.5 },
    { key: 'minSamples', label: 'DBSCAN min samples', type: 'number', helpText: 'Minimum neighbor samples used by DBSCAN.', placeholder: '5', required: false, defaultValue: 5 },
    { key: 'randomState', label: 'Random seed', type: 'number', helpText: 'Seed used by stochastic algorithms.', placeholder: '42', required: false, defaultValue: 42 },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    // Agnostic: Scope defines required inputs. Only specialized nodes
    // (vshale, Pickett, user nodes with explicit requirements) declare priors.
    requiredMeasurements: [],
    hintText: 'Scope resolves all feature curves used by clustering.',
  },
}
