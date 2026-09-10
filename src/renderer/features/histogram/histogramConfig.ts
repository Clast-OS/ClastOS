import type { CrossplotDataset, CrossplotFilter } from '../crossplot/types';
import type { HistogramConfig, HistogramCurve } from './types';

function cloneCurve(curve: HistogramCurve | null): HistogramCurve | null {
  return curve ? { ...curve } : null;
}

function cloneDatasets(datasets: CrossplotDataset[] | undefined): CrossplotDataset[] {
  return (datasets ?? []).map((dataset) => ({ ...dataset }));
}

function cloneFilters(filters: CrossplotFilter[] | undefined): CrossplotFilter[] {
  return (filters ?? []).map((filter) => ({
    ...filter,
    clusterIds: filter.clusterIds ? [...filter.clusterIds] : undefined,
    conditions: filter.conditions?.map((condition) => ({ ...condition })),
    formationNames: filter.formationNames ? [...filter.formationNames] : undefined,
    wellIds: filter.wellIds ? [...filter.wellIds] : undefined,
  }));
}

export function createDefaultHistogramConfig(): HistogramConfig {
  return {
    curve: null,
    datasets: [],
    filters: [],
    intervalMode: 'full',
    zoneDatasetName: null,
    zoneNames: [],
    xMin: null,
    xMax: null,
    xLog: false,
    binCount: 50,
    normalize: 'count',
    groupMode: 'well',
    renderMode: 'bars',
  };
}

export function cloneHistogramConfig(config?: Partial<HistogramConfig>): HistogramConfig {
  return {
    ...createDefaultHistogramConfig(),
    ...config,
    curve: cloneCurve(config?.curve ?? null),
    datasets: cloneDatasets(config?.datasets),
    filters: cloneFilters(config?.filters),
    zoneNames: [...(config?.zoneNames ?? [])],
    userNodeEndpointMarkers: config?.userNodeEndpointMarkers?.map((marker) => ({ ...marker })),
    userNodeEndpointBinding: config?.userNodeEndpointBinding
      ? {
        ...config.userNodeEndpointBinding,
        params: { ...config.userNodeEndpointBinding.params },
        inputs: { ...config.userNodeEndpointBinding.inputs },
        outputConfig: { ...config.userNodeEndpointBinding.outputConfig },
        scopedRowKeys: [...(config.userNodeEndpointBinding.scopedRowKeys ?? [])],
      }
      : config?.userNodeEndpointBinding ?? null,
  };
}
