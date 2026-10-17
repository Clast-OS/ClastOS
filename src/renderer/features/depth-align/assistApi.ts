import { fetchBackendJson } from '../../lib/backendClient'

export interface DepthAlignAnchorIO { id?: string | null; refDepth: number; tgtDepth: number }

export interface AssistRequest {
  reference_curve_id: string
  target_curve_id: string
  anchors: { ref_depth: number; tgt_depth: number; id?: string | null }[]
  profile_id?: string | null
  guard_samples?: number
  max_points?: number
  vision?: boolean
  /** Reference-depth band for the rendered crop (vision pass only). */
  interval?: { from: number; to: number }
  /** Vision chunk width in depth units (default 25; one 1:100 panel pair per chunk). */
  chunk_units?: number
  /** Per-call chunk cap (default 8); overflowing bands are sampled, anchors first. */
  max_chunks?: number
  /** Numeric series points per vision chunk (default 120; the image holds the detail). */
  vision_max_points?: number
  /** Completion budget override (defaults: 2048 text, 2400 vision). */
  max_tokens?: number
}

export interface AssistResponse {
  anchors: { id?: string | null; refDepth: number; tgtDepth: number }[]
  summary: string
  skipped: string[]
  model: string
  score_before?: number | null
  score_after?: number | null
  /** Number of 1:100 chunks the vision pass actually ran (null for text assist). */
  chunks?: number | null
}

export async function runDepthAlignAssist(payload: AssistRequest): Promise<AssistResponse> {
  return fetchBackendJson<AssistResponse>('/depth-align/assist', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
