export type SonicMode = 'R' | 'T' | 'RT'

export const DEFAULT_STC_PARAMS = {
  cohThr: 0.35,
  pMin: 40,
  pMax: 200,
  sMin: 200,
  sMax: 500,
  winUs: 351,
  nrsa: 7,
  nshots: 7,
  t0Min: -300,
  t0Max: 1000,
  vpvsMin: 1.4,
  vpvsMax: 3.5,
} as const

export type StcParamKey = keyof typeof DEFAULT_STC_PARAMS
export type StcParams = Record<StcParamKey, number>

export interface SonicLabConfig {
  fileId?: string | null
  tempId?: string | null
  frame?: string
  waveformChannel?: string
  depthChannel?: string | null
  mode?: SonicMode
  params?: Partial<StcParams>
  writeCurves?: boolean
  datasetName?: string
}

const EMPTY_PARAMS: Partial<StcParams> = {}

export function readConfig(raw: unknown): SonicLabConfig {
  const value = (raw ?? {}) as Partial<SonicLabConfig>
  return {
    fileId: value.fileId ?? null,
    tempId: value.tempId ?? null,
    frame: value.frame ?? '60B',
    waveformChannel: value.waveformChannel ?? 'WFA3_MONO',
    depthChannel: value.depthChannel ?? null,
    mode: value.mode ?? 'RT',
    params: value.params ?? EMPTY_PARAMS,
    writeCurves: value.writeCurves ?? true,
    datasetName: value.datasetName ?? 'Sonic STC',
  }
}

export function resolveParams(config: SonicLabConfig): StcParams {
  return { ...DEFAULT_STC_PARAMS, ...(config.params ?? {}) }
}

/** Backend parameter names. The UI uses camelCase for readability. */
export function toBackendParams(params: StcParams): Record<string, number> {
  const map: Record<StcParamKey, string> = {
    cohThr: 'coh_thr',
    pMin: 'p_lo',
    pMax: 'p_hi',
    sMin: 's_lo',
    sMax: 's_hi',
    winUs: 'win_us',
    nrsa: 'nrsa',
    nshots: 'nshots',
    t0Min: 't0_min',
    t0Max: 't0_max',
    vpvsMin: 'vr_lo',
    vpvsMax: 'vr_hi',
  }
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(params) as [StcParamKey, number][]) {
    out[map[key]] = value
  }
  return out
}
