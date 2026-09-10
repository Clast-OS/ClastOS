import { describe, expect, it, vi } from 'vitest';

import { createDatasetSlice } from './crossplotStore.datasetSlice';

const makeState = () => ({ charts: [{ chartId: 'chart-1', datasets: [] }], fetchData: vi.fn() });
const makeSlice = (initialState: any) => {
  const ref = { current: initialState };
  const slice = createDatasetSlice((updater) => { ref.current = { ...ref.current, ...(typeof updater === 'function' ? updater(ref.current as never) : updater) }; }, () => ref.current as never, {} as never);
  return { ref, slice };
};

describe('createDatasetSlice', () => {
  it('assigns distinct default colors to different wells', () => {
    const { ref, slice } = makeSlice(makeState());
    slice.addDataset('chart-1', { selectionId: 'a', wellId: 'w1', wellName: 'Well 1', datasetId: 'd1', datasetName: 'Raw', color: '', visible: true });
    slice.addDataset('chart-1', { selectionId: 'b', wellId: 'w2', wellName: 'Well 2', datasetId: 'd2', datasetName: 'Raw', color: '', visible: true });
    expect((ref.current.charts[0].datasets[0] as { color: string }).color).not.toBe((ref.current.charts[0].datasets[1] as { color: string }).color);
  });

  it('preserves an existing well color on empty-color updates', () => {
    const { ref, slice } = makeSlice({ ...makeState(), charts: [{ chartId: 'chart-1', datasets: [{ selectionId: 'a', wellId: 'w1', wellName: 'Well 1', datasetId: 'd1', datasetName: 'Raw', color: '#123456', visible: true }] }] });
    slice.addDataset('chart-1', { selectionId: 'a', wellId: 'w1', wellName: 'Well 1', datasetId: 'd1', datasetName: 'Raw', color: '', visible: true });
    expect((ref.current.charts[0].datasets[0] as { color: string }).color).toBe('#123456');
  });
});
