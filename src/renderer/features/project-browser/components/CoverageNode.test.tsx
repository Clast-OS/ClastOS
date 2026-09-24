// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import CoverageNode from './CoverageNode';
import { fetchBackendJson } from '../../../lib/backendClient';

vi.mock('../../../lib/backendClient', () => ({ fetchBackendJson: vi.fn() }));

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); });

const props = {
  wellId: 'well-1',
  wellName: 'Well 1',
  selectedNode: null,
  onOpenCoverage: () => {},
  onToggleNode: () => {},
} as const;

it('renders family rows after expanding', async () => {
  vi.mocked(fetchBackendJson).mockResolvedValue({
    wells: [{ well_id: 'well-1', well_name: 'Well 1', curve_count: 2, families: [
      { family: 'GR', curves: 1, depth_from: 1000, depth_to: 1002, valid: 5, total: 5, pct_valid: 100 },
      { family: 'DENSITY', curves: 1, depth_from: 1000, depth_to: 1002, valid: 4, total: 5, pct_valid: 80 },
    ] }],
  });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CoverageNode {...props} expandedNodes={{ 'coverage-well-1': true }} />));
  const text = host.textContent ?? '';
  expect(text).toContain('GR');
  expect(text).toContain('DENSITY');
  expect(text).toContain('2 families');
  expect(vi.mocked(fetchBackendJson)).toHaveBeenCalledWith('/project/coverage?well_id=well-1');
  await act(async () => root.unmount());
});

it('does not fetch while collapsed', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CoverageNode {...props} expandedNodes={{}} />));
  expect(host.textContent ?? '').toContain('Coverage');
  expect(vi.mocked(fetchBackendJson)).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

it('opens the coverage pane when the browser row is clicked', async () => {
  const onOpenCoverage = vi.fn();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<CoverageNode {...props} onOpenCoverage={onOpenCoverage} expandedNodes={{}} />));
  const row = host.querySelector('[title="Open data coverage pane"]');
  await act(async () => row?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(onOpenCoverage).toHaveBeenCalledWith('well-1', 'Well 1');
  await act(async () => root.unmount());
});
