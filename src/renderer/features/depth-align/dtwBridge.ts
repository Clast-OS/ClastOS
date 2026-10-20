/**
 * Typed façade for the untyped JS DTW implementation (`dtw.js`) and the
 * per-interval optimizer (`optimizeDtw.ts`). The plot only ever imports
 * through here so the JS internals stay behind one seam.
 */
export type TiePoint = { refDepth: number; tgtDepth: number }
import * as impl from './dtw.js'
import { optimizeDtw } from './optimizeDtw'
import type { DepthAlignDtwOptimizeSettings, DepthAlignDtwSettings } from './types'
import type { OptimizeDtwResult } from './optimizeDtw'

export type { OptimizeDtwResult }

export function runAutoDTW(ref: any, tgt: any, options?: any): TiePoint[] {
  return (impl as any).runAutoDTW(ref, tgt, options ?? {}) as TiePoint[]
}

export async function runOptimizedDTW(
  ref: { depth: number[]; value: Array<number | null> },
  tgt: { depth: number[]; value: Array<number | null> },
  options: { optimize: DepthAlignDtwOptimizeSettings; baseline: DepthAlignDtwSettings },
): Promise<OptimizeDtwResult> {
  return optimizeDtw({
    refDepths: ref.depth,
    refValues: ref.value,
    tgtDepths: tgt.depth,
    tgtValues: tgt.value,
    optimize: options.optimize,
    baseline: options.baseline,
  })
}
