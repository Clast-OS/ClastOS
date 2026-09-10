import { describe, expect, it } from 'vitest';

import { selectedCrossplotIds } from './selectedCrossplotIds';

describe('selectedCrossplotIds', () => {
  it('preserves dataset scope when every selection is dataset-specific', () => {
    expect(selectedCrossplotIds([
      { datasetId: 'ds-1', wellId: 'well-1' },
      { datasetId: 'ds-2', wellId: 'well-2' },
    ])).toEqual({
      wellIds: ['well-1', 'well-2'],
      datasetIds: ['ds-1', 'ds-2'],
    });
  });

  it('drops shared dataset scope when any well selection targets all datasets', () => {
    expect(selectedCrossplotIds([
      { datasetId: null, wellId: 'well-1' },
      { datasetId: 'ds-2', wellId: 'well-2' },
    ])).toEqual({
      wellIds: ['well-1', 'well-2'],
      datasetIds: [],
    });
  });
});
