export type SonicMode = 'R' | 'T' | 'RT'

/** Where the lab reads waveforms: a vault DLIS or a dataset already loaded. */
export type SonicSourceKind = 'file' | 'database'

/**
 * Processing parameters exposed by the lab.
 *
 * Names stay stable because saved plot documents and workflow handoffs carry
 * them. Backend aliases are defined once in `toBackendParams`; display-only
 * values such as `panelGamma` never cross that boundary.
 */
export const DEFAULT_STC_PARAMS = {
  // Filter
  filtLen: 69,
  fLo: 3000,
  fHi: 16101.5,
  // Coherence estimation
  nrsa: 7,
  winUs: 351,
  // Slowness grid (us/ft) — the reference real-data default (SL in
  // build_main_stc_RT_fast.py); the synthetic lab pages use a narrower grid.
  gridSMin: 30,
  gridSMax: 500,
  gridSStep: 2,
  // Time grid (us)
  gridTMin: 540,
  gridTMax: 5184,
  gridTStep: 108,
  // Head-wave search band
  sbW: 2960,
  sbOff: 360,
  // Picking
  sGateW: 20,
  cohThr: 0.35,
  pMin: 40,
  pMax: 200,
  sMin: 200,
  sMax: 500,
  mudDt: 200,
  t0Min: -300,
  t0Max: 1000,
  vpvsMin: 1.4,
  vpvsMax: 3.5,
  rtTol: 8,
  /** Legacy persisted mirror of NRSA. Figure 55 now uses NRSA directly, so
   *  the lab keeps this value synchronized with the selected aperture. */
  nshots: 7,
} as const

export type StcParamKey = keyof typeof DEFAULT_STC_PARAMS
export type StcParams = Record<StcParamKey, number>

export interface SonicLabConfig {
  sourceKind?: SonicSourceKind
  fileId?: string | null
  tempId?: string | null
  datasetId?: string | null
  frame?: string
  waveformChannel?: string
  depthChannel?: string | null
  mode?: SonicMode
  params?: Partial<StcParams>
  /** Display-only STC map/log contrast. */
  panelGamma?: number
  writeCurves?: boolean
  datasetName?: string
  /** Depth window shown in the log tracks; null shows the full well. */
  depthWindow?: number | null
  /** Persisted handle for a completed/running STC job. */
  jobId?: string | null
  /** Persisted signature of the last run, so remounts do not rerun it. */
  runSignature?: string | null
}

const EMPTY_PARAMS: Partial<StcParams> = {}

export function readConfig(raw: unknown): SonicLabConfig {
  const value = (raw ?? {}) as Partial<SonicLabConfig>
  const datasetId = value.datasetId ?? null
  return {
    // A config seeded with a dataset (workflow handoff, saved lab tab) opens
    // on database waveforms even before the user touches the source switch.
    sourceKind: 'database',
    fileId: value.fileId ?? null,
    tempId: value.tempId ?? null,
    datasetId,
    frame: value.frame ?? '60B',
    waveformChannel: value.waveformChannel ?? 'WFA3_MONO',
    depthChannel: value.depthChannel ?? null,
    mode: value.mode ?? 'RT',
    params: value.params ?? EMPTY_PARAMS,
    panelGamma: value.panelGamma ?? 1.8,
    writeCurves: value.writeCurves ?? true,
    datasetName: value.datasetName ?? 'Sonic STC',
    depthWindow: value.depthWindow ?? null,
    jobId: value.jobId ?? null,
    runSignature: value.runSignature ?? null,
  }
}

export function resolveParams(config: SonicLabConfig): StcParams {
  return { ...DEFAULT_STC_PARAMS, ...(config.params ?? {}) }
}

/** Backend parameter names. The UI uses camelCase for readability. */
export function toBackendParams(params: StcParams): Record<string, number> {
  const map: Record<StcParamKey, string> = {
    filtLen: 'filt_len',
    fLo: 'f_lo',
    fHi: 'f_hi',
    nrsa: 'nrsa',
    winUs: 'win_us',
    gridSMin: 's_min',
    gridSMax: 's_max',
    gridSStep: 's_step',
    gridTMin: 't_min',
    gridTMax: 't_max',
    gridTStep: 't_step',
    sbW: 'sb_w',
    sbOff: 'sb_off',
    sGateW: 's_w',
    cohThr: 'coh_thr',
    pMin: 'p_lo',
    pMax: 'p_hi',
    sMin: 's_lo',
    sMax: 's_hi',
    mudDt: 'mud_dt',
    t0Min: 't0_min',
    t0Max: 't0_max',
    vpvsMin: 'vr_lo',
    vpvsMax: 'vr_hi',
    rtTol: 'rt_tol',
    nshots: 'nshots',
  }
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(params) as [StcParamKey, number][]) {
    out[map[key]] = value
  }
  return out
}
