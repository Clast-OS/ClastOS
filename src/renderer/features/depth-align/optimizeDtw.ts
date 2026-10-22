/**
 * Optimized-DTW — one-click per-interval parameter search on top of the
 * feature-based DTW in `dtw.js`.
 *
 * Why: AUTO-DTW is sensitive to its user-tunable parameters (prominence,
 * spacing, cross-correlation window, maximum shift), and the best values
 * change from interval to interval. Instead of making the user fight the
 * DTW settings tab first and run Review anchors afterwards, the optimizer
 * sweeps a small candidate grid *per interval*, scores every candidate by
 * the alignment quality it produces there (warped-vs-reference correlation
 * plus tie coverage and stretch consistency), and keeps the winner.
 *
 * It also scores the current manual AUTO-DTW settings (the "original"
 * baseline) on the same interval partition, so the toolbar message can show
 * the improvement of the one click against the original parameters.
 *
 * All DTW internals (`normalizeSignal`, `detectFeatures`,
 * `matchFeaturesDTW`, `filterMatches`) are reused unchanged from `dtw.js`;
 * the warp used for scoring is the preview twin in `warp.ts`, which handles
 * non-uniform depth grids (the preview series are sampled).
 */
import { normalizeSignal, detectFeatures, matchFeaturesDTW, filterMatches } from './dtw.js'
import { warpTargetToReference } from './warp'
import { DEFAULT_DTW_SETTINGS, DEFAULT_DTW_OPTIMIZE_SETTINGS } from './types'
import type { DepthAlignDtwOptimizeSettings, DepthAlignDtwSettings } from './types'

/** One tunable DTW parameter set under evaluation. */
type CandidateSettings = Required<DepthAlignDtwSettings>

export interface OptimizeIntervalResult {
  coreFrom: number
  coreTo: number
  /** Winning parameter set for this interval. */
  settings: DepthAlignDtwSettings
  /** Alignment quality of the winner, 0..1 (higher is better). */
  score: number
}

export interface OptimizeDtwResult {
  /** Merged, monotonic tie points across all optimized intervals. */
  anchors: Array<{ refDepth: number; tgtDepth: number }>
  intervals: OptimizeIntervalResult[]
  /** Weighted average interval score of the manual AUTO-DTW baseline settings. */
  baselineScore: number
  /** Weighted average interval score of the optimized settings. */
  optimizedScore: number
}

export interface OptimizeDtwInput {
  refDepths: number[]
  refValues: Array<number | null>
  tgtDepths: number[]
  tgtValues: Array<number | null>
  /** Optimized-DTW search settings (defaults apply per key). */
  optimize?: DepthAlignDtwOptimizeSettings
  /** The user's current AUTO-DTW settings — the "original" being compared against. */
  baseline?: DepthAlignDtwSettings
}

interface IntervalSpec {
  coreFrom: number
  coreTo: number
  padFrom: number
  padTo: number
}

interface CurveSlice {
  depths: number[]
  values: Array<number | null>
}

interface TiePoint {
  refDepth: number
  tgtDepth: number
}

/** Evenly spaced candidate values; a degenerate range collapses to one value. */
function linspace(min: number, max: number, steps: number): number[] {
  if (!Number.isFinite(min) || steps <= 1 || max <= min) return [min]
  const values: number[] = []
  const stride = (max - min) / (steps - 1)
  for (let i = 0; i < steps; i += 1) values.push(min + stride * i)
  return values
}

/** Cartesian product of the tuning ranges; mirrors the DTW tab fields. */
export function buildCandidates(optimize: Required<DepthAlignDtwOptimizeSettings>): CandidateSettings[] {
  const prominences = linspace(Math.max(optimize.prominenceMin, 0), Math.max(optimize.prominenceMax, 0), optimize.prominenceSteps)
  const spacings = linspace(Math.max(optimize.spacingMin, 1), Math.max(optimize.spacingMax, 1), optimize.spacingSteps)
  const windows = linspace(Math.max(optimize.windowMin, 1), Math.max(optimize.windowMax, 1), optimize.windowSteps)
  const shifts = linspace(Math.max(optimize.maxShiftMin, 1), Math.max(optimize.maxShiftMax, 1), optimize.maxShiftSteps)
  const candidates: CandidateSettings[] = []
  for (const refProminence of prominences) {
    for (const refSpacing of spacings) {
      for (const windowSize of windows) {
        for (const maxShift of shifts) {
          // One prominence/spacing is shared by both curves: z-normalized
          // signals of the same log type tolerate the same detection
          // thresholds, and a joint search keeps the grid affordable.
          candidates.push({
            refProminence, refSpacing, tgtProminence: refProminence, tgtSpacing: refSpacing,
            windowSize: Math.round(windowSize), maxShift, maxStretch: optimize.maxStretch, minShift: 1,
          })
        }
      }
    }
  }
  return candidates
}

function lowerBoundIndex(depths: number[], depth: number): number {
  let lo = 0
  let hi = depths.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (depths[mid] < depth) lo = mid + 1
    else hi = mid
  }
  return lo
}

function upperBoundIndex(depths: number[], depth: number): number {
  let lo = 0
  let hi = depths.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (depths[mid] <= depth) lo = mid + 1
    else hi = mid
  }
  return lo
}

/**
 * Split the reference grid into optimization intervals. Cores never overlap
 * (so merged anchors cannot collide at seams); each core is padded with
 * `intervalOverlap` of context so feature matching is not blind at seams.
 * A span <= intervalLength optimizes the whole grid in a single pass.
 */
export function buildIntervals(refDepths: number[], optimize: Required<DepthAlignDtwOptimizeSettings>): IntervalSpec[] {
  if (refDepths.length === 0) return []
  const from = refDepths[0]
  const to = refDepths[refDepths.length - 1]
  const span = to - from
  if (!(optimize.intervalLength > 0) || span <= optimize.intervalLength + 1e-9) {
    return [{ coreFrom: from, coreTo: to, padFrom: from, padTo: to }]
  }
  const step = optimize.intervalLength
  const cores: Array<{ coreFrom: number; coreTo: number }> = []
  let cursor = from
  while (cursor < to - 1e-9) {
    const coreTo = Math.min(cursor + step, to)
    cores.push({ coreFrom: cursor, coreTo })
    cursor = coreTo
  }
  // A tiny tail interval is folded into its neighbour instead of creating a
  // sub-25%-length interval the search cannot score meaningfully.
  const last = cores[cores.length - 1]
  if (cores.length > 1 && last.coreTo - last.coreFrom < step * 0.35) {
    cores[cores.length - 2].coreTo = last.coreTo
    cores.pop()
  }
  const pad = optimize.intervalOverlap * step
  return cores.map((core) => ({
    ...core,
    padFrom: Math.max(from, core.coreFrom - pad),
    padTo: Math.min(to, core.coreTo + pad),
  }))
}

function sliceCurve(depths: number[], values: Array<number | null>, from: number, to: number): CurveSlice {
  const start = lowerBoundIndex(depths, from)
  const end = upperBoundIndex(depths, to)
  return { depths: depths.slice(start, end), values: values.slice(start, end) }
}

function isNull(value: number | null | undefined): boolean {
  return value === null || value === undefined || !Number.isFinite(value)
}

/**
 * Feature-DTW match run mirroring `runAutoDTW` in dtw.js, kept as its own
 * function because the intermediate matches (not just the tie depths) are
 * what the optimizer scores. Returns ties sorted by reference depth, or an
 * empty list when no usable match survives the geological filters.
 *
 * `shiftBias` carries the per-interval global-shift estimate from
 * `estimateShiftBias` below: without it the matcher's absolute-shift penalty
 * makes quasi-repetitive intervals tie onto the one-period alias (the
 * smaller |shift| wins for the wrong reason).
 */
/** @internal Pure unit; exported for the test harness. */
export function matchSlice(ref: CurveSlice, tgt: CurveSlice, params: DepthAlignDtwSettings, shiftBias = 0): TiePoint[] {
  if (ref.depths.length === 0 || tgt.depths.length === 0) return []
  const refStep = medianStep(ref.depths) || 1
  const tgtStep = medianStep(tgt.depths) || 1
  const refData = { depths: ref.depths, values: ref.values, depthStep: refStep, nullValue: -999.25 }
  const tgtData = { depths: tgt.depths, values: tgt.values, depthStep: tgtStep, nullValue: -999.25 }
  // Spacing parameters are depth units (matching runAutoDTW in dtw.js);
  // feature detection's `distance` is a sample count, so convert per curve.
  const refSpacingSamples = Math.max(1, Math.round((params.refSpacing ?? 10) / refStep))
  const tgtSpacingSamples = Math.max(1, Math.round((params.tgtSpacing ?? 10) / tgtStep))
  const refNorm = normalizeSignal(ref.values)
  const tgtNorm = normalizeSignal(tgt.values)
  const refFeatures = detectFeatures(refNorm, ref.values, params.refProminence, refSpacingSamples)
  const tgtFeatures = detectFeatures(tgtNorm, tgt.values, params.tgtProminence, tgtSpacingSamples)
  if (refFeatures.length === 0 || tgtFeatures.length === 0) return []
  for (const feature of refFeatures) feature.depth = ref.depths[Math.round(feature.idx)] ?? undefined
  for (const feature of tgtFeatures) feature.depth = tgt.depths[Math.round(feature.idx)] ?? undefined
  const rawMatches = matchFeaturesDTW(refFeatures, tgtFeatures, refNorm, tgtNorm, params.maxShift, params.windowSize, shiftBias)
  const matches = filterMatches(rawMatches, refData, tgtData, params.maxStretch, params.refSpacing, params.tgtSpacing, params.minShift)
  const ties: TiePoint[] = []
  for (const match of matches) {
    const refDepth = ref.depths[match.refIdx]
    const tgtDepth = tgt.depths[match.tgtIdx]
    if (!Number.isFinite(refDepth) || !Number.isFinite(tgtDepth)) continue
    ties.push({ refDepth, tgtDepth })
  }
  return ties
}

function inCore(refDepth: number, interval: IntervalSpec, isLast: boolean): boolean {
  return isLast ? refDepth >= interval.coreFrom && refDepth <= interval.coreTo : refDepth >= interval.coreFrom && refDepth < interval.coreTo
}

function medianStep(depths: number[]): number | null {
  const steps: number[] = []
  for (let i = 1; i < depths.length; i += 1) {
    const step = depths[i] - depths[i - 1]
    if (Number.isFinite(step) && step > 0) steps.push(step)
  }
  if (steps.length === 0) return null
  steps.sort((a, b) => a - b)
  const mid = steps.length >> 1
  return steps.length % 2 === 0 ? (steps[mid - 1] + steps[mid]) / 2 : steps[mid]
}

/**
 * Estimate the interval's global (ref→tgt) depth shift by normalized
 * cross-correlation on a resampled uniform grid. This seeds the matcher's
 * `shiftBias` so tie pairs are judged against the anticipated drift instead
 * of raw |shift| — the countermeasure against one-period aliasing on
 * quasi-repetitive log fabric. Returns null when no shift direction wins.
 */
export function estimateShiftBias(
  refDepths: number[],
  refValues: Array<number | null>,
  tgtDepths: number[],
  tgtValues: Array<number | null>,
  maxShiftDepth: number,
): number | null {
  const from = Math.max(refDepths[0] ?? Number.NaN, tgtDepths[0] ?? Number.NaN)
  const to = Math.min(refDepths[refDepths.length - 1] ?? Number.NaN, tgtDepths[tgtDepths.length - 1] ?? Number.NaN)
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null
  // A short interval cannot support the full trial range: half the pairs
  // would fall outside the grid. Clamp the search to what fits.
  const refStep = medianStep(refDepths)
  const tgtStep = medianStep(tgtDepths)
  if (!refStep || !tgtStep) return null
  const step = Math.min(refStep, tgtStep)
  const resample = (depths: number[], values: Array<number | null>): Array<number | null> => {
    const out: Array<number | null> = []
    let lo = 0
    for (let d = from; d <= to; d += step) {
      while (lo < depths.length - 1 && depths[lo + 1] < d) lo += 1
      const j = Math.min(Math.max(lo, 1), depths.length - 1)
      const span = depths[j] - depths[j - 1]
      const f = span > 0 ? (d - depths[j - 1]) / span : 0
      const v0 = values[j - 1]
      const v1 = values[j]
      out.push(isNull(v0) && isNull(v1) ? null : isNull(v0) ? v1 : isNull(v1) ? v0 : (v0 as number) + f * ((v1 as number) - (v0 as number)))
    }
    return out
  }
  const refGrid = resample(refDepths, refValues)
  const tgtGrid = resample(tgtDepths, tgtValues)
  const trialShiftDepth = Math.min(maxShiftDepth, ((to - from) * 4) / 10)
  const shiftSamples = Math.round(trialShiftDepth / step)
  if (shiftSamples < 1) return null
  let best: { shift: number; score: number; sample: number } | null = null
  for (let s = -shiftSamples; s <= shiftSamples; s += 1) {
    let sumX = 0
    let sumY = 0
    let count = 0
    const pairsMax = tgtGrid.length - Math.abs(s)
    if (pairsMax < 20) continue
    for (let i = 0; i < pairsMax; i += 1) {
      const x = refGrid[s < 0 ? i - s : i]
      const y = tgtGrid[s > 0 ? i + s : i]
      if (!isNull(x) && !isNull(y)) { sumX += x as number; sumY += y as number; count += 1 }
    }
    if (count < 20) continue
    let sxx = 0
    let syy = 0
    let sxy = 0
    // Second pass to form the correlation around the (just-computed) means.
    let meanX = 0
    let meanY = 0
    meanX = sumX / count
    meanY = sumY / count
    for (let i = 0; i < pairsMax; i += 1) {
      const x = refGrid[s < 0 ? i - s : i]
      const y = tgtGrid[s > 0 ? i + s : i]
      if (!isNull(x) && !isNull(y)) {
        const dx = (x as number) - meanX
        const dy = (y as number) - meanY
        sxx += dx * dx
        syy += dy * dy
        sxy += dx * dy
      }
    }
    const score = Math.sqrt(sxx * syy) <= 1e-12 ? -1 : sxy / Math.sqrt(sxx * syy)
    // Positive s means target features sit deeper (tgt = ref + s): report in
    // the ref→tgt shift convention the matcher's shiftBias expects. Equal-
    // correlation alias peaks (periodic fabric) resolve to the smaller |s|.
    if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) <= 1e-9 && Math.abs(s) < Math.abs(best.sample))) {
      best = { shift: s * step, score, sample: s }
    }
  }
  if (!best || best.score <= 0) return null
  return best.shift
}

/** Pearson correlation over paired finite samples. */
function pearson(pairs: Array<[number, number]>): number | null {
  if (pairs.length < 3) return null
  let sumX = 0
  let sumY = 0
  for (const [x, y] of pairs) { sumX += x; sumY += y }
  const meanX = sumX / pairs.length
  const meanY = sumY / pairs.length
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const [x, y] of pairs) {
    const dx = x - meanX
    const dy = y - meanY
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  const denom = Math.sqrt(sxx * syy)
  if (denom <= 1e-12) return null
  return sxy / denom
}

/**
 * Score one tie-point set on one interval: warped-vs-reference correlation
 * (primary), tie coverage, and stretch consistency. Returns null when the
 * set is unusable for that interval (too few ties or too few paired samples).
 */
/** @internal Pure unit; exported for the test harness. */
export function scoreTieSet(
  refDepths: number[],
  refValues: Array<number | null>,
  tgtDepths: number[],
  tgtValues: Array<number | null>,
  ties: TiePoint[],
  interval: IntervalSpec,
  isLast: boolean,
  maxStretch: number,
  minCoreTies: number,
): number | null {
  if (ties.length === 0 || tgtDepths.length < 2) return null
  let warped: Array<number | null>
  try {
    warped = warpTargetToReference(refDepths, tgtDepths, tgtValues, ties)
  } catch {
    return null // Non-monotonic tie points are invalid for a warp.
  }
  const pairs: Array<[number, number]> = []
  let coreCount = 0
  for (let i = 0; i < refDepths.length; i += 1) {
    const depth = refDepths[i]
    if (!inCore(depth, interval, isLast)) continue
    coreCount += 1
    const reference = refValues[i]
    const aligned = warped[i]
    if (!isNull(reference) && !isNull(aligned)) pairs.push([reference as number, aligned as number])
  }
  if (coreCount === 0) return null
  const correlation = pearson(pairs)
  if (correlation === null) return null
  const coreTies = ties.filter((tie) => inCore(tie.refDepth, interval, isLast))
  if (coreTies.length < minCoreTies) return null
  const targetTies = Math.max(2, Math.round(coreCount / 25))
  const tieQuality = Math.min(1, coreTies.length / targetTies)
  const stretchDenom = maxStretch > 1 ? maxStretch - 1 : 1
  let stretchDevSum = 0
  let stretchPairs = 0
  for (let i = 1; i < coreTies.length; i += 1) {
    const dRef = coreTies[i].refDepth - coreTies[i - 1].refDepth
    const dTgt = coreTies[i].tgtDepth - coreTies[i - 1].tgtDepth
    if (dRef <= 1e-9) continue
    stretchDevSum += Math.abs(dTgt / dRef - 1)
    stretchPairs += 1
  }
  const consistency = stretchPairs === 0 ? 1 : Math.max(0, 1 - (stretchDevSum / stretchPairs) / stretchDenom)
  // Correlation dominates; coverage and smoothness keep degenerate solutions
  // (single arbitrary tie, zig-zag anchors) from winning on correlation alone.
  return 0.6 * Math.max(0, correlation) + 0.25 * tieQuality + 0.15 * consistency
}

/** Merged-anchor housekeeping: dedupe same-reference ties, keep monotonic geology. */
function mergeTies(all: TiePoint[], maxStretch: number): TiePoint[] {
  const sorted = [...all].sort((a, b) => a.refDepth - b.refDepth)
  const deduped: TiePoint[] = []
  for (const tie of sorted) {
    const previous = deduped[deduped.length - 1]
    if (previous && Math.abs(tie.refDepth - previous.refDepth) < 1e-6) {
      // Case from pad overlaps: keep the more geologically significant shift.
      if (Math.abs(tie.tgtDepth - tie.refDepth) > Math.abs(previous.tgtDepth - previous.refDepth)) {
        deduped[deduped.length - 1] = tie
      }
      continue
    }
    deduped.push(tie)
  }
  const pruned: TiePoint[] = []
  for (const tie of deduped) {
    const previous = pruned[pruned.length - 1]
    if (!previous) { pruned.push(tie); continue }
    if (tie.tgtDepth <= previous.tgtDepth + 1e-9) continue
    const dRef = tie.refDepth - previous.refDepth
    const stretch = dRef > 1e-9 ? (tie.tgtDepth - previous.tgtDepth) / dRef : Number.POSITIVE_INFINITY
    if (stretch > maxStretch || stretch < 1 / maxStretch) continue
    pruned.push(tie)
  }
  return pruned
}

function weightedAverage(entries: Array<{ score: number; weight: number }>): number {
  if (entries.length === 0) return 0
  let totalWeight = 0
  let total = 0
  for (const entry of entries) {
    totalWeight += entry.weight
    total += entry.score * entry.weight
  }
  return totalWeight > 0 ? total / totalWeight : 0
}

/** Yield to the event loop so long searches do not freeze the renderer. */
const yieldToUi = () => new Promise<void>((resolve) => { window.setTimeout(resolve, 0) })

/**
 * Run the per-interval optimization: sweep the candidate grid inside every
 * interval, score each candidate, keep the winner, merge anchors, and score
 * the manual AUTO-DTW baseline settings on the same partition for comparison.
 */
export async function optimizeDtw(input: OptimizeDtwInput): Promise<OptimizeDtwResult> {
  const optimize: Required<DepthAlignDtwOptimizeSettings> = { ...DEFAULT_DTW_OPTIMIZE_SETTINGS, ...(input.optimize ?? {}) }
  const intervals = buildIntervals(input.refDepths, optimize)
  if (intervals.length === 0) throw new Error('Optimized-DTW needs curve data on a depth grid.')
  const candidates = buildCandidates(optimize)
  const maxStretch = optimize.maxStretch
  const intervalResults: OptimizeIntervalResult[] = []
  const keptTies: TiePoint[] = []
  const baselineScores: Array<{ score: number; weight: number }> = []

  for (let intervalIdx = 0; intervalIdx < intervals.length; intervalIdx += 1) {
    const interval = intervals[intervalIdx]
    const isLast = intervalIdx === intervals.length - 1
    const minCoreTies = intervals.length > 1 ? 2 : 1
    let best: { ties: TiePoint[]; score: number; settings: CandidateSettings } | null = null
    // Pad context slices; matching runs with seam context, scoring uses the core only.
    const ref = sliceCurve(input.refDepths, input.refValues, interval.padFrom, interval.padTo)
    const tgt = sliceCurve(input.tgtDepths, input.tgtValues, interval.padFrom, interval.padTo)
    // Local shift prior from cross-correlation: judges tie pairs against the
    // interval's anticipated drift instead of raw |shift| (anti-aliasing).
    const shiftBias = estimateShiftBias(ref.depths, ref.values, tgt.depths, tgt.values, optimize.maxShiftMax)
    for (const candidate of candidates) {
      const ties = matchSlice(ref, tgt, candidate, shiftBias ?? 0)
      const score = scoreTieSet(
        ref.depths, ref.values, tgt.depths, tgt.values,
        ties, interval, isLast, maxStretch, minCoreTies,
      )
      if (score !== null && (!best || score > best.score)) best = { ties, score, settings: candidate }
    }
    if (best) {
      const intervalTies = best.ties.filter((tie) => inCore(tie.refDepth, interval, isLast))
      keptTies.push(...intervalTies)
      intervalResults.push({ coreFrom: interval.coreFrom, coreTo: interval.coreTo, settings: best.settings, score: best.score })
    }
    await yieldToUi()
  }

  // Baseline: the "original" manual AUTO-DTW settings applied globally,
  // scored per interval with the same scorer for a fair comparison.
  const baselineSettings: DepthAlignDtwSettings = { ...DEFAULT_DTW_SETTINGS, ...(input.baseline ?? {}) }
  const baselineTies = matchSlice(
    { depths: input.refDepths, values: input.refValues },
    { depths: input.tgtDepths, values: input.tgtValues },
    baselineSettings,
  )
  for (let intervalIdx = 0; intervalIdx < intervals.length; intervalIdx += 1) {
    const interval = intervals[intervalIdx]
    const isLast = intervalIdx === intervals.length - 1
    const minCoreTies = intervals.length > 1 ? 2 : 1
    const score = scoreTieSet(
      input.refDepths, input.refValues, input.tgtDepths, input.tgtValues,
      baselineTies, interval, isLast, baselineSettings.maxStretch ?? 2, minCoreTies,
    )
    const weight = Math.max(interval.coreTo - interval.coreFrom, 1e-9)
    baselineScores.push({ score: score ?? 0, weight })
  }

  const anchors = mergeTies(keptTies, maxStretch)
  if (anchors.length === 0) {
    throw new Error('Optimized-DTW found no usable tie points on this interval partition. Widen the optimize ranges or lower the interval size.')
  }
  return {
    anchors,
    intervals: intervalResults,
    baselineScore: weightedAverage(baselineScores),
    optimizedScore: weightedAverage(intervalResults.map((r) => ({ score: r.score, weight: r.coreTo - r.coreFrom }))),
  }
}
