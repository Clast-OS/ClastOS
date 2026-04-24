// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import DatasetNode from './DatasetNode';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; });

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
