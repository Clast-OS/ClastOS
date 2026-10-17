import { fetchBackendJson } from '../../lib/backendClient'

export interface ReviewSuggestion {
  action: 'move' | 'add' | 'remove'
  anchor_id: string | null
  depth_ref: number
  depth_target: number
  score_before: number
  score_after: number
  confidence: number
  rationale: string
  source: 'numeric' | 'vlm'
}

export interface ReviewRequest {
  reference_curve_id: string
  target_curve_id: string
  anchors: { ref_depth: number; tgt_depth: number }[]
  vlm_enabled?: boolean
  window_size?: number
  max_iterations?: number
}

export interface ReviewResponse {
  suggestions: ReviewSuggestion[]
}

export async function runDepthAlignReview(payload: ReviewRequest): Promise<ReviewResponse> {
  return fetchBackendJson<ReviewResponse>('/depth-align/review', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
