// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import DatasetNode from './DatasetNode';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; });

it('lists stored waveform channels under the dataset when expanded', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const dataset = {
    id: 'dataset-1',
    name: '60B',
    dataset_type: 'dlis',
    curves: [],
    waveform_channels: [
      { channel_name: 'WFA3_MONO', shape: [5948, 13, 512], value_dtype: 'int16', n_levels: 5948 },
      { channel_name: 'FPAR', shape: [5948, 4], value_dtype: 'float32', n_levels: 5948 },
    ],
  };
  await act(async () => root.render(<DatasetNode dataset={dataset as never} well={{ well_id: 'well-1', well_name: 'Well 1', datasets: [] }} selectedNode={null} expandedNodes={{ 'dataset-dataset-1': true }} formationTops={{}} projectUnit="m" onDragStart={() => {}} onInspect={() => {}} onContextMenu={() => {}} onToggleNode={() => {}} onCurveDragStart={() => {}} onCurveInspect={() => {}} onSelectNode={() => {}} fetchFormationTops={() => {}} />));
  const texts = Array.from(host.querySelectorAll('span')).map((el) => el.textContent);
  expect(texts).toContain('WFA3_MONO');
  expect(texts).toContain('13×512');
  expect(texts).toContain('FPAR');
  expect(texts).toContain('4 samples');
  // The collapsed badge counts the same channels.
  expect(texts).toContain('2');
  await act(async () => root.unmount());
});

it('nests grouped curves under an expandable group row', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const dataset = {
    id: 'dataset-1',
    name: 'Sonic DB',
    dataset_type: 'dlis',
    curves: [
      { curve_id: 'c-gr', name: 'GR', curve_type: 'raw', point_count: 10 },
      { curve_id: 'c-stc', name: 'STC_P_R', curve_type: 'workflow', point_count: 8, curve_group: 'SONIC_LAB' },
    ],
  };
  const render = (expandedNodes: Record<string, boolean>) => act(async () => root.render(
    <DatasetNode dataset={dataset as never} well={{ well_id: 'well-1', well_name: 'Well 1', datasets: [] }} selectedNode={null} expandedNodes={expandedNodes} formationTops={{}} projectUnit="m" onDragStart={() => {}} onInspect={() => {}} onContextMenu={() => {}} onToggleNode={() => {}} onCurveDragStart={() => {}} onCurveInspect={() => {}} onSelectNode={() => {}} fetchFormationTops={() => {}} />,
  ));
  await render({ 'dataset-dataset-1': true });
  // The dataset is open: the ungrouped curve and the SONIC_LAB group row are
  // visible, but grouped curves stay hidden until the group is expanded.
  expect(host.textContent).toContain('GR');
  expect(host.textContent).toContain('SONIC_LAB');
  expect(host.textContent).not.toContain('STC_P_R');
  await render({ 'dataset-dataset-1': true, 'group-dataset-1-SONIC_LAB': true });
  expect(host.textContent).toContain('STC_P_R');
  await act(async () => root.unmount());
});

it('hides the waveform badge when no channels are stored', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const dataset = { id: 'dataset-1', name: 'Raw LAS', dataset_type: 'las', curves: [] };
  await act(async () => root.render(<DatasetNode dataset={dataset as never} well={{ well_id: 'well-1', well_name: 'Well 1', datasets: [] }} selectedNode={null} expandedNodes={{ 'dataset-dataset-1': true }} formationTops={{}} projectUnit="m" onDragStart={() => {}} onInspect={() => {}} onContextMenu={() => {}} onToggleNode={() => {}} onCurveDragStart={() => {}} onCurveInspect={() => {}} onSelectNode={() => {}} fetchFormationTops={() => {}} />));
  expect(host.textContent).not.toContain('2');
  await act(async () => root.unmount());
});

it('opens the zone context menu when a zonation row is right-clicked', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  let args: unknown[] | null = null;
  const onContextMenu = (...received: unknown[]) => { args = received; };
  const dataset = { id: 'dataset-1', name: 'Zonation', dataset_type: 'zonation', curves: [], zones: [{ id: 'zone-1', name: 'Zone A', top_md: 1000, base_md: 1100 }] };
  await act(async () => root.render(<DatasetNode dataset={dataset as never} well={{ well_id: 'well-1', well_name: 'Well 1', datasets: [] }} selectedNode={null} expandedNodes={{ 'dataset-dataset-1': true }} formationTops={{}} projectUnit="m" onDragStart={() => {}} onInspect={() => {}} onContextMenu={onContextMenu as never} onToggleNode={() => {}} onCurveDragStart={() => {}} onCurveInspect={() => {}} onSelectNode={() => {}} fetchFormationTops={() => {}} />));
  const zoneLabel = Array.from(host.querySelectorAll('span')).find((el) => el.textContent === 'Zone A');
  await act(async () => zoneLabel?.parentElement?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 12, clientY: 34 })));
  expect(args?.[1]).toBe('zone');
  expect(args?.[2]).toEqual({ id: 'zone-1', name: 'Zone A', top_md: 1000, base_md: 1100, datasetId: 'dataset-1' });
  expect(args?.[3]).toBe('zone|dataset-1|zone-1');
  await act(async () => root.unmount());
});
