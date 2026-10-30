// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { DatabaseWaveformSources, InspectResult, JobStatus, SectionResult, WaveformInfo } from './api'
import SonicLabView from './SonicLabView'
import { readConfig, resolveParams, toBackendParams, type SonicLabConfig } from './types'

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>()
  return {
    ...actual,
    listVaultFiles: vi.fn(),
    listDatabaseWaveforms: vi.fn(),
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
  listDatabaseWaveforms: vi.mocked(api.listDatabaseWaveforms),
  inspectSource: vi.mocked(api.inspectSource),
  extractCache: vi.mocked(api.extractCache),
  getWaveformInfo: vi.mocked(api.getWaveformInfo),
  getSection: vi.mocked(api.getSection),
  getCoherenceMap: vi.mocked(api.getCoherenceMap),
  getVendor: vi.mocked(api.getVendor),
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
  source_kind: 'vault',
  dataset_id: null,
  well_id: 'well-1',
  well_name: 'WELL-A',
  file_name: 'well.dlis',
  frame: '60B',
  waveform_channel: 'WFA3_MONO',
  depth_channel: 'TDEP',
  n_levels: 5,
  n_receivers: 2,
  n_samples: 4,
  dt_us: 10,
  sp_m: [-3.28574, -3.43814],
  ref_receiver: 0,
  depth_min_m: 100,
  depth_max_m: 104,
  vendor_channels: ['dtco'],
}

const DATABASE: DatabaseWaveformSources = {
  project_id: 'project-1',
  unit_system: 'm',
  wells: [
    {
      well_id: 'well-1',
      well_name: 'WELL-A',
      datasets: [
        {
          dataset_id: 'ds-1',
          dataset_name: 'Sonic DB',
          dataset_type: 'DLIS',
          default_channel: 'WFA3_MONO',
          processable_channels: 1,
          channels: [
            {
              channel_name: 'WFA3_MONO',
              shape: [5, 2, 4],
              n_levels: 5,
              n_receivers: 2,
              n_samples: 4,
              value_dtype: 'int16',
              depth_from: 100,
              depth_to: 104,
              processable: true,
              reason: null,
            },
          ],
        },
      ],
    },
  ],
  stats: { wells: 1, datasets: 1, channels: 1, processable_channels: 1 },
}

const DATABASE_INFO: WaveformInfo = {
  ...INFO,
  cache_dir: '',
  source_kind: 'database',
  dataset_id: 'ds-1',
  file_name: 'Sonic DB',
  frame: null,
  depth_channel: null,
  vendor_channels: [],
  n_receivers: 13,
  sp_m: Array.from({ length: 13 }, (_, index) => -3.28574 - index * 0.1524),
  ref_receiver: 6,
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
      T: {
        p_accepted: 4,
        s_accepted: 3,
        p_coverage: 0.8,
        s_coverage: 0.6,
        p_median_us_ft: 122,
        s_median_us_ft: 310,
        label: 'Transmitter',
        gaps: {},
      },
    },
    rt_agreement: { tolerance_us_ft: 8, compared: 5, within_tolerance: 5, median_bias_us_ft: 0.2 },
    vendor: { R_P_vs_DTCO: { compared: 5, median_bias_us_ft: -0.7, median_abs_us_ft: 1.2 } },
  },
  curves: [],
  has_run: true,
  run_version: 1,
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
  mocked.listDatabaseWaveforms.mockResolvedValue(DATABASE)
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
  mocked.getVendor.mockResolvedValue({
    depth_m: [100, 101, 102, 103, 104],
    curves: { dtco: [118, 119, 120, 121, 122], dtsm: [300, 305, 310, 315, 320] },
    unit: 'us/ft',
  })
  mocked.getCoherenceMap.mockImplementation(async (_source, _depth, mode) => ({
    mode,
    depth_m: 102,
    index: 2,
    slowness: [100, 120, 140],
    times: [900, 1000],
    inband: [true, true],
    input_depth_m: 102,
    geometry: {
      nrsa: 7,
      measurement_count: 49,
      receiver_subarrays: [
        [7, 8, 9, 10, 11, 12, 13], [6, 7, 8, 9, 10, 11, 12], [5, 6, 7, 8, 9, 10, 11],
        [4, 5, 6, 7, 8, 9, 10], [3, 4, 5, 6, 7, 8, 9], [2, 3, 4, 5, 6, 7, 8],
        [1, 2, 3, 4, 5, 6, 7],
      ],
      firing_depths_m: [99, 100, 101, 102, 103, 104, 105],
      output_depth_m: 102,
    },
    map: {
      shape: [2, 3],
      dtype: 'float32',
      encoding: 'base64_le',
      data_b64: SECTION.traces.data_b64,
    },
  }))
  mocked.startRun.mockResolvedValue({
    job_id: 'acj_1',
    status: 'queued',
    well_id: 'well-1',
    wrote_curves: false,
    message: 'Queued',
  })
  mocked.getJob.mockResolvedValue(DONE_JOB)
  mocked.getProjection.mockImplementation(async (_jobId, mode) => ({
    mode,
    shape: [5, 3],
    depth_m: [100, 101, 102, 103, 104],
    slowness: [100, 120, 140],
    values_b64: btoa(String.fromCharCode(0).repeat(15)),
    valid_b64: btoa(String.fromCharCode(1).repeat(15)),
    encoding: 'uint8_base64',
    vmin: 0,
    vmax: 1,
  }))
  mocked.getPicks.mockImplementation(async (_jobId, mode) => ({
    mode,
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
  }))
})

afterEach(() => {
  document.body.innerHTML = ''
})

it('opens waveforms already loaded in the database without inspecting or extracting', async () => {
  mocked.getWaveformInfo.mockReset()
  mocked.getWaveformInfo.mockResolvedValue(DATABASE_INFO)

  render(
    <Harness
      initial={readConfig({
        sourceKind: 'database',
        datasetId: 'ds-1',
        waveformChannel: 'WFA3_MONO',
      })}
    />,
  )

  await waitFor(() =>
    expect(mocked.getWaveformInfo).toHaveBeenCalledWith({
      datasetId: 'ds-1',
      waveformChannel: 'WFA3_MONO',
    }),
  )
  // A stored dataset needs no DLIS inspection or cache extraction.
  expect(mocked.inspectSource).not.toHaveBeenCalled()
  expect(mocked.extractCache).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: /Extract waveforms/ })).toBeNull()
  await waitFor(() => expect(screen.getByText(/WELL-A · Sonic DB/)).toBeTruthy())

  await waitFor(() => expect(mocked.getSection).toHaveBeenCalled())
  const sectionCall = mocked.getSection.mock.calls[mocked.getSection.mock.calls.length - 1]
  const [sourceArg, depthArg, nDepths] = sectionCall
  expect(sourceArg).toEqual({ datasetId: 'ds-1', waveformChannel: 'WFA3_MONO' })
  expect(depthArg).toBeGreaterThanOrEqual(100)
  expect(nDepths).toBe(1)

  fireEvent.click(screen.getByRole('button', { name: /Run STC/ }))
  await waitFor(() => expect(mocked.startRun).toHaveBeenCalled())
  expect(mocked.startRun.mock.calls[0][0]).toEqual({
    datasetId: 'ds-1',
    waveformChannel: 'WFA3_MONO',
  })
  expect(mocked.startRun.mock.calls[0][1].wellId).toBe('well-1')
})

it('sends the NRSA aperture into the run params', async () => {
  mocked.getWaveformInfo.mockReset()
  mocked.getWaveformInfo.mockResolvedValue(DATABASE_INFO)

  render(
    <Harness
      initial={readConfig({ datasetId: 'ds-1' })}
    />,
  )
  const findNotice = () => screen.getByText(/WELL-A · Sonic DB/).textContent
  await waitFor(() => expect(findNotice()).toBeTruthy())

  fireEvent.click(screen.getByRole('button', { name: /Run STC/ }))
  await waitFor(() => expect(mocked.startRun).toHaveBeenCalled())
  const params = mocked.startRun.mock.calls[0][1].params as Record<string, unknown>
  expect(params.nshots).toBe(7)
})

it('keeps the synchronized NRSA aperture after selecting it', async () => {
  mocked.getWaveformInfo.mockReset()
  mocked.getWaveformInfo.mockResolvedValue(DATABASE_INFO)

  render(<Harness initial={readConfig({ datasetId: 'ds-1' })} />)
  await waitFor(() => expect(screen.getByText(/WELL-A · Sonic DB/)).toBeTruthy())

  const select = () => screen.getByLabelText('MSTC receiver / transmitter positions') as HTMLSelectElement
  fireEvent.change(select(), { target: { value: '5' } })
  // Regression: choosing an aperture must stick. The composed update carries
  // the same NRSA into both Figure 54 and Figure 55 processing.
  await waitFor(() => expect(select().value).toBe('5'))
  expect(screen.getByRole('heading', { name: 'R-mode map · NRSA 5' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'T-mode map · NRSA 5' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: /Run STC/ }))
  await waitFor(() => expect(mocked.startRun).toHaveBeenCalled())
  const params = mocked.startRun.mock.calls[0][1].params as Record<string, unknown>
  expect(params.nrsa).toBe(5)
  expect(params.nshots).toBe(5)
})

it('refetches the depth maps with the new NRSA aperture', async () => {
  mocked.getWaveformInfo.mockReset()
  mocked.getWaveformInfo.mockResolvedValue(DATABASE_INFO)

  render(<Harness initial={readConfig({ datasetId: 'ds-1' })} />)
  await waitFor(() => expect(screen.getByText(/WELL-A · Sonic DB/)).toBeTruthy())
  mocked.getCoherenceMap.mockClear()

  fireEvent.change(screen.getByLabelText('MSTC receiver / transmitter positions'), {
    target: { value: '11' },
  })
  await waitFor(() => expect(mocked.getCoherenceMap).toHaveBeenCalled())
  const call = mocked.getCoherenceMap.mock.calls[mocked.getCoherenceMap.mock.calls.length - 1]
  expect(call[3]).toMatchObject({ nrsa: 11, nshots: 11 })
})

it('uses every selected aperture immediately while document persistence is delayed', async () => {
  mocked.getWaveformInfo.mockReset()
  mocked.getWaveformInfo.mockResolvedValue(DATABASE_INFO)
  const onConfigChange = vi.fn()

  render(
    <SonicLabView
      documentId="sonic-1"
      config={readConfig({ datasetId: 'ds-1' })}
      onConfigChange={onConfigChange}
    />,
  )
  await waitFor(() => expect(screen.getByText(/WELL-A · Sonic DB/)).toBeTruthy())
  mocked.getCoherenceMap.mockClear()

  const select = screen.getByLabelText('MSTC receiver / transmitter positions') as HTMLSelectElement
  for (const nrsa of [3, 5, 7, 9, 11, 13]) {
    fireEvent.change(select, { target: { value: String(nrsa) } })
    expect(select.value).toBe(String(nrsa))
    expect(screen.getByRole('heading', { name: `R-mode map · NRSA ${nrsa === 13 ? 'Full' : nrsa}` })).toBeTruthy()
    const persisted = onConfigChange.mock.calls[onConfigChange.mock.calls.length - 1]?.[0] as SonicLabConfig
    expect(persisted.params).toMatchObject({ nrsa, nshots: nrsa })
  }

  await waitFor(() => expect(mocked.getCoherenceMap).toHaveBeenCalled())
  const call = mocked.getCoherenceMap.mock.calls[mocked.getCoherenceMap.mock.calls.length - 1]
  expect(call?.[3]).toMatchObject({ nrsa: 13, nshots: 13 })
})

it('seeds the database picker from the first processable dataset', async () => {
  mocked.getWaveformInfo.mockReset()
  mocked.getWaveformInfo.mockResolvedValue(DATABASE_INFO)

  render(<Harness initial={readConfig({ sourceKind: 'database' })} />)

  await waitFor(() => expect(mocked.listDatabaseWaveforms).toHaveBeenCalled())
  await waitFor(() =>
    expect(mocked.getWaveformInfo).toHaveBeenCalledWith({
      datasetId: 'ds-1',
      waveformChannel: 'WFA3_MONO',
    }),
  )
})

it('maps UI parameter names onto the backend whitelist', () => {
  const config = readConfig({ params: { cohThr: 0.5, pMin: 60, sMax: 420 } })
  const params = resolveParams(config)
  const backend = toBackendParams(params)
  expect(backend.coh_thr).toBe(0.5)
  expect(backend.p_lo).toBe(60)
  expect(backend.s_hi).toBe(420)
  expect(backend.win_us).toBe(351)
  expect(backend.filt_len).toBe(69)
  expect(backend.f_lo).toBe(3000)
  expect(backend.s_min).toBe(30)
  expect(backend.s_max).toBe(500)
  expect(backend.s_step).toBe(2)
  expect(backend.t_step).toBe(108)
  expect(backend.sb_w).toBe(2960)
  expect(backend.nshots).toBe(7)
  expect(backend).not.toHaveProperty('pMin')
  expect(backend).not.toHaveProperty('gridSMin')
  expect(backend).not.toHaveProperty('prestack')
})

it('keeps the param object stable when only unrelated config changes', () => {
  const base = readConfig({})
  expect(base.params).toBe(readConfig({}).params)
  expect(readConfig({ params: { cohThr: 0.5 } }).params).not.toBe(base.params)
})
