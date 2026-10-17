# Anchor Review Assistant — Architecture Note (Phase 0)

## Anchor model
- Frontend: `DepthAlignAnchor { id, refDepth, tgtDepth }` in
  `src/renderer/features/depth-align/types.ts`.
- Backend equivalent: dict with `refDepth`/`tgtDepth` (or `ref_depth`/`tgt_depth`);
  the assist service normalises both spellings. The new package uses a
  frozen dataclass `anchor_review.types.Anchor(id, depth_ref, depth_target,
  source, locked)`.
- Constraints enforced in `petrophysics.depth_align.prepare_anchors`:
  strictly increasing `depth_ref` and `depth_target` after sort, finite values,
  at least one anchor. The review package reuses this (never duplicates).

## Warp function
- Authoritative: `backend/petrophysics/depth_align/warp.py`
  (`prepare_anchors`, `map_ref_to_target_depth`, `warp_to_reference`).
- TypeScript twin: `src/renderer/features/depth-align/warp.ts` (preview only).
- Semantics: piecewise-linear between tie points, constant shift outside
  range, bracketed linear interpolation on real depth axis, null fallback to
  non-null neighbour, NaN outside target range.
- The review package re-exports these via `anchor_review.warp` and adds
  `make_warp` (callable) and `stretch_ratios` (per-interval
  d(target)/d(ref)).

## Curve loading / NaN handling
- `services.depth_align.load_curve_series(conn, curve_id)` reads
  `curve_data (depth, value, quality_flag)` ordered by depth.
- Nulls: `quality_flag == 3` OR `value IS NULL` -> NaN. Unit system is
  project-scoped (ft or m); no ad hoc conversion. The review package
  consumes `depths: np.ndarray`, `values: np.ndarray (NaN for nulls)`.

## Three-track rendering
- `DepthAlignPlot.tsx` + `DepthAlignCanvas.tsx` (Pixi/React) render
  reference, target, overlay tracks with anchor dashed lines.
- Existing assist buttons call `runDepthAlignAssist` -> `POST /depth-align/assist`.
- The review feature will add a "Review anchors" action showing ghost anchors.

## UI framework / event model
- React 19 + TypeScript, Zustand 5 (selectors), Tailwind, Pixi.js, FlexLayout.
- Async work runs in `window.setTimeout` to avoid blocking the UI thread
  (see existing assist flow). Review will follow the same pattern with a
  background worker + cancellation.

## Package placement
- `backend/anchor_review/` (new top-level package). Pure numeric modules
  (critic, proposer, snapper, render) have no FastAPI/DB/IO imports;
  service-level modules (vlm_client, pipeline, logging) may use services.
- Frontend additions land in `src/renderer/features/depth-align/`.
- Narrow integration: a single `POST /depth-align/review` route (future)
  plus a "Review anchors" button; the existing DTW/manual flows are untouched.

## Integration points
- Backend: `petrophysics.depth_align` (warp), `services.depth_align.load_curve_series`,
  `backend/api/depth_align.py` (routes).
- Frontend: `DepthAlignPlot.tsx` toolbar, `reviewApi.ts` for the new
  review API client.

## Conflicts / adaptations vs. the plan
- The plan's `Anchor.source` includes 'dtw'|'manual'|'auto'; the codebase
  also distinguishes user-locked anchors, so `locked: bool` is added.
- The plan asks for a `Window` in reference depth; matches our ref-depth
  coordinate system.
- No new database/tables in Phase 0; logging (Phase 8) will follow the
  append-only `audit_log` convention.
- VLM backend: Bonsai 9B served via llama.cpp (see `~/Bonsai-demo`);
  vision requires the mmproj projector. The existing assist service already
  auto-starts llama-server, so the review VLM client will reuse that path.
