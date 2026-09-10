import type { CrossplotConfig } from './types';

export const crossplotZoneSelection = (chart: CrossplotConfig) => (
  chart.intervalMode === 'zones' && chart.zoneDatasetName
    ? { zoneDatasetName: chart.zoneDatasetName, zoneNames: chart.zoneNames ?? [] }
    : { zoneDatasetName: null, zoneNames: [] as string[] }
);
