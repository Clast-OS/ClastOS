// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import CapillaryPressureNode from './CapillaryPressureNode';
import { fetchBackendJson } from '../../../lib/backendClient';

vi.mock('../../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }));

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); });

const props = {
  wellId: 'well-1',
  wellName: 'Well 1',
  selectedNode: null,
  onOpenCapillary: () => {},
  onToggleNode: () => {},
} as const;

it('renders dataset rows after expanding', async () => {
  vi.mocked(fetchBackendJson).mockResolvedValue({
    well_id: 'well-1',
    datasets: [
      { dataset_id: 'd1', name: 'centrifuge_example.csv', measurement_type: 'CENTRIFUGE', sample_count: 1 },
      { dataset_id: 'd2', name: 'porous_plate_example.csv', measurement_type: 'POROUS_PLATE', sample_count: 2 },
    ],
  });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CapillaryPressureNode {...props} expandedNodes={{ 'capillary-well-1': true }} />));
  const text = host.textContent ?? '';
  expect(text).toContain('CENTRIFUGE');
  expect(text).toContain('POROUS_PLATE');
  expect(text).toContain('2 datasets · 3 samples');
  expect(vi.mocked(fetchBackendJson)).toHaveBeenCalledWith('/capillary/wells/well-1/summary');
  await act(async () => root.unmount());
});

it('does not fetch while collapsed', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CapillaryPressureNode {...props} expandedNodes={{}} />));
  expect(host.textContent ?? '').toContain('Capillary Pressure');
  expect(vi.mocked(fetchBackendJson)).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

it('shows an empty state when the well has no capillary pressure data', async () => {
  vi.mocked(fetchBackendJson).mockResolvedValue({ well_id: 'well-1', datasets: [] });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CapillaryPressureNode {...props} expandedNodes={{ 'capillary-well-1': true }} />));
  expect(host.textContent ?? '').toContain('No capillary pressure data.');
  await act(async () => root.unmount());
});

it('opens the capillary pressure visualizer when the browser row is clicked', async () => {
  const onOpenCapillary = vi.fn();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CapillaryPressureNode {...props} onOpenCapillary={onOpenCapillary} expandedNodes={{}} />));
  const row = host.querySelector('[title="Open capillary pressure visualizer"]');
  await act(async () => row?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(onOpenCapillary).toHaveBeenCalledWith('well-1', 'Well 1');
  await act(async () => root.unmount());
});
