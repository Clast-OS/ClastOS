// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import CapillaryPressurePlot from './CapillaryPressurePlot';
import { usePlotInstanceStore } from '../../stores/plotInstanceStore';

vi.mock('../../lib/fetchBackend', () => ({ fetchBackend: vi.fn() }));

let mockPendingUpload: { name: string; contentB64: string } | null = null;
vi.mock('./uploadBridge', () => ({
  getPendingCapillaryUpload: () => mockPendingUpload,
  clearPendingCapillaryUpload: vi.fn(() => { mockPendingUpload = null; }),
  subscribePendingCapillaryUpload: () => () => {},
}));

afterEach(() => {
  vi.clearAllMocks();
  mockPendingUpload = null;
  usePlotInstanceStore.setState({ hasHydrated: false, instances: {} });
});

const okResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const micpResult = {
  temp_id: 'tmp-1',
  filename: 'sample.csv',
  parser_result: {
    file_type: 'csv',
    measurement_type: 'MICP',
    confidence: 0.9,
    warnings: [],
    samples: [{
      sample_name: 'PSSH1',
      depth_m: 776.0,
      raw_columns: ['Injection Pressure (psia)', 'Sw'],
      raw_rows: [['10', '0.8'], ['20', '0.6']],
      metadata: { 'Sample Depth, m': '776.00' },
      curve_points: [{ pc_psia: 10, sw_frac: 0.8 }, { pc_psia: 20, sw_frac: 0.6 }],
      row_count: 2,
    }],
  },
};

const centrifugeResult = {
  temp_id: 'tmp-2',
  filename: 'centrifuge_example.csv',
  parser_result: {
    file_type: 'csv',
    measurement_type: 'CENTRIFUGE',
    confidence: 0.95,
    warnings: [],
    samples: [{
      sample_name: 'C-1',
      depth_m: 100.0,
      raw_columns: ['Step', 'Pc (psi)', 'Sw (fraction)', 'Snw (fraction)', 'Pc corrected (psi)'],
      raw_rows: [
        ['1', '0.9', '0.977', '0.023', '0.9'],
        ['2', '3.6', '0.905', '0.095', '3.6'],
        ['3', '10.2', '0.62', '0.38', '10.2'],
      ],
      metadata: { 'Sample ID': 'C-1' },
      curve_points: [{ pc: 0.9, sw: 0.977 }, { pc: 3.6, sw: 0.905 }, { pc: 10.2, sw: 0.62 }],
      pc_col: 1,
      sw_col: 2,
      row_count: 3,
    }],
  },
};

it('renders analyze result and auto-maps columns from file picker', async () => {
  const { fetchBackend } = await import('../../lib/fetchBackend');
  vi.mocked(fetchBackend).mockImplementation(async () => okResponse(micpResult));

  render(<CapillaryPressurePlot documentId="cp-1" config={{}} onConfigChange={() => {}} />);

  const file = new File(['a,b\n1,2'], 'sample.csv', { type: 'text/csv' });
  const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(fileInput, { target: { files: [file] } });

  await waitFor(() => {
    expect(screen.getByText(/MICP/)).toBeTruthy();
  }, { timeout: 3000 });
  expect(screen.getByText(/PSSH1/)).toBeTruthy();
  expect((screen.getByLabelText('Pc column') as HTMLSelectElement).value).toBe('0');
  expect((screen.getByLabelText('Sw column') as HTMLSelectElement).value).toBe('1');
});

it('auto-maps centrifuge columns and plots points for a dropped file', async () => {
  const { fetchBackend } = await import('../../lib/fetchBackend');
  vi.mocked(fetchBackend).mockImplementation(async () => okResponse(centrifugeResult));

  mockPendingUpload = { name: 'centrifuge_example.csv', contentB64: 'abc' };
  render(<CapillaryPressurePlot documentId="cp-2" config={{}} onConfigChange={() => {}} />);

  await waitFor(() => {
    expect(screen.getByText(/CENTRIFUGE/)).toBeTruthy();
  }, { timeout: 3000 });

  expect((screen.getByLabelText('Pc column') as HTMLSelectElement).value).toBe('1');
  expect((screen.getByLabelText('Sw column') as HTMLSelectElement).value).toBe('2');
  expect(screen.getByText(/3 points/)).toBeTruthy();
  expect(document.querySelectorAll('svg circle').length).toBe(3);
});

const wellDatasetsResult = {
  well_id: 'w-1',
  datasets: [{
    dataset_id: 'd1',
    name: 'centrifuge_example.csv',
    measurement_type: 'CENTRIFUGE',
    samples: [{
      sample_id: 's1',
      sample_name: 'Berea Sandstone Plug C',
      depth_m: 762.0,
      porosity: 0.225,
      permeability_md: null,
      metadata: { Well: 'Example Well 1', _raw_columns: ['Step', 'Pc (psi)', 'Sw (fraction)'] },
      points: [
        { index: 0, pc: 0.9, sw: 0.977, raw: ['1', '0.9', '0.977'] },
        { index: 1, pc: 3.6, sw: 0.905, raw: ['2', '3.6', '0.905'] },
      ],
    }],
  }],
};

it('loads committed data for a well (dedicated visualizer mode)', async () => {
  const { fetchBackend } = await import('../../lib/fetchBackend');
  vi.mocked(fetchBackend).mockImplementation(async () => okResponse(wellDatasetsResult));

  render(<CapillaryPressurePlot documentId="cp-3" config={{ wellId: 'w-1', wellName: 'Example Well 1' }} onConfigChange={() => {}} />);

  await waitFor(() => {
    expect(screen.getByText(/Well: Example Well 1/)).toBeTruthy();
  }, { timeout: 3000 });

  expect(vi.mocked(fetchBackend)).toHaveBeenCalledWith('/capillary/wells/w-1/datasets');
  expect(screen.getByText(/Berea Sandstone Plug C/)).toBeTruthy();
  expect(screen.getByText(/1 dataset/)).toBeTruthy();
  expect((screen.getByLabelText('Pc column') as HTMLSelectElement).value).toBe('1');
  expect((screen.getByLabelText('Sw column') as HTMLSelectElement).value).toBe('2');
  expect(document.querySelectorAll('svg circle').length).toBe(2);
});

it('deletes the committed dataset via the well-mode control', async () => {
  const { fetchBackend } = await import('../../lib/fetchBackend');
  vi.mocked(fetchBackend).mockImplementation(async () => okResponse(wellDatasetsResult));
  const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

  render(<CapillaryPressurePlot documentId="cp-5" config={{ wellId: 'w-1', wellName: 'Example Well 1' }} onConfigChange={() => {}} />);

  await waitFor(() => {
    expect(screen.getByText(/Berea Sandstone Plug C/)).toBeTruthy();
  }, { timeout: 3000 });

  await act(async () => {
    fireEvent.click(screen.getByText('Delete dataset'));
  });

  await waitFor(() => {
    expect(vi.mocked(fetchBackend)).toHaveBeenCalledWith('/capillary/datasets/d1', { method: 'DELETE' });
  });

  confirmSpy.mockRestore();
});

it('loads well data when config arrives via the plot instance store (post-commit transition)', async () => {
  const { fetchBackend } = await import('../../lib/fetchBackend');
  vi.mocked(fetchBackend).mockImplementation(async () => okResponse(wellDatasetsResult));

  usePlotInstanceStore.setState({
    hasHydrated: true,
    instances: {
      'cp-4': { documentId: 'cp-4', type: 'capillary_pressure', config: {}, mountedAt: Date.now() },
    },
  });

  render(<CapillaryPressurePlot documentId="cp-4" config={{}} onConfigChange={() => {}} />);

  // initially no well selected
  expect(screen.queryByText(/Well: Example Well 1/)).toBeNull();

  await act(async () => {
    usePlotInstanceStore.getState().updateInstance('cp-4', { config: { wellId: 'w-1', wellName: 'Example Well 1' } });
  });

  await waitFor(() => {
    expect(screen.getByText(/Well: Example Well 1/)).toBeTruthy();
  }, { timeout: 3000 });
  expect(screen.getByText(/Berea Sandstone Plug C/)).toBeTruthy();
  expect(document.querySelectorAll('svg circle').length).toBe(2);
});
