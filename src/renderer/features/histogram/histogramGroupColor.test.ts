import { expect, it } from 'vitest';

import { resolveHistogramGroupColor } from './histogramGroupColor';
import type { CrossplotDataset } from '../crossplot/types';
import type { HistogramGroup } from './types';

const datasets: CrossplotDataset[] = [
  { selectionId: 'well-1', wellId: 'well-1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#111111', visible: true },
  { selectionId: 'dataset-2', wellId: 'well-2', wellName: 'Well 2', datasetId: 'dataset-2', datasetName: 'Logs', color: '#222222', visible: true },
];

it('prefers the selected well color for well-group histograms', () => {
  const group: HistogramGroup = {
    group_id: 'well-1',
    label: 'Well 1',
    well_id: 'well-1',
    well_name: 'Well 1',
    dataset_id: 'resolved-dataset',
    curve: { curve_id: 'curve-1', curve_name: 'RHOB', unit: 'g/cc', resolved_via: 'curve_name' },
    color_assigned: '#abcdef',
    sample_count: 10,
  };

  expect(resolveHistogramGroupColor(group, datasets)).toBe('#111111');
});

it('uses the exact dataset color when the selection is dataset-scoped', () => {
  const group: HistogramGroup = {
    group_id: 'well-2',
    label: 'Well 2',
    well_id: 'well-2',
    well_name: 'Well 2',
    dataset_id: 'dataset-2',
    curve: { curve_id: 'curve-2', curve_name: 'RHOB', unit: 'g/cc', resolved_via: 'curve_name' },
    color_assigned: '#abcdef',
    sample_count: 8,
  };

  expect(resolveHistogramGroupColor(group, datasets)).toBe('#222222');
});

it('uses the first visible selection color for combined histograms', () => {
  const group: HistogramGroup = {
    group_id: 'combined',
    label: 'Combined',
    well_id: null,
    well_name: null,
    dataset_id: null,
    curve: { curve_id: 'curve-1', curve_name: 'RHOB', unit: 'g/cc', resolved_via: 'curve_name' },
    color_assigned: '#abcdef',
    sample_count: 18,
  };

  expect(resolveHistogramGroupColor(group, datasets)).toBe('#111111');
});
