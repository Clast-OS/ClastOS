// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { InspectResult, JobStatus, SectionResult, WaveformInfo } from './api'
import SonicLabView from './SonicLabView'
import { readConfig, resolveParams, toBackendParams, type SonicLabConfig } from './types'

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>()
  return {
    ...actual,
    listVaultFiles: vi.fn(),
    inspectSource: vi.fn(),
    inspectUpload: vi.fn(),
    extractCache: vi.fn(),
    deleteCache: vi.fn(),
    getWaveformInfo: vi.fn(),
    getSection: vi.fn(),
    getCoherenceMap: vi.fn(),
    getVendor: vi.fn(),
    startRun: vi.fn(),
    getJob: vi.fn(),
    cancelJob: vi.fn(),
    getProjection: vi.fn(),
    getPicks: vi.fn(),
  }
})

import * as api from './api'

const mocked = {
  listVaultFiles: vi.mocked(api.listVaultFiles),
  inspectSource: vi.mocked(api.inspectSource),
  extractCache: vi.mocked(api.extractCache),
  getWaveformInfo: vi.mocked(api.getWaveformInfo),
  getSection: vi.mocked(api.getSection),
  getCoherenceMap: vi.mocked(api.getCoherenceMap),
  startRun: vi.mocked(api.startRun),
  getJob: vi.mocked(api.getJob),
  getProjection: vi.mocked(api.getProjection),
  getPicks: vi.mocked(api.getPicks),
}

const FILE_ID = 'file-1'

const INSPECT: InspectResult = {
  file_type: 'dlis',
  file_name: 'well.dlis',
  file_size: 1000,
  logical_file_index: 0,
  logical_file_count: 1,
  frames: [],
  suggested_frame: '60B',
  suggested_depth_channel: 'TDEP',
  suggested_waveform_channel: 'WFA3_MONO',
  suggested_geometry: { n_receivers: 13, n_samples: 512, leading_dims: [1] },
  well_name: 'WELL-A',
}

const INFO: WaveformInfo = {
  cache_dir: '/tmp/cache',
  well_id: 'well-1',
  file_name: 'well.dlis',
  frame: '60B',
  waveform_channel: 'WFA3_MONO',
  depth_channel: 'TDEP',
  n_levels: 5,
  n_receivers: 2,
  n_samples: 4,
  dt_us: 10,
  depth_min_m: 100,
  depth_max_m: 104,
  vendor_channels: ['dtco'],
}

function encodeFloat32(values: number[]): { shape: number[]; dtype: 'float32'; encoding: 'base64_le'; data_b64: string } {
  const floats = new Float32Array(values)
  const bytes = new Uint8Array(floats.buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return { shape: [3, 2, 4], dtype: 'float32', encoding: 'base64_le', data_b64: btoa(binary) }
}

const SECTION: SectionResult = {
  index: 2,
  depth_m: [101, 102, 103],
  dt_us: 10,
  n_receivers: 2,
  sp_m: [-10.78, -10.93],
  traces: encodeFloat32(Array.from({ length: 24 }, (_, index) => (index % 5) / 5)),
}

const DONE_JOB: JobStatus = {
  job_id: 'acj_1',
  status: 'done',
  progress: 1,
  message: 'Done — R P 5/5',
  label: 'STC RT',
  mode: 'RT',
  created_at: 0,
  started_at: 0,
  finished_at: 1,
  elapsed_s: 1,
  error: null,
  summary: {
    mode: 'RT',
    n_levels: 5,
    depth_min_m: 100,
    depth_max_m: 104,
    elapsed_s: 1,
    modes: {
      R: {
        p_accepted: 5,
        s_accepted: 0,
        p_coverage: 1,
        s_coverage: 0,
        p_median_us_ft: 120,
        s_median_us_ft: null,
        label: 'Receiver',
        gaps: {},
      },
    },
    rt_agreement: { tolerance_us_ft: 8, compared: 5, within_tolerance: 5, median_bias_us_ft: 0.2 },
    vendor: { R_P_vs_DTCO: { compared: 5, median_bias_us_ft: -0.7, median_abs_us_ft: 1.2 } },
  },
  curves: [],
  has_run: true,
}

function Harness({ initial }: { initial: SonicLabConfig }) {
  const [config, setConfig] = useState(initial)
  return <SonicLabView documentId="sonic-1" config={config} onConfigChange={(next) => setConfig(next as SonicLabConfig)} />
}

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no 2D canvas; the drawing components bail when getContext is null.
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext
  mocked.listVaultFiles.mockResolvedValue([
    { file_id: FILE_ID, well_id: 'well-1', file_name: 'well.dlis', file_path: 'well.dlis', file_type: 'dlis', file_size_bytes: 1000 },
  ])
  mocked.getWaveformInfo.mockRejectedValueOnce(new Error('No acoustic cache')).mockResolvedValue(INFO)
  mocked.inspectSource.mockResolvedValue(INSPECT)
  mocked.extractCache.mockResolvedValue({
    cache_dir: '/tmp/cache',
    well_id: 'well-1',
    file_name: 'well.dlis',
    manifest: {
      frame: '60B',
      waveform_channel: 'WFA3_MONO',
      depth_channel: 'TDEP',
      n_levels: 5,
      n_receivers: 2,
      n_samples: 4,
      dt_us: 10,
      depth_min_m: 100,
      depth_max_m: 104,
      vendor_channels: { dtco: 'dtco' },
      extract_seconds: 1.5,
    },
  })
  mocked.getSection.mockResolvedValue(SECTION)
  mocked.getCoherenceMap.mockResolvedValue({
    mode: 'R',
    depth_m: 102,
    index: 2,
    slowness: [100, 120, 140],
    times: [900, 1000],
    inband: [true, true],
    map: {
      shape: [2, 3],
      dtype: 'float32',
      encoding: 'base64_le',
      data_b64: SECTION.traces.data_b64,
    },
  })
  mocked.startRun.mockResolvedValue({
    job_id: 'acj_1',
    status: 'queued',
    well_id: 'well-1',
    wrote_curves: false,
    message: 'Queued',
  })
  mocked.getJob.mockResolvedValue(DONE_JOB)
  mocked.getProjection.mockResolvedValue({
    mode: 'R',
    shape: [5, 3],
    depth_m: [100, 101, 102, 103, 104],
    slowness: [100, 120, 140],
    values_b64: btoa(String.fromCharCode(0).repeat(15)),
    valid_b64: btoa(String.fromCharCode(1).repeat(15)),
    encoding: 'uint8_base64',
    vmin: 0,
    vmax: 1,
  })
  mocked.getPicks.mockResolvedValue({
    mode: 'R',
    depth_m: [100, 101],
    stride: 1,
    count: 2,
    P: [120, 121],
    S: [null, null],
    P_coh: [0.8, 0.7],
    S_coh: [null, null],
    P_tau: [900, 910],
    S_tau: [null, null],
    P_despiked: [120, 121],
    S_despiked: [null, null],
  })
})

afterEach(() => {
  document.body.innerHTML = ''
})

it('walks the lab from file selection to a finished run', async () => {
  render(<Harness initial={readConfig({})} />)

  await waitFor(() => expect(mocked.listVaultFiles).toHaveBeenCalled())
  const select = screen.getByLabelText('DLIS file') as HTMLSelectElement
  if (select.value !== FILE_ID) {
    fireEvent.change(select, { target: { value: FILE_ID } })
  }

  await waitFor(() => expect(mocked.getWaveformInfo).toHaveBeenCalledWith({ vaultFileId: FILE_ID }))
  await waitFor(() => expect(screen.getByText(/No waveform cache yet/)).toBeTruthy())
  await waitFor(() => expect(mocked.inspectSource).toHaveBeenCalled())
  await waitFor(() => expect(screen.getByText(/WELL-A/)).toBeTruthy())

  const extractButton = screen.getByRole('button', { name: /Extract waveforms/ })
  fireEvent.click(extractButton)
  await waitFor(() => expect(mocked.extractCache).toHaveBeenCalled())
  await waitFor(() => expect(mocked.getSection).toHaveBeenCalled())

  const [sourceArg, depthArg] = mocked.getSection.mock.calls[0]
  expect(sourceArg).toEqual({ vaultFileId: FILE_ID })
  expect(depthArg).toBeGreaterThanOrEqual(100)

  fireEvent.click(screen.getByRole('button', { name: 'Coherence map' }))
  await waitFor(() => expect(mocked.getCoherenceMap).toHaveBeenCalled())
  expect(mocked.getCoherenceMap.mock.calls[0][2]).toBe('R')

  fireEvent.click(screen.getByRole('button', { name: /Run STC/ }))
  await waitFor(() => expect(mocked.startRun).toHaveBeenCalled())
  const runOptions = mocked.startRun.mock.calls[0][1]
  expect(runOptions.mode).toBe('RT')
  expect(runOptions.wellId).toBe('well-1')
  expect(runOptions.params.coh_thr).toBeCloseTo(0.35)

  await waitFor(() => expect(screen.getByText(/P picks/)).toBeTruthy())

  fireEvent.click(screen.getByRole('button', { name: 'Projection' }))
  await waitFor(() => expect(mocked.getProjection).toHaveBeenCalled())

  fireEvent.click(screen.getByRole('button', { name: 'Picks' }))
  await waitFor(() => expect(mocked.getPicks).toHaveBeenCalled())
  await waitFor(() => expect(screen.getByText('100.00')).toBeTruthy())
  const row = screen.getByText('100.00').closest('tr')
  expect(row?.textContent).toContain('120.00')
})

it('maps UI parameter names onto the backend whitelist', () => {
  const config = readConfig({ params: { cohThr: 0.5, pMin: 60, sMax: 420 } })
  const params = resolveParams(config)
  const backend = toBackendParams(params)
  expect(backend.coh_thr).toBe(0.5)
  expect(backend.p_lo).toBe(60)
  expect(backend.s_hi).toBe(420)
  expect(backend.win_us).toBe(351)
  expect(backend).not.toHaveProperty('pMin')
})

it('keeps the param object stable when only unrelated config changes', () => {
  const base = readConfig({})
  expect(base.params).toBe(readConfig({}).params)
  expect(readConfig({ params: { cohThr: 0.5 } }).params).not.toBe(base.params)
})
