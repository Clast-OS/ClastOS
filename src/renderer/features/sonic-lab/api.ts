import { fetchBackend } from '../../lib/fetchBackend'

const json = async <T>(res: Response): Promise<T> => (await res.json()) as T

export interface WaveformChannelInfo {
  name: string
  unit: string
  description: string
  dimension: number[]
  loadable: boolean
}

export interface FrameInfo {
  name: string
  description: string | null
  index_type: string | null
  index_channel: string
  depth_indexed: boolean
  index_min: number | null
  index_max: number | null
  channel_count: number
  waveform_channels: WaveformChannelInfo[]
  channels: { name: string; unit: string; dimension: number[]; tool: string | null }[]
}

export interface GeometryInfo {
  n_receivers: number
  n_samples: number
  leading_dims: number[]
}

export interface InspectResult {
  file_type: string
  file_name: string
  file_size: number
  logical_file_index: number
  logical_file_count: number
  frames: FrameInfo[]
  suggested_frame: string
  suggested_depth_channel: string
  suggested_waveform_channel: string | null
  suggested_geometry: GeometryInfo | null
  well_name: string
  vault_file_id?: string | null
  temp_id?: string | null
  well_id?: string | null
  cached?: boolean
}

export interface CacheManifest {
  frame: string
  waveform_channel: string
  depth_channel: string
  n_levels: number
  n_receivers: number
  n_samples: number
  dt_us: number
  depth_min_m: number | null
  depth_max_m: number | null
  vendor_channels: Record<string, string>
  extract_seconds?: number
}

export interface ExtractResult {
  cache_dir: string
  well_id: string | null
  file_name: string
  manifest: CacheManifest
}

export interface WaveformInfo {
  cache_dir: string
  source_kind: 'vault' | 'upload' | 'database' | null
  dataset_id: string | null
  well_id: string | null
  well_name: string | null
  file_name: string
  frame: string | null
  waveform_channel: string
  depth_channel: string | null
  n_levels: number
  n_receivers: number
  n_samples: number
  dt_us: number
  /** Source-to-receiver offsets in metres, transmitter-first. */
  sp_m: number[]
  ref_receiver: number
  depth_min_m: number | null
  depth_max_m: number | null
  vendor_channels: string[]
}

export interface DatabaseWaveformChannel {
  channel_name: string
  shape: number[]
  n_levels: number
  n_receivers: number | null
  n_samples: number | null
  value_dtype: string
  depth_from: number | null
  depth_to: number | null
  processable: boolean
  reason: string | null
}

export interface DatabaseWaveformDataset {
  dataset_id: string
  dataset_name: string
  dataset_type: string
  default_channel: string | null
  processable_channels: number
  channels: DatabaseWaveformChannel[]
}

export interface DatabaseWaveformWell {
  well_id: string
  well_name: string
  datasets: DatabaseWaveformDataset[]
}

export interface DatabaseWaveformSources {
  project_id: string
  unit_system: string
  wells: DatabaseWaveformWell[]
  stats: {
    wells: number
    datasets: number
    channels: number
    processable_channels: number
  }
}

export interface EncodedArray {
  shape: number[]
  dtype: 'float32' | 'int16'
  encoding: 'base64_le'
  data_b64: string
}

export interface SectionResult {
  index: number
  depth_m: number[]
  dt_us: number
  n_receivers: number
  sp_m: number[]
  traces: EncodedArray
}

export interface CoherenceMapResult {
  mode: string
  depth_m: number
  input_depth_m: number
  index: number
  slowness: number[]
  times: number[]
  inband: boolean[]
  geometry: {
    nrsa: number
    measurement_count: number
    receiver_subarrays: number[][]
    firing_depths_m: number[]
    output_depth_m: number
  }
  map: EncodedArray
}

export interface JobSummary {
  mode: string
  n_levels: number
  depth_min_m: number | null
  depth_max_m: number | null
  elapsed_s: number | null
  modes: Record<
    string,
    {
      p_accepted: number
      s_accepted: number
      p_coverage: number
      s_coverage: number
      p_median_us_ft: number | null
      s_median_us_ft: number | null
      label: string
      transmitter_estimate_coverage?: number
      gaps: Record<string, Record<string, number>>
    }
  >
  rt_agreement?: {
    tolerance_us_ft: number
    compared: number
    within_tolerance: number
    median_bias_us_ft: number | null
  }
  vendor?: Record<string, { compared: number; median_bias_us_ft: number; median_abs_us_ft: number }>
}

export interface JobStatus {
  job_id: string
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled'
  progress: number
  message: string
  label: string
  mode: string
  created_at: number
  started_at: number | null
  finished_at: number | null
  elapsed_s: number | null
  error: string | null
  summary: JobSummary | null
  curves: { curve_id: string; curve_name: string; unit: string; measurement: string | null }[]
  has_run: boolean
  run_version: number
}

export interface ProjectionResult {
  mode: string
  shape: [number, number]
  depth_m: number[]
  slowness: number[]
  values_b64: string
  valid_b64: string
  encoding: 'uint8_base64'
  vmin: number
  vmax: number
}

export interface PicksResult {
  mode: string
  depth_m: number[]
  stride: number
  count: number
  P: (number | null)[]
  S: (number | null)[]
  P_coh: (number | null)[]
  S_coh: (number | null)[]
  P_tau: (number | null)[]
  S_tau: (number | null)[]
  P_despiked: (number | null)[]
  S_despiked: (number | null)[]
}

export interface VendorResult {
  depth_m: number[]
  curves: Record<string, (number | null)[]>
  unit: string
}

export interface VaultFileRow {
  file_id: string
  well_id: string | null
  file_name: string
  file_path: string
  file_type: string
  file_size_bytes: number
}

export interface SourceRef {
  vaultFileId?: string | null
  tempId?: string | null
  datasetId?: string | null
  waveformChannel?: string | null
}

/** Decode a little-endian base64 array into a typed array. */
export function decodeArray(payload: EncodedArray): Float32Array | Int16Array {
  const binary = atob(payload.data_b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return payload.dtype === 'float32'
    ? new Float32Array(bytes.buffer)
    : new Int16Array(bytes.buffer)
}

export function decodeUint8(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export const listVaultFiles = async (): Promise<VaultFileRow[]> =>
  fetchBackend('/vault/files').then(json<VaultFileRow[]>)

/** Waveform channels already loaded in the project database, nested for picking. */
export const listDatabaseWaveforms = async (): Promise<DatabaseWaveformSources> =>
  fetchBackend('/sonic/database').then(json<DatabaseWaveformSources>)

export const inspectSource = async (source: SourceRef, frame?: string): Promise<InspectResult> =>
  fetchBackend('/sonic/inspect', {
    method: 'POST',
    body: JSON.stringify({ ...source, frame: frame ?? null }),
  }).then(json<InspectResult>)

export const inspectUpload = async (filename: string, contentB64: string): Promise<InspectResult> =>
  fetchBackend('/sonic/inspect-upload', {
    method: 'POST',
    body: JSON.stringify({ filename, content_b64: contentB64 }),
  }).then(json<InspectResult>)

export const extractCache = async (
  source: SourceRef,
  options: { frame: string; waveformChannel: string; depthChannel?: string | null; force?: boolean },
): Promise<ExtractResult> =>
  fetchBackend('/sonic/extract', {
    method: 'POST',
    body: JSON.stringify({ ...source, ...options }),
  }).then(json<ExtractResult>)

export const deleteCache = async (source: SourceRef): Promise<{ cleared: boolean }> =>
  fetchBackend('/sonic/cache/delete', { method: 'POST', body: JSON.stringify(source) }).then(
    json<{ cleared: boolean }>,
  )

export const getWaveformInfo = async (source: SourceRef): Promise<WaveformInfo> =>
  fetchBackend('/sonic/waveform-info', { method: 'POST', body: JSON.stringify(source) }).then(
    json<WaveformInfo>,
  )

export const getSection = async (
  source: SourceRef,
  depth: number,
  nDepths: number,
  align = false,
): Promise<SectionResult> =>
  fetchBackend('/sonic/section', {
    method: 'POST',
    body: JSON.stringify({ ...source, depth, nDepths, align }),
  }).then(json<SectionResult>)

export const getCoherenceMap = async (
  source: SourceRef,
  depth: number,
  mode: 'R' | 'T',
  params: Record<string, unknown>,
): Promise<CoherenceMapResult> =>
  fetchBackend('/sonic/map', {
    method: 'POST',
    body: JSON.stringify({ ...source, depth, mode, params }),
  }).then(json<CoherenceMapResult>)

export const getVendor = async (source: SourceRef): Promise<VendorResult> =>
  fetchBackend('/sonic/vendor', { method: 'POST', body: JSON.stringify(source) }).then(
    json<VendorResult>,
  )

export const startRun = async (
  source: SourceRef,
  options: {
    mode: 'R' | 'T' | 'RT'
    depthFrom?: number | null
    depthTo?: number | null
    params: Record<string, unknown>
    wellId?: string | null
    writeCurves: boolean
    datasetName?: string
    label?: string
  },
): Promise<{ job_id: string; status: string; well_id: string | null; wrote_curves: boolean; message: string }> =>
  fetchBackend('/sonic/run', { method: 'POST', body: JSON.stringify({ ...source, ...options }) }).then(
    json<{ job_id: string; status: string; well_id: string | null; wrote_curves: boolean; message: string }>,
  )

export const getJob = async (jobId: string): Promise<JobStatus> =>
  fetchBackend(`/sonic/job/${jobId}`).then(json<JobStatus>)

export const cancelJob = async (jobId: string): Promise<JobStatus> =>
  fetchBackend(`/sonic/job/${jobId}/cancel`, { method: 'POST' }).then(json<JobStatus>)

export const getProjection = async (
  jobId: string,
  mode: 'R' | 'T',
  maxRows = 800,
): Promise<ProjectionResult> =>
  fetchBackend(`/sonic/job/${jobId}/projection?mode=${mode}&max_rows=${maxRows}`).then(
    json<ProjectionResult>,
  )

export const getPicks = async (jobId: string, mode: 'R' | 'T'): Promise<PicksResult> =>
  fetchBackend(`/sonic/job/${jobId}/picks?mode=${mode}`).then(json<PicksResult>)
