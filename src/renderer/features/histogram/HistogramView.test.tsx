// @vitest-environment jsdom
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import HistogramView from './HistogramView';
import { useHistogramStore } from './histogramStore';
import { createDefaultHistogramConfig } from './histogramConfig';
import { usePlotInstanceStore } from '../../stores/plotInstanceStore';
import { usePropertiesStore } from '../../stores/propertiesStore';
import type { HistogramConfig } from './types';

vi.mock('./components/HistogramArea', () => ({
  HistogramArea: () => <div data-testid="histogram-area" />,
}));

afterEach(() => {
  document.body.innerHTML = '';
  useHistogramStore.setState({ documents: {} });
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });
  usePropertiesStore.setState({ context: null });
});

it('histogram config restore and persist paths do not share nested references', async () => {
  const persistedConfig: HistogramConfig = {
    ...createDefaultHistogramConfig(),
    intervalMode: 'zones',
    zoneDatasetName: 'Reservoir Zones',
    zoneNames: ['A'],
  };

  usePlotInstanceStore.setState({
    hasHydrated: true,
    instances: {
      'hist-1': {
        documentId: 'hist-1',
        type: 'histogram',
        config: persistedConfig,
        mountedAt: 1,
      },
    },
  });

  render(<HistogramView documentId="hist-1" config={{}} onConfigChange={() => {}} />);

  await waitFor(() => {
    expect(useHistogramStore.getState().documents['hist-1']?.config.zoneNames).toEqual(['A']);
  });

  const restoredConfig = useHistogramStore.getState().documents['hist-1']?.config;
  const restoredPersisted = usePlotInstanceStore.getState().instances['hist-1']?.config as HistogramConfig;
  expect(restoredConfig?.zoneNames).not.toBe(restoredPersisted.zoneNames);

  await act(async () => {
    useHistogramStore.getState().updateConfig('hist-1', { zoneNames: ['B'] });
  });

  await waitFor(() => {
    expect((usePlotInstanceStore.getState().instances['hist-1']?.config as HistogramConfig).zoneNames).toEqual(['B']);
  });

  const syncedConfig = useHistogramStore.getState().documents['hist-1']?.config;
  const syncedPersisted = usePlotInstanceStore.getState().instances['hist-1']?.config as HistogramConfig;
  expect(syncedConfig?.zoneNames).not.toBe(syncedPersisted.zoneNames);
});

it('claims the properties context when the histogram tab becomes visible', async () => {
  usePropertiesStore.setState({ context: { type: 'well', wellId: 'well-1' } });

  render(<HistogramView documentId="hist-2" config={{}} onConfigChange={() => {}} isVisible />);

  await waitFor(() => {
    expect(usePropertiesStore.getState().context).toEqual({
      type: 'histogram_document',
      documentId: 'hist-2',
    });
  });
});

it('switches the properties dock back to histogram after external selection', async () => {
  const view = render(<HistogramView documentId="hist-3" config={{}} onConfigChange={() => {}} />);

  await waitFor(() => {
    expect(usePropertiesStore.getState().context).toEqual({
      type: 'histogram_document',
      documentId: 'hist-3',
    });
  });

  act(() => {
    usePropertiesStore.getState().setContext({ type: 'dataset', datasetId: 'dataset-1' });
  });

  expect(usePropertiesStore.getState().context).toEqual({
    type: 'dataset',
    datasetId: 'dataset-1',
  });

  act(() => {
    view.container.firstElementChild?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  });

  expect(usePropertiesStore.getState().context).toEqual({
    type: 'histogram_document',
    documentId: 'hist-3',
  });
});
