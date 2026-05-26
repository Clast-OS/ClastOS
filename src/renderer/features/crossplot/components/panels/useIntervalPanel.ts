import { useEffect, useMemo } from 'react';

import { useProjectStore } from '../../../../shared/stores/projectStore';
import { useCrossplotStore } from '../../crossplotStore';
import type { CrossplotConfig, CrossplotIntervalMode } from '../../types';

export function useIntervalPanel(activeChartId: string, chart: CrossplotConfig) {
  const wells = useProjectStore((s) => s.wells ?? []);
  const updateChart = useCrossplotStore((s) => s.updateChart);
  const fetchData = useCrossplotStore((s) => s.fetchData);
  const datasetNames = useMemo(() => new Set(chart.datasets.map((dataset) => dataset.wellId)), [chart.datasets]);
  const zoneDatasets = useMemo(() => wells.flatMap((well) => (
    datasetNames.has(well.well_id)
      ? well.datasets.filter((dataset) => dataset.dataset_type === 'zonation')
      : []
  )).reduce((map, dataset) => {
    const names = map.get(dataset.name) ?? new Set<string>();
    (dataset.zones ?? []).forEach((zone) => zone.name && names.add(zone.name));
    map.set(dataset.name, names);
    return map;
  }, new Map<string, Set<string>>()), [datasetNames, wells]);
  const datasetOptions = [...zoneDatasets.keys()].sort((a, b) => a.localeCompare(b));
  const activeDatasetName = chart.zoneDatasetName ?? datasetOptions[0] ?? '';
  const zoneOptions = [...(zoneDatasets.get(activeDatasetName) ?? new Set<string>())].sort((a, b) => a.localeCompare(b));
  const sync = (updates: Partial<CrossplotConfig>) => {
    updateChart(activeChartId, updates);
    void fetchData(activeChartId, { silent: true });
  };

  useEffect(() => {
    if ((chart.intervalMode ?? 'full') !== 'zones') return;
    if (datasetOptions.length === 0 && chart.zoneDatasetName === null) return;
    if (datasetOptions.length > 0 && datasetOptions.includes(activeDatasetName)) return;
    sync({ zoneDatasetName: datasetOptions[0] ?? null, zoneNames: [] });
  }, [activeChartId, activeDatasetName, chart.intervalMode, chart.zoneDatasetName, datasetOptions, fetchData, updateChart]);

  useEffect(() => {
    const nextZoneNames = (chart.zoneNames ?? []).filter((name) => zoneOptions.includes(name));
    if (nextZoneNames.length === (chart.zoneNames ?? []).length) return;
    sync({ zoneNames: nextZoneNames });
  }, [activeChartId, chart.zoneNames, fetchData, updateChart, zoneOptions]);

  return {
    datasetOptions,
    hasZoneDatasets: datasetOptions.length > 0,
    mode: (chart.intervalMode ?? 'full') as CrossplotIntervalMode,
    zoneDatasetName: activeDatasetName,
    zoneNames: chart.zoneNames ?? [],
    zoneOptions,
    setMode: (mode: CrossplotIntervalMode) => mode === 'zones'
      ? sync({ intervalMode: mode, zoneDatasetName: activeDatasetName || null, zoneNames: chart.zoneNames ?? [] })
      : sync({ intervalMode: mode }),
    setZoneDatasetName: (zoneDatasetName: string) => sync({ intervalMode: 'zones', zoneDatasetName, zoneNames: [] }),
    setZoneNames: (zoneNames: string[]) => sync({ intervalMode: 'zones', zoneDatasetName: activeDatasetName || null, zoneNames }),
  };
}
