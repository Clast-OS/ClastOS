export type TiePoint = { refDepth: number; tgtDepth: number }
import * as impl from './dtw.js'

export function runAutoDTW(ref: any, tgt: any, options?: any): TiePoint[] {
  return (impl as any).runAutoDTW(ref, tgt, options ?? {}) as TiePoint[]
}
