declare module '*.js' {
  const mod: any
  export default mod
  // dtw.js is an untyped JS port (see devlog: ported from DTW_new.py); the
  // typed façade lives in dtwBridge.ts / optimizeDtw.ts. Named exports are
  // declared here so TypeScript can consume them without casting to `any`.
  export function runAutoDTW(...args: any[]): any
  export function normalizeSignal(values: Array<number | null>, nullValue?: number): Float64Array
  export function detectFeatures(
    signal: Float64Array | number[],
    originalSignal: Array<number | null> | null,
    prominence?: number,
    distance?: number,
  ): Array<{ idx: number; rawIdx: number; type: 'peak' | 'trough'; value: number; originalValue: number; prominence: number; depth?: number }>
  export function matchFeaturesDTW(
    refFeatures: Array<{ idx: number; rawIdx: number; type: string; value: number; depth?: number }>,
    tgtFeatures: Array<{ idx: number; rawIdx: number; type: string; value: number; depth?: number }>,
    refSignal: Float64Array,
    tgtSignal: Float64Array,
    maxShift?: number,
    windowSize?: number,
    /** Anticipated ref→tgt depth shift; 0 keeps the legacy absolute-shift penalty. */
    shiftBias?: number,
  ): Array<{ refIdx: number; tgtIdx: number; confidence: number }>
  export function filterMatches(
    matches: Array<{ refIdx: number; tgtIdx: number }>,
    refData: { depths: number[]; values: Array<number | null>; depthStep: number; nullValue: number },
    tgtData: { depths: number[]; values: Array<number | null>; depthStep: number; nullValue: number },
    maxStretch?: number,
    refSpacing?: number,
    tgtSpacing?: number,
    /** Depth-unit floor beneath which a matched pair is pruned (the DTW tab's "Minimum match shift"). */
    minShift?: number,
  ): Array<{ refIdx: number; tgtIdx: number }>
}
