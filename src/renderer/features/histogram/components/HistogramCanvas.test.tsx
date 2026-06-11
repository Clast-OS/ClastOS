// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { useHistogramStore } from '../histogramStore';
import { HistogramCanvas } from './HistogramCanvas';
import type { HistogramConfig, HistogramData } from '../types';

const markerCommits: Array<unknown> = [];
const markerSyncs: Array<unknown> = [];

vi.mock('../../user-nodes/userNodeHistogram', () => ({
  commitUserNodeHistogramMarkers: async (config: unknown) => {
    markerCommits.push(config);
  },
  syncUserNodeHistogramEndpointParams: (config: unknown) => {
    markerSyncs.push(config);
    return {};
  },
}));

const config: HistogramConfig = {
  curve: { curveId: 'curve-1', curveName: 'RHOB' },
  datasets: [{ selectionId: 'well:1', wellId: 'well-1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#10B981', visible: true }],
  filters: [],
  intervalMode: 'full',
  zoneDatasetName: null,
  zoneNames: [],
  xMin: 1.22,
  xMax: 2.83,
  xLog: false,
  binCount: 50,
  normalize: 'count',
  groupMode: 'combined',
  renderMode: 'bars',
};

const data: HistogramData = {
  groups: [{
    group_id: 'well-1',
    label: 'L05-06',
    well_id: 'well-1',
    well_name: 'Well 1',
    dataset_id: null,
    curve: { curve_id: 'curve-1', curve_name: 'RHOB', unit: 'g/cc', resolved_via: 'curve_name' },
    color_assigned: '#10B981',
    sample_count: 10,
  }],
  bins: [
    { bin_start: 1.22, bin_end: 1.54, total_count: 1, total_value: 1, groups: { 'well-1': { count: 1, value: 1 } } },
    { bin_start: 1.54, bin_end: 1.86, total_count: 2, total_value: 2, groups: { 'well-1': { count: 2, value: 2 } } },
    { bin_start: 1.86, bin_end: 2.18, total_count: 3, total_value: 3, groups: { 'well-1': { count: 3, value: 3 } } },
    { bin_start: 2.18, bin_end: 2.5, total_count: 2, total_value: 2, groups: { 'well-1': { count: 2, value: 2 } } },
    { bin_start: 2.5, bin_end: 2.83, total_count: 1, total_value: 1, groups: { 'well-1': { count: 1, value: 1 } } },
  ],
  stats: {
    total_points: 9,
    visible_points: 9,
    filtered_points: 0,
    min: 1.22,
    max: 2.83,
    mean: 2.03,
    p10: 1.3,
    p50: 2.03,
    p90: 2.7,
    depth_range: { min: 1000, max: 1100 },
  },
  ambiguous_matches: [],
  x_range: { min: 1.22, max: 2.83 },
  domain_x_range: { min: 1.22, max: 2.83 },
  depth_range: { min: 1000, max: 1100 },
};

afterEach(() => {
  document.body.innerHTML = '';
  markerCommits.length = 0;
  markerSyncs.length = 0;
  useHistogramStore.setState({ documents: {} });
});

it('renders a single set of x-axis endpoint labels so the footer does not duplicate them', () => {
  useHistogramStore.setState({
    documents: {
      'hist-1': {
        config,
        data,
        loading: false,
        error: null,
      },
    },
  });

  render(<HistogramCanvas documentId="hist-1" />);

  expect(screen.getAllByText('1.22').length).toBe(1);
  expect(screen.getAllByText('2.83').length).toBe(1);
  expect(screen.getByText('RHOB')).toBeTruthy();
});

it('uses the selected histogram dataset color for rendered groups', () => {
  useHistogramStore.setState({
    documents: {
      'hist-2': {
        config: {
          ...config,
          datasets: [{ ...config.datasets[0], color: '#FF00AA' }],
        },
        data: {
          ...data,
          groups: [{ ...data.groups[0], color_assigned: '#10B981' }],
        },
        loading: false,
        error: null,
      },
    },
  });

  const view = render(<HistogramCanvas documentId="hist-2" />);
  const rects = Array.from(view.container.querySelectorAll('rect'));
  expect(rects.some((rect) => rect.getAttribute('fill') === '#FF00AA')).toBe(true);
});

it('creates a draggable x-window when zooming the histogram with the wheel', () => {
  useHistogramStore.setState({
    documents: {
      'hist-3': {
        config: {
          ...config,
          xMin: null,
          xMax: null,
        },
        data: {
          ...data,
          x_range: { min: 1.22, max: 2.83 },
          domain_x_range: { min: 1.22, max: 2.83 },
        },
        loading: false,
        error: null,
      },
    },
  });

  const view = render(<HistogramCanvas documentId="hist-3" />);
  const svg = view.container.querySelector('svg');
  if (!svg) throw new Error('Expected histogram SVG to render');
  Object.defineProperty(svg, 'getBoundingClientRect', {
    value: () => ({ left: 0, top: 0, width: 1100, height: 620 }),
    configurable: true,
  });

  act(() => {
    svg.dispatchEvent(new WheelEvent('wheel', { bubbles: true, clientX: 550, clientY: 300, deltaY: -100 }));
  });

  const nextConfig = useHistogramStore.getState().documents['hist-3']?.config;
  expect(nextConfig?.xMin).not.toBe(null);
  expect(nextConfig?.xMax).not.toBe(null);
});

it('renders line mode without histogram bars', () => {
  useHistogramStore.setState({
    documents: {
      'hist-4': {
        config: {
          ...config,
          renderMode: 'line',
        },
        data,
        loading: false,
        error: null,
      },
    },
  });

  const view = render(<HistogramCanvas documentId="hist-4" />);
  expect(view.container.querySelectorAll('path').length > 0).toBe(true);
  const coloredRects = Array.from(view.container.querySelectorAll('rect'))
    .filter((rect) => rect.getAttribute('fill') === '#10B981');
  expect(coloredRects.length).toBe(0);
});

it('lets user-node endpoint markers drag on the histogram and commits the updated config', async () => {
  useHistogramStore.setState({
    documents: {
      'hist-5': {
        config: {
          ...config,
          xMin: -100,
          xMax: 50,
          userNodeEndpointMarkers: [{
            id: 'sp:clean',
            label: 'SP clean zone',
            paramId: 'sp_clean',
            sourceId: 'sp_clean_source',
            manualId: 'sp_clean_manual',
            value: -50,
            color: '#06B6D4',
          }],
          userNodeEndpointBinding: {
            mode: 'scoped',
            nodeId: 'sp_user',
            params: {},
            inputs: {},
            scope: null,
            outputConfig: {},
            curveName: 'VSH_SP',
            writeEnabled: true,
            workflowId: 'workflow-1',
            workflowNodeId: 'node-1',
            scopedRowKeys: ['well-1:full'],
          },
        },
        data: {
          ...data,
          x_range: { min: -100, max: 50 },
          domain_x_range: { min: -100, max: 50 },
        },
        loading: false,
        error: null,
      },
    },
  });

  const view = render(<HistogramCanvas documentId="hist-5" />);
  const svg = view.container.querySelector('svg');
  const marker = screen.getByText('SP clean zone').closest('g');
  if (!svg || !marker) throw new Error('Expected histogram marker to render');
  Object.defineProperty(svg, 'getBoundingClientRect', {
    value: () => ({ left: 0, top: 0, width: 1100, height: 620 }),
    configurable: true,
  });
  Object.assign(marker, {
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
  });

  await act(async () => {
    marker.dispatchEvent(pointerEvent('pointerdown', 1, 550));
    marker.dispatchEvent(pointerEvent('pointermove', 1, 880));
    marker.dispatchEvent(pointerEvent('pointerup', 1, 880));
    await Promise.resolve();
  });

  const nextConfig = useHistogramStore.getState().documents['hist-5']?.config;
  expect((nextConfig?.userNodeEndpointMarkers?.[0]?.value ?? -50) > -50).toBe(true);
  expect(markerSyncs.length).toBe(1);
  expect(markerCommits.length).toBe(1);
});

function pointerEvent(type: string, pointerId: number, clientX: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 300 }) as PointerEvent;
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  return event;
}
